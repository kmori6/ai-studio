use std::time::Duration;

use anyhow::{Context, Result, ensure};
use futures_util::{StreamExt, stream};
use reqwest::{Client, Response, StatusCode, header};
use tokio::{
    fs::{self, OpenOptions},
    io::{AsyncSeekExt, AsyncWriteExt, SeekFrom},
    time,
};

use std::path::{Path, PathBuf};

use crate::domain::model::Artifact;

pub const CHUNK_BYTES: u64 = 8 * 1024 * 1024;
const PARALLEL_RANGES: usize = 16;

fn chunk_count(artifact: &Artifact) -> usize {
    artifact.bytes.div_ceil(CHUNK_BYTES) as usize
}

fn range_path(directory: &Path, artifact: &Artifact) -> PathBuf {
    directory.join(format!(".{}.ranges", artifact.sha256))
}

async fn chunks(directory: &Path, artifact: &Artifact) -> Result<Vec<u8>> {
    let count = chunk_count(artifact);
    let file = directory.join("files").join(artifact.filename);
    if !fs::symlink_metadata(&file)
        .await
        .is_ok_and(|meta| meta.is_file() && meta.len() == artifact.bytes)
    {
        return Ok(vec![0; count]);
    }
    match fs::read(range_path(directory, artifact)).await {
        Ok(bytes) if bytes.len() == count => Ok(bytes),
        Ok(_) => Ok(vec![0; count]),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(vec![0; count]),
        Err(error) => Err(error.into()),
    }
}

fn chunk_len(index: usize, artifact: &Artifact) -> u64 {
    CHUNK_BYTES.min(artifact.bytes - index as u64 * CHUNK_BYTES)
}

fn saved_bytes(chunks: &[u8], artifact: &Artifact) -> u64 {
    chunks
        .iter()
        .enumerate()
        .filter(|(_, saved)| **saved == 1)
        .map(|(index, _)| chunk_len(index, artifact))
        .sum()
}

pub async fn partial_bytes(directory: &Path, artifact: &Artifact) -> Result<u64> {
    Ok(saved_bytes(&chunks(directory, artifact).await?, artifact))
}

async fn read_bytes(mut response: Response, expected: u64) -> Result<Vec<u8>> {
    let mut result = Vec::with_capacity(expected as usize);
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(reqwest::Error::without_url)?
    {
        ensure!(
            result.len() as u64 + chunk.len() as u64 <= expected,
            "Download exceeded the expected size"
        );
        result.extend_from_slice(&chunk);
    }
    ensure!(
        result.len() as u64 == expected,
        "Downloaded byte count did not match"
    );
    Ok(result)
}

async fn fetch_chunk(
    http: &Client,
    url: &str,
    artifact: &Artifact,
    index: usize,
) -> Result<Vec<u8>> {
    let bytes = chunk_len(index, artifact);
    let start = index as u64 * CHUNK_BYTES;
    let end = start + bytes - 1;
    let mut url = reqwest::Url::parse(url)?;
    let use_range = artifact.bytes > CHUNK_BYTES;
    if use_range {
        url.query_pairs_mut()
            .append_pair("part", &start.to_string());
    }
    let mut request = http.get(url);
    if use_range {
        request = request.header(header::RANGE, format!("bytes={start}-{end}"));
    }
    let response = request
        .send()
        .await
        .and_then(Response::error_for_status)
        .map_err(reqwest::Error::without_url)?;
    if use_range {
        let expected = format!("bytes {start}-{end}/{}", artifact.bytes);
        ensure!(
            response.status() == StatusCode::PARTIAL_CONTENT
                && response
                    .headers()
                    .get(header::CONTENT_RANGE)
                    .and_then(|value| value.to_str().ok())
                    == Some(expected.as_str()),
            "Source did not return the requested byte range"
        );
    } else {
        ensure!(
            response.status() == StatusCode::OK,
            "Source did not return the full file"
        );
    }
    read_bytes(response, bytes).await
}

async fn fetch_with_retry(
    http: &Client,
    url: &str,
    artifact: &Artifact,
    index: usize,
) -> Result<(usize, Vec<u8>)> {
    for delay in [1, 2] {
        if let Ok(bytes) = fetch_chunk(http, url, artifact, index).await {
            return Ok((index, bytes));
        }
        time::sleep(Duration::from_secs(delay)).await;
    }
    let bytes = fetch_chunk(http, url, artifact, index)
        .await
        .with_context(|| format!("Fetching {} range {index}", artifact.filename))?;
    Ok((index, bytes))
}

pub async fn complete(
    directory: &Path,
    http: &Client,
    url: &str,
    artifact: &Artifact,
    mut on_bytes: impl FnMut(u64),
) -> Result<()> {
    let chunks = chunks(directory, artifact).await?;
    let ranges = range_path(directory, artifact);
    let mut journal = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(false)
        .open(ranges)
        .await?;
    journal.write_all(&chunks).await?;
    journal.set_len(chunks.len() as u64).await?;
    journal.sync_data().await?;
    let mut file = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(false)
        .open(directory.join("files").join(artifact.filename))
        .await?;
    file.set_len(artifact.bytes).await?;

    let missing = chunks
        .into_iter()
        .enumerate()
        .filter_map(|(index, saved)| (saved != 1).then_some(index));
    let mut inflight = stream::iter(missing)
        .map(|index| fetch_with_retry(http, url, artifact, index))
        .buffer_unordered(PARALLEL_RANGES);
    while let Some(result) = inflight.next().await {
        let (index, bytes) = result?;
        file.seek(SeekFrom::Start(index as u64 * CHUNK_BYTES))
            .await?;
        file.write_all(&bytes).await?;
        // Record the range only after its bytes are durable, including across restarts.
        file.sync_data().await?;
        journal.seek(SeekFrom::Start(index as u64)).await?;
        journal.write_all(&[1]).await?;
        journal.sync_data().await?;
        on_bytes(bytes.len() as u64);
    }
    Ok(())
}

pub async fn reset(directory: &Path, artifact: &Artifact) -> Result<()> {
    fs::remove_file(range_path(directory, artifact)).await?;
    fs::remove_file(directory.join("files").join(artifact.filename)).await?;
    Ok(())
}
