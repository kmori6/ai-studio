import os
import secrets
import struct
import wave
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, BinaryIO

import numpy as np
import numpy.typing as npt
from fastapi import FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from infrastructure.models import SpeechTranslator

TOKEN = os.environ.get("STUDIO_TRANSLATION_TOKEN", "")
LANGUAGES = {
    "ja": "Japanese",
    "en": "English",
    "zh": "Chinese",
    "ko": "Korean",
    "fr": "French",
    "de": "German",
    "es": "Spanish",
    "it": "Italian",
    "pt": "Portuguese",
    "hi": "Hindi",
    "id": "Indonesian",
    "vi": "Vietnamese",
    "ru": "Russian",
}


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.translator = SpeechTranslator(
        Path(os.environ["STUDIO_TRANSLATION_MODEL_PATH"])
    )
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


def read_audio(file: BinaryIO) -> npt.NDArray[np.float32]:
    try:
        with wave.open(file, "rb") as audio:
            frames = audio.getnframes()
            if (
                audio.getnchannels() != 1
                or audio.getsampwidth() != 2
                or audio.getframerate() != 16_000
                or not 320 <= frames <= 300 * 16_000
            ):
                raise ValueError("Unexpected WAV format")
            pcm = audio.readframes(frames)
            if len(pcm) != frames * 2:
                raise ValueError("Truncated WAV")
    except (ValueError, wave.Error, EOFError, struct.error):
        raise HTTPException(422, "5分以内のモノラル音声を選んでください。") from None
    samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32)
    samples *= np.float32(1 / 32768)
    return samples


@app.get("/ready")
def ready() -> dict[str, object]:
    return {"ready": True, "device": "gpu:0", "capabilities": ["translation"]}


@app.get("/health")
def health(authorization: Annotated[str, Header()] = "") -> dict[str, bool]:
    if not TOKEN or not secrets.compare_digest(
        authorization.encode(), f"Bearer {TOKEN}".encode()
    ):
        raise HTTPException(401)
    return {"ready": True}


@app.post("/translate")
def translate(
    request: Request,
    file: Annotated[UploadFile, File()],
    source: Annotated[str, Form()] = "auto",
    authorization: Annotated[str, Header()] = "",
) -> dict[str, str]:
    health(authorization)
    if source != "auto" and source not in LANGUAGES:
        raise HTTPException(422, "音声の言語を確認してください。")
    translator: SpeechTranslator = request.app.state.translator
    transcript, translation = translator.translate(
        read_audio(file.file), LANGUAGES.get(source)
    )
    return {"transcript": transcript, "translation": translation}
