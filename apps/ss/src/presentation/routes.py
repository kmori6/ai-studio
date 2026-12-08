import logging
import os
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from secrets import compare_digest, token_hex
from threading import Lock
from typing import Annotated

from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse

from application.separate import separate_speakers
from domain.audio import MAX_AUDIO_BYTES
from infrastructure.audio import decode_mixture
from infrastructure.mossformer import MossFormer

TOKEN = os.getenv("STUDIO_SPEECH_SEPARATION_TOKEN", "")
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    if not TOKEN:
        raise RuntimeError("Start speech separation through the AI Studio API.")
    app.state.model = MossFormer(
        Path(os.environ["STUDIO_SPEECH_SEPARATION_MODEL_PATH"])
    )
    app.state.session = Lock()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


def authorize(request: Request) -> None:
    header = request.headers.get("authorization", "").encode()
    if not TOKEN or not compare_digest(header, f"Bearer {TOKEN}".encode()):
        raise HTTPException(401)


@app.get("/ready")
@app.get("/health", dependencies=[Depends(authorize)])
def ready() -> dict[str, object]:
    return {"ready": True, "device": "gpu:0", "capabilities": ["speech-separation"]}


@app.post("/separate", dependencies=[Depends(authorize)])
def separate(
    request: Request, file: Annotated[UploadFile, File()]
) -> StreamingResponse:
    if not file.size:
        raise HTTPException(422, "音声ファイルを選んでください。")
    if file.size > MAX_AUDIO_BYTES:
        raise HTTPException(413, "音声ファイルは 32 MB 以下にしてください。")
    try:
        mixture = decode_mixture(file.file)
    except ValueError as error:
        raise HTTPException(422, str(error)) from None

    session = request.app.state.session
    if not session.acquire(blocking=False):
        raise HTTPException(409, "別の音声を分離しています。")
    try:
        tracks = separate_speakers(request.app.state.model, mixture)
    except RuntimeError:
        logger.exception("Speech separation failed")
        raise HTTPException(502, "音声の分離に失敗しました。") from None
    finally:
        session.release()

    boundary = token_hex(16)

    def parts() -> Iterator[bytes]:
        for index, audio in enumerate(tracks, start=1):
            name = f"speaker-{index}"
            yield (
                f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; '
                f'filename="{name}.wav"\r\nContent-Type: audio/wav\r\n\r\n'
            ).encode()
            yield audio
            yield b"\r\n"
        yield f"--{boundary}--\r\n".encode()

    return StreamingResponse(
        parts(),
        media_type=f"multipart/form-data; boundary={boundary}",
        headers={"Cache-Control": "no-store"},
    )
