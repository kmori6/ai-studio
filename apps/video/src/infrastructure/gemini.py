import asyncio
import base64
import re
from typing import Any

import httpx

ORIGIN = "https://generativelanguage.googleapis.com"
CLOUD_ORIGIN = "https://aiplatform.googleapis.com"
MODEL = "gemini-omni-1.2-flash"
TIMEOUT_SECONDS = 480
MAX_VIDEO_BYTES = 96 * 1024 * 1024
FILE_URI = re.compile(
    r"(?:https://generativelanguage\.googleapis\.com/(?:download/)?v1beta/)?"
    r"files/(?P<id>[A-Za-z0-9_-]+)(?::download)?(?:\?alt=media)?"
)


class GeminiError(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status


def check_response(response: httpx.Response) -> None:
    status = response.status_code
    if response.is_success:
        return
    if status == 402:
        raise GeminiError(
            402,
            "Gemini API の前払いクレジットが不足しています。Google AI Studio のプロジェクトでクレジットを追加してください。",
        )
    if status in (401, 403, 404):
        raise GeminiError(
            503, "Gemini API キーと対象プロジェクトの課金・権限を確認してください。"
        )
    if status == 429:
        raise GeminiError(
            429,
            "Gemini API の利用上限に達しました。課金設定と使用量を確認してください。",
        )
    if status in (400, 422):
        raise GeminiError(
            422,
            "Gemini が入力を受け付けませんでした。説明、画像、動画の設定を確認してください。",
        )
    raise GeminiError(502, "Gemini が動画生成に失敗しました。")


def video_output(interaction: dict[str, Any]) -> dict[str, Any]:
    for step in reversed(interaction.get("steps", [])):
        if step.get("type") == "model_output":
            for content in step.get("content", []):
                if content.get("type") == "video" and (
                    content.get("data") or content.get("uri")
                ):
                    return content
    raise GeminiError(
        422,
        "Gemini から動画が返りませんでした。説明や参照画像を変更してお試しください。",
    )


async def download_file(
    client: httpx.AsyncClient, uri: str, headers: dict[str, str]
) -> bytes:
    match = FILE_URI.fullmatch(uri)
    if not match:
        raise GeminiError(502, "Gemini が返した動画の取得先を確認できませんでした。")
    path = f"/v1beta/files/{match['id']}"
    while True:
        response = await client.get(path, headers=headers)
        check_response(response)
        state = response.json().get("state")
        if state == "ACTIVE":
            break
        if state != "PROCESSING":
            raise GeminiError(502, "Gemini の動画をダウンロードできませんでした。")
        await asyncio.sleep(3)

    async with client.stream(
        "GET", f"{path}:download", headers=headers, params={"alt": "media"}
    ) as response:
        if not response.is_redirect:
            return await read_video(response)
        location = response.headers.get("location", "")
    # Fetch signed Google media URLs separately so the API key stays on the API host.
    target = httpx.URL(location)
    if target.scheme != "https" or not target.host.endswith(
        (".googleapis.com", ".googleusercontent.com"),
    ):
        raise GeminiError(502, "Gemini が返した動画の取得先を確認できませんでした。")
    async with client.stream("GET", target) as response:
        return await read_video(response)


async def read_video(response: httpx.Response) -> bytes:
    check_response(response)
    video = bytearray()
    async for chunk in response.aiter_bytes():
        if len(video) + len(chunk) > MAX_VIDEO_BYTES:
            raise GeminiError(
                502, "生成した動画が大きすぎます。解像度か長さを下げてください。"
            )
        video.extend(chunk)
    return bytes(video)


async def generate(
    client: httpx.AsyncClient,
    key: str,
    prompt: str,
    image: tuple[str, bytes] | None,
    *,
    aspect_ratio: str,
    resolution: str,
    duration: int,
    cloud_project: str | None = None,
) -> bytes:
    inputs = [{"type": "text", "text": prompt}]
    if image:
        mime_type, raw = image
        inputs.insert(
            0,
            {
                "type": "image",
                "mime_type": mime_type,
                "data": base64.b64encode(raw).decode(),
            },
        )
    response_format = {
        "type": "video",
        "delivery": "inline" if cloud_project else "uri",
        "aspect_ratio": aspect_ratio,
        "duration": f"{duration}s",
        "resolution": resolution,
    }
    url = "/v1beta/interactions"
    if cloud_project:
        url = f"{CLOUD_ORIGIN}/v1beta1/projects/{cloud_project}/locations/global/interactions"
    headers = {"x-goog-api-key": key}
    try:
        async with asyncio.timeout(TIMEOUT_SECONDS):
            response = await client.post(
                url,
                headers=headers,
                json={
                    "model": MODEL,
                    "input": inputs,
                    "background": False,
                    "store": not cloud_project,
                    "stream": False,
                    "response_format": [response_format]
                    if cloud_project
                    else response_format,
                },
            )
            check_response(response)
            output = video_output(response.json())
            if data := output.get("data"):
                if len(data) > (MAX_VIDEO_BYTES // 3) * 4:
                    raise GeminiError(
                        502,
                        "生成した動画が大きすぎます。解像度か長さを下げてください。",
                    )
                video = base64.b64decode(data, validate=True)
            elif not cloud_project:
                video = await download_file(client, output["uri"], headers)
            else:
                raise GeminiError(
                    502, "Google Cloud から動画データを取得できませんでした。"
                )
    except (TimeoutError, httpx.TimeoutException) as error:
        raise GeminiError(
            504, "動画生成がタイムアウトしました。解像度か長さを下げてください。"
        ) from error
    except (
        httpx.HTTPError,
        ValueError,
        TypeError,
        AttributeError,
        KeyError,
    ) as error:
        raise GeminiError(502, "Gemini の動画応答を取得できませんでした。") from error
    if video[4:8] != b"ftyp":
        raise GeminiError(502, "Gemini から MP4 を取得できませんでした。")
    return video
