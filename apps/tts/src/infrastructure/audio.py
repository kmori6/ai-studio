import subprocess
import wave
from pathlib import Path
from tempfile import TemporaryFile

from domain.synthesis import REFERENCE_RATE


def decode_reference(data: bytes, output: Path, sample_limit: int) -> int:
    try:
        # A seekable input handles M4A files with metadata at the end.
        with TemporaryFile() as source:
            source.write(data)
            source.seek(0)
            pcm = subprocess.run(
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
                    str((sample_limit + REFERENCE_RATE) / REFERENCE_RATE),
                    "-ac",
                    "1",
                    "-ar",
                    str(REFERENCE_RATE),
                    "-f",
                    "s16le",
                    "pipe:1",
                ],
                stdin=source,
                capture_output=True,
                check=True,
                timeout=30,
            ).stdout
    except (subprocess.SubprocessError, OSError) as exc:
        raise ValueError("参照音声を読み込めませんでした。") from exc
    samples = len(pcm) // 2
    if not samples:
        raise ValueError("参照音声に読み取れる音声がありません。")
    if samples > sample_limit:
        raise ValueError("参照音声の合計は 120 秒以内にしてください。")
    with wave.open(str(output), "wb") as wav:
        wav.setparams((1, 2, REFERENCE_RATE, 0, "NONE", "not compressed"))
        wav.writeframes(pcm)
    return samples
