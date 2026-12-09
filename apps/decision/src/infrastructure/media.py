import io
import subprocess
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

import soundfile
from numpy.typing import NDArray
from PIL import Image, ImageOps

from application.decide import InvalidMedia, MediaUpload

SAMPLE_RATE = 16000
MAX_AUDIO_SECONDS = 30


@contextmanager
def prepare_media(
    upload: MediaUpload | None,
) -> Iterator[Image.Image | NDArray | None]:
    if upload is None:
        yield None
        return

    if upload.kind == "image":
        try:
            with Image.open(io.BytesIO(upload.data)) as image:
                converted = ImageOps.exif_transpose(image).convert("RGB")
        except (Image.DecompressionBombError, OSError, ValueError) as exc:
            raise InvalidMedia(
                "画像を読み込めません。別の画像を選んでください。"
            ) from exc
        with converted:
            yield converted
        return

    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / "input"
        target = Path(directory) / "audio.wav"
        source.write_bytes(upload.data)
        try:
            subprocess.run(
                [
                    "ffmpeg",
                    "-nostdin",
                    "-v",
                    "error",
                    "-protocol_whitelist",
                    "file,pipe",
                    "-i",
                    str(source),
                    "-ac",
                    "1",
                    "-ar",
                    str(SAMPLE_RATE),
                    "-c:a",
                    "pcm_s16le",
                    "-y",
                    str(target),
                ],
                check=True,
                capture_output=True,
                timeout=60,
            )
        except FileNotFoundError as exc:
            raise RuntimeError("ffmpeg is required for audio input") from exc
        except subprocess.SubprocessError as exc:
            raise InvalidMedia(
                "音声を読み込めません。別の音声を選んでください。"
            ) from exc

        try:
            with soundfile.SoundFile(target) as audio:
                audio.seek(max(0, len(audio) - SAMPLE_RATE * MAX_AUDIO_SECONDS))
                samples = audio.read(dtype="float32")
            if not samples.size:
                raise ValueError("Empty audio")
        except (RuntimeError, ValueError) as exc:
            raise InvalidMedia(
                "音声を読み込めません。別の音声を選んでください。"
            ) from exc

        yield samples
