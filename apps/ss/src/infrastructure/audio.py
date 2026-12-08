import subprocess
from typing import BinaryIO

import numpy as np
from numpy.typing import NDArray

from domain.audio import MAX_SECONDS, SAMPLE_RATE


def decode_mixture(source: BinaryIO) -> NDArray[np.float32]:
    try:
        source.seek(0)
        pcm = subprocess.run(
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
                "s16le",
                "pipe:1",
            ],
            stdin=source,
            capture_output=True,
            check=True,
            timeout=15,
        ).stdout
    except (OSError, subprocess.SubprocessError):
        raise ValueError(
            "音声を読み込めませんでした。WAV または MP3 でお試しください。"
        ) from None
    if len(pcm) < SAMPLE_RATE // 5:
        raise ValueError("音声は 0.1 秒以上にしてください。")
    if len(pcm) > 2 * SAMPLE_RATE * MAX_SECONDS:
        raise ValueError(f"音声は {MAX_SECONDS} 秒以内にしてください。")
    return np.frombuffer(pcm, dtype="<i2").astype(np.float32) / np.float32(32768)
