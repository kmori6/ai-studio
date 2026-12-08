import io
import subprocess
import wave
from typing import BinaryIO

MAX_FILE_BYTES = 32 * 1024 * 1024
MAX_SECONDS = 60


def mono_wav(source: BinaryIO) -> bytes:
    try:
        source.seek(0)
        probe = subprocess.run(
            [
                "ffprobe",
                "-v",
                "error",
                "-protocol_whitelist",
                "fd",
                "-select_streams",
                "a:0",
                "-show_entries",
                "stream=sample_rate",
                "-of",
                "csv=p=0",
                "fd:",
            ],
            stdin=source,
            capture_output=True,
            check=True,
            timeout=8,
        )
        rate = min(48_000, max(8_000, int(probe.stdout.strip())))
        source.seek(0)
        samples = subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-v",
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
                str(rate),
                "-f",
                "s16le",
                "pipe:1",
            ],
            stdin=source,
            capture_output=True,
            check=True,
            timeout=15,
        ).stdout
    except (OSError, ValueError, subprocess.SubprocessError):
        raise ValueError(
            "音声を読み込めませんでした。WAV や MP3 でお試しください。"
        ) from None
    if len(samples) < rate // 5:
        raise ValueError("音声は 0.1 秒以上にしてください。")
    if len(samples) > 2 * rate * MAX_SECONDS:
        raise ValueError("音声は 60 秒以内にしてください。")

    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setparams((1, 2, rate, 0, "NONE", ""))
        audio.writeframes(samples)
    return output.getvalue()
