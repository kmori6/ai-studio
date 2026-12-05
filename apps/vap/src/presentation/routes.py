import asyncio
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from secrets import compare_digest
from typing import Annotated

import numpy as np
from fastapi import (
    FastAPI,
    File,
    HTTPException,
    Request,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from starlette.concurrency import run_in_threadpool

from application.analyze import Analysis, analyze
from domain.projection import FRAME_SAMPLES, SAMPLE_RATE, Projection
from infrastructure.audio import MAX_FILE_BYTES, decode_audio
from infrastructure.maai_runtime import MaaiPredictor

TOKEN = os.environ.get("STUDIO_VAP_TOKEN", "")
FRAME_BYTES = FRAME_SAMPLES * 4
BUSY = "別の VAP セッションが実行中です。終了後にもう一度お試しください。"


def authorized(header: str | None) -> bool:
    return bool(TOKEN) and compare_digest(
        (header or "").encode(), f"Bearer {TOKEN}".encode()
    )


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.predictor = await run_in_threadpool(MaaiPredictor)
    app.state.session = asyncio.Lock()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health")
def health(request: Request) -> dict[str, bool]:
    if not authorized(request.headers.get("authorization")):
        raise HTTPException(401)
    return {"ready": True}


def analyze_file(data: bytes, model: MaaiPredictor) -> Analysis:
    model.reset()
    try:
        return analyze(decode_audio(data), model)
    finally:
        model.reset()


@app.post("/analyze")
async def analyze_upload(
    request: Request, file: Annotated[UploadFile, File()]
) -> Analysis:
    if not authorized(request.headers.get("authorization")):
        raise HTTPException(401)
    data = await file.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(413, "音声ファイルは 32 MB 以下にしてください。")
    session = request.app.state.session
    if session.locked():
        raise HTTPException(409, BUSY)
    async with session:
        try:
            return await run_in_threadpool(
                analyze_file, data, request.app.state.predictor
            )
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc


def predict_packet(
    model: MaaiPredictor, pending: bytearray, frames_sent: int
) -> list[Projection]:
    results = []
    frame_count = len(pending) // FRAME_BYTES
    for index in range(frame_count):
        start = index * FRAME_BYTES
        frame = (
            np.frombuffer(pending[start : start + FRAME_BYTES], dtype="<i2")
            .astype(np.float32)
            .reshape(-1, 2)
        )
        time = (frames_sent + index + 1) * FRAME_SAMPLES / SAMPLE_RATE
        results.append(model.predict(frame / 32768.0, time))
    del pending[: frame_count * FRAME_BYTES]
    return results


@app.websocket("/stream")
async def stream(socket: WebSocket) -> None:
    if not authorized(socket.headers.get("authorization")):
        await socket.close(code=1008)
        return
    await socket.accept()
    session = socket.app.state.session
    if session.locked():
        await socket.send_json({"type": "error", "message": BUSY})
        await socket.close(code=1013)
        return
    model: MaaiPredictor = socket.app.state.predictor
    async with session:
        await run_in_threadpool(model.reset)
        pending = bytearray()
        frames_sent = 0
        try:
            await socket.send_json({"type": "ready"})
            while True:
                data = await asyncio.wait_for(socket.receive_bytes(), timeout=15)
                if not data or len(data) % 4 or len(data) > 16384:
                    await socket.close(code=1003)
                    return
                pending.extend(data)
                if len(pending) >= FRAME_BYTES:
                    predictions = await run_in_threadpool(
                        predict_packet, model, pending, frames_sent
                    )
                    frames_sent += len(predictions)
                    for result in predictions:
                        await socket.send_json({"type": "projection", **result})
        except WebSocketDisconnect:
            return
        except TimeoutError:
            await socket.close(code=1001)
        except KeyError:
            await socket.close(code=1003)
        finally:
            await run_in_threadpool(model.reset)
