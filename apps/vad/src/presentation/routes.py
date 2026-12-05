import asyncio
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from secrets import compare_digest
from typing import Annotated

import numpy as np
import onnxruntime as ort
from fastapi import (
    FastAPI,
    File,
    Form,
    HTTPException,
    Request,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from starlette.concurrency import run_in_threadpool

from application.analyze import Analysis, analyze
from domain.voice import FRAME_SAMPLES, SpeechActivity
from infrastructure.audio import MAX_FILE_BYTES, decode_audio
from infrastructure.silero import SpeechScorer, load_session

TOKEN = os.environ.get("STUDIO_VAD_TOKEN", "")
FRAME_BYTES = FRAME_SAMPLES * 2


def authorized(header: str | None) -> bool:
    return bool(TOKEN) and compare_digest(
        (header or "").encode(), f"Bearer {TOKEN}".encode()
    )


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.session = await run_in_threadpool(
        load_session, os.getenv("VAD_MODEL_PATH", "/app/silero_vad.onnx")
    )
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health")
def health(request: Request) -> dict[str, bool]:
    if not authorized(request.headers.get("authorization")):
        raise HTTPException(401)
    return {"ready": True}


def analyze_file(
    data: bytes, session: ort.InferenceSession, threshold: float
) -> Analysis:
    return analyze(decode_audio(data), SpeechScorer(session), threshold)


@app.post("/analyze")
async def analyze_upload(
    request: Request,
    file: Annotated[UploadFile, File()],
    threshold: Annotated[float, Form(ge=0.1, le=0.9)] = 0.5,
) -> Analysis:
    if not authorized(request.headers.get("authorization")):
        raise HTTPException(401)
    data = await file.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(413, "音声ファイルは 32 MB 以下にしてください。")
    try:
        return await run_in_threadpool(
            analyze_file, data, request.app.state.session, threshold
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.websocket("/stream")
async def stream(socket: WebSocket) -> None:
    if not authorized(socket.headers.get("authorization")):
        await socket.close(code=1008)
        return
    try:
        threshold = float(socket.query_params.get("threshold", "0.5"))
    except ValueError:
        threshold = 0
    if not 0.1 <= threshold <= 0.9:
        await socket.close(code=1008)
        return
    await socket.accept()
    scorer = SpeechScorer(socket.app.state.session)
    activity = SpeechActivity(threshold)
    pending = bytearray()
    offset = 0
    try:
        await socket.send_json({"type": "ready"})
        while True:
            data = await asyncio.wait_for(socket.receive_bytes(), timeout=15)
            if not data or len(data) % 2 or len(data) > 8192:
                await socket.close(code=1003)
                return
            pending.extend(data)
            probability = None
            while len(pending) >= FRAME_BYTES:
                frame = np.frombuffer(pending[:FRAME_BYTES], dtype="<i2").astype(
                    np.float32
                )
                del pending[:FRAME_BYTES]
                probability = scorer.score(frame / 32768.0)
                activity.update(probability, offset)
                offset += FRAME_SAMPLES
            if probability is not None:
                await socket.send_json(
                    {
                        "type": "activity",
                        "speaking": activity.speaking,
                        "probability": probability,
                    }
                )
    except WebSocketDisconnect:
        return
    except TimeoutError:
        await socket.close(code=1001)
    except KeyError:
        await socket.close(code=1003)
