import io
import subprocess
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from PIL import Image, ImageOps

from application.decide import InvalidMedia, MediaUpload


@contextmanager
def prepare_media(
    upload: MediaUpload | None,
) -> Iterator[list[Image.Image | dict[str, str]] | None]:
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
            yield [converted]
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
                    "16000",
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

        yield [{"type": "audio", "path": str(target)}]
