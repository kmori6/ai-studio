import os
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from secrets import compare_digest, token_hex
from typing import Annotated, Literal

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse

from infrastructure.audio import MAX_FILE_BYTES, mono_wav
from infrastructure.speech import enhance, speech_server

TOKEN = os.environ.get("STUDIO_SPEECH_ENHANCEMENT_TOKEN", "")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    model = Path(os.environ["STUDIO_SPEECH_ENHANCEMENT_MODEL_PATH"])
    async with speech_server(model) as client:
        app.state.speech = client
        yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


def authorize(request: Request) -> None:
    header = request.headers.get("authorization", "").encode()
    if not TOKEN or not compare_digest(header, f"Bearer {TOKEN}".encode()):
        raise HTTPException(401)


@app.get("/ready")
def ready(request: Request) -> dict[str, object]:
    try:
        client: httpx.Client = request.app.state.speech
        client.get("/health", timeout=0.25).raise_for_status()
    except httpx.HTTPError:
        raise HTTPException(503) from None
    return {"ready": True, "device": "gpu:0", "capabilities": ["speech-enhancement"]}


@app.get("/health", dependencies=[Depends(authorize)])
def health(request: Request) -> dict[str, object]:
    return ready(request)


@app.post("/enhance", dependencies=[Depends(authorize)])
def process_audio(
    request: Request,
    file: Annotated[UploadFile, File()],
    bandwidth: Annotated[
        Literal["original", "16000", "24000", "32000", "48000"], Form()
    ] = "original",
) -> StreamingResponse:
    if not file.size:
        raise HTTPException(422, "音声ファイルを選んでください。")
    if file.size > MAX_FILE_BYTES:
        raise HTTPException(413, "音声ファイルは 32 MB 以下にしてください。")
    try:
        original = mono_wav(file.file)
    except ValueError as error:
        raise HTTPException(422, str(error)) from None
    try:
        client: httpx.Client = request.app.state.speech
        enhanced = enhance(client, original, bandwidth)
    except httpx.HTTPError:
        raise HTTPException(
            502, "音声強調に失敗しました。設定や音声ファイルを確認してください。"
        ) from None

    boundary = token_hex(16)

    def parts() -> Iterator[bytes]:
        for name, audio in (("original", original), ("enhanced", enhanced)):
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
