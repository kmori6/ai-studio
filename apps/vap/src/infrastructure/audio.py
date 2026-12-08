import subprocess
from tempfile import TemporaryFile

import numpy as np
from numpy.typing import NDArray

from domain.projection import SAMPLE_RATE

MAX_FILE_BYTES = 32 * 1024 * 1024
MAX_SECONDS = 120


def decode_audio(data: bytes) -> NDArray[np.float32]:
    try:
        with TemporaryFile() as source:
            source.write(data)
            source.seek(0)
            output = subprocess.run(
                [
                    "ffmpeg",
                    "-nostdin",
                    "-hide_banner",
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
                    "-af",
                    "pan=stereo|c0=c0|c1=c1",
                    "-ar",
                    str(SAMPLE_RATE),
                    "-f",
                    "f32le",
                    "pipe:1",
                ],
                stdin=source,
                capture_output=True,
                check=True,
                timeout=30,
            ).stdout
    except (subprocess.SubprocessError, OSError) as exc:
        raise ValueError("音声を読み込めませんでした。") from exc
    audio = np.frombuffer(output, dtype="<f4").reshape(-1, 2)
    if not len(audio) or not np.isfinite(audio).all():
        raise ValueError("読み取れる音声がありません。")
    if len(audio) > SAMPLE_RATE * MAX_SECONDS:
        raise ValueError("音声ファイルは 2 分以内にしてください。")
    return audio
