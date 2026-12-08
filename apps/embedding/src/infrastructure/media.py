import math
import subprocess
from typing import BinaryIO

import numpy as np
from numpy.typing import NDArray
from PIL import Image, ImageOps

MAX_FILE_BYTES = 32 * 1024 * 1024
MAX_TOTAL_BYTES = 64 * 1024 * 1024
MAX_SECONDS = 60
SAMPLE_RATE = 16_000
VIDEO_EDGE = 384
VIDEO_FRAMES = 16


def read_image(source: BinaryIO) -> Image.Image:
    try:
        with Image.open(source) as image:
            if image.format not in {"PNG", "JPEG", "WEBP"}:
                raise ValueError("画像は PNG、JPEG、WebP に対応しています。")
            if image.width * image.height > 40_000_000:
                raise ValueError("画像は4,000万画素以下にしてください。")
            upright = ImageOps.exif_transpose(image)
            upright.thumbnail((1600, 1600))
            return upright.convert("RGB")
    except (OSError, Image.DecompressionBombError):
        raise ValueError("画像を読み取れませんでした。") from None


def decode(source: BinaryIO, arguments: list[str]) -> bytes:
    source.seek(0)
    return subprocess.run(
        arguments,
        stdin=source,
        capture_output=True,
        check=True,
        timeout=30,
    ).stdout


def read_audio(source: BinaryIO) -> NDArray[np.float32]:
    try:
        pcm = decode(
            source,
            [
                "ffmpeg",
                "-nostdin",
                "-loglevel",
                "error",
                "-protocol_whitelist",
                "fd",
                "-i",
                "fd:",
                "-map",
                "0:a:0",
                "-t",
                str(MAX_SECONDS + 1),
                "-ac",
                "1",
                "-ar",
                str(SAMPLE_RATE),
                "-f",
                "f32le",
                "pipe:1",
            ],
        )
    except (OSError, subprocess.SubprocessError):
        raise ValueError(
            "音声を読み取れませんでした。WAV または MP3 でお試しください。"
        ) from None
    samples = np.frombuffer(pcm, dtype="<f4")
    if len(samples) < 320 or not np.isfinite(samples).all():
        raise ValueError("読み取れる音声がありません。")
    if len(samples) > SAMPLE_RATE * MAX_SECONDS:
        raise ValueError("音声は60秒以内にしてください。")
    return samples


def read_video(source: BinaryIO) -> NDArray[np.uint8]:
    try:
        duration = float(
            decode(
                source,
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-protocol_whitelist",
                    "fd",
                    "-show_entries",
                    "format=duration",
                    "-of",
                    "csv=p=0",
                    "fd:",
                ],
            )
        )
    except (OSError, ValueError, subprocess.SubprocessError):
        raise ValueError(
            "動画の長さを取得できませんでした。MP4 や WebM でお試しください。"
        ) from None
    if not math.isfinite(duration) or duration <= 0 or duration > MAX_SECONDS:
        raise ValueError("動画は60秒以内にしてください。")

    fps = min(max(1, 1 / duration), VIDEO_FRAMES / duration)
    edge = VIDEO_EDGE
    filters = (
        f"fps={fps:.8f},scale={edge}:{edge}:force_original_aspect_ratio=decrease,"
        f"pad={edge}:{edge}:(ow-iw)/2:(oh-ih)/2"
    )
    try:
        frames = decode(
            source,
            [
                "ffmpeg",
                "-nostdin",
                "-loglevel",
                "error",
                "-protocol_whitelist",
                "fd",
                "-i",
                "fd:",
                "-map",
                "0:v:0",
                "-vf",
                filters,
                "-frames:v",
                str(VIDEO_FRAMES),
                "-threads",
                "1",
                "-pix_fmt",
                "rgb24",
                "-f",
                "rawvideo",
                "pipe:1",
            ],
        )
    except (OSError, subprocess.SubprocessError):
        raise ValueError(
            "動画を読み取れませんでした。MP4 や WebM でお試しください。"
        ) from None
    if not frames or len(frames) % (edge * edge * 3):
        raise ValueError("読み取れる映像がありません。")
    return np.frombuffer(frames, dtype=np.uint8).reshape(-1, edge, edge, 3).copy()
