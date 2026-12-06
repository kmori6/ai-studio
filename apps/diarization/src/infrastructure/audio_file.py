import subprocess
from tempfile import TemporaryFile

import numpy as np
from domain.audio import MAX_SECONDS, SAMPLE_RATE
from numpy.typing import NDArray

MAX_FILE_BYTES = 32 * 1024 * 1024


def decode_audio(data: bytes) -> NDArray[np.float32]:
    try:
        # A seekable input also works for MP4 and M4A files.
        with TemporaryFile() as source:
            source.write(data)
            source.seek(0)
            decoded = subprocess.run(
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
                stdin=source,
                capture_output=True,
                check=True,
                timeout=45,
            ).stdout
    except (OSError, subprocess.SubprocessError) as error:
        raise ValueError(
            "音声を読み込めませんでした。WAV、MP3 などでお試しください。"
        ) from error
    audio = np.frombuffer(decoded, dtype="<f4")
    if len(audio) < 320 or not np.isfinite(audio).all():
        raise ValueError("読み取れる音声がありません。")
    if len(audio) > SAMPLE_RATE * MAX_SECONDS:
        raise ValueError("音声は10分以内にしてください。")
    return audio
