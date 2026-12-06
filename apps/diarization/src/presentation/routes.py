import asyncio
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from secrets import compare_digest
from typing import Annotated

import numpy as np
from domain.audio import SAMPLE_RATE, Latency
from fastapi import (
    FastAPI,
    File,
    HTTPException,
    Request,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from infrastructure.audio_file import MAX_FILE_BYTES, decode_audio
from infrastructure.nemotron import Diarizer, LiveDiarization
from starlette.concurrency import run_in_threadpool

TOKEN = os.environ.get("STUDIO_DIARIZATION_TOKEN", "")


def authorized(header: str | None) -> bool:
    return bool(TOKEN) and compare_digest(
        (header or "").encode(), f"Bearer {TOKEN}".encode()
    )


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.diarizer = Diarizer(Path(os.environ["STUDIO_DIARIZATION_MODEL_PATH"]))
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/ready")
def ready() -> dict[str, object]:
    return {"ready": True, "device": "gpu:0", "capabilities": ["diarization"]}


@app.get("/health")
def health(request: Request) -> dict[str, bool]:
    if not authorized(request.headers.get("authorization")):
        raise HTTPException(401)
    return {"ready": True}


@app.post("/analyze")
def analyze(request: Request, file: Annotated[UploadFile, File()]) -> dict[str, object]:
    if not authorized(request.headers.get("authorization")):
        raise HTTPException(401)
    data = file.file.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(413, "音声ファイルは 32 MB 以下にしてください。")
    try:
        audio = decode_audio(data)
    except ValueError as error:
        raise HTTPException(422, str(error)) from None
    diarizer: Diarizer = request.app.state.diarizer
    return {
        "duration": len(audio) / SAMPLE_RATE,
        "waveform": [
            [float(chunk.min()), float(chunk.max())]
            for chunk in np.array_split(audio, min(len(audio), 768))
        ],
        "segments": diarizer.analyze(audio),
    }


@app.websocket("/stream")
async def stream(socket: WebSocket, latency: Latency = "low_latency") -> None:
    if not authorized(socket.headers.get("authorization")):
        await socket.close(code=1008)
        return
    await socket.accept()
    session = LiveDiarization(socket.app.state.diarizer, latency)
    try:
        await socket.send_json({"type": "ready"})
        while True:
            message = await asyncio.wait_for(socket.receive(), timeout=15)
            if message["type"] == "websocket.disconnect":
                return
            data = message.get("bytes")
            if not data or len(data) % 2 or len(data) > 8192:
                await socket.close(code=1003)
                return
            if await run_in_threadpool(session.push, data):
                await socket.send_json(
                    {
                        "type": "diarization",
                        "until": session.until,
                        "segments": session.recent,
                    }
                )
    except WebSocketDisconnect:
        return
    except TimeoutError:
        await socket.close(code=1001)
