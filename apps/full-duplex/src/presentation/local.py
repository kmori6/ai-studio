import asyncio
import logging
import os
import subprocess
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated

import numpy as np
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from haru.backends import FRAME_SAMPLES, LocalBackend, SessionSettings
from haru.session import Frame
from pydantic import BaseModel, StringConstraints, ValidationError
from starlette.concurrency import run_in_threadpool
from starlette.websockets import WebSocketState

from infrastructure.local import decode_reference
from presentation.auth import authorized

logger = logging.getLogger(__name__)
PCM_BYTES = FRAME_SAMPLES * 4
MAX_REFERENCE_BYTES = 12 * 1024 * 1024


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    backend = LocalBackend(os.environ["HARU_MODEL_PATH"], device="cuda")
    await backend.load()
    app.state.backend = backend
    app.state.slot = asyncio.Lock()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/ready")
def ready() -> dict[str, object]:
    return {"ready": True, "device": "gpu:0", "capabilities": ["full-duplex"]}


@app.get("/health")
def health(request: Request) -> dict[str, bool]:
    if not authorized(request.headers.get("authorization")):
        raise HTTPException(401)
    return {"ready": True}


class Options(BaseModel):
    instructions: Annotated[str, StringConstraints(max_length=2_000)]
    speak_first: bool
    reference: bool


async def send_frame(socket: WebSocket, frame: Frame) -> None:
    await socket.send_bytes(frame.audio.astype("<f4", copy=False).tobytes())
    if frame.text:
        await socket.send_json({"type": "text", "text": frame.text})


async def dialogue(socket: WebSocket, backend: LocalBackend) -> None:
    await socket.send_json({"type": "initialize"})
    async with asyncio.timeout(15):
        options = Options.model_validate_json(await socket.receive_text())
        reference = await socket.receive_bytes() if options.reference else None
    if reference is not None:
        try:
            if len(reference) > MAX_REFERENCE_BYTES:
                raise ValueError("Reference exceeds the size limit")
            voice = await run_in_threadpool(decode_reference, reference)
        except (ValueError, subprocess.SubprocessError):
            await socket.send_json(
                {
                    "type": "error",
                    "message": "参照音声を読み取れません。3 秒〜3 分、12 MB 以下でお試しください。",
                }
            )
            return
    else:
        voice = None
    conversation = await backend.open(
        SessionSettings(
            system_prompt=options.instructions,
            speak_first=options.speak_first,
            reference=voice,
        )
    )
    try:
        first = await conversation.start()
        await socket.send_json({"type": "ready"})
        await send_frame(socket, first)
        while True:
            data = await asyncio.wait_for(socket.receive_bytes(), timeout=15)
            if len(data) != PCM_BYTES:
                await socket.close(code=1003)
                return
            samples = np.frombuffer(data, dtype="<f4").copy()
            if not np.isfinite(samples).all():
                await socket.close(code=1003)
                return
            frame = await conversation.step(samples)
            await send_frame(socket, frame)
            if frame.done:
                await socket.send_json({"type": "ended"})
                return
    finally:
        await conversation.close()


@app.websocket("/pcm")
async def pcm(socket: WebSocket) -> None:
    if not authorized(socket.headers.get("authorization")):
        await socket.close(code=1008)
        return
    slot: asyncio.Lock = app.state.slot
    await socket.accept()
    if slot.locked():
        await socket.send_json(
            {"type": "error", "message": "Haru の通話は一度に 1 件までです。"}
        )
        await socket.close()
        return
    try:
        async with slot:
            await dialogue(socket, app.state.backend)
    except WebSocketDisconnect:
        return
    except (ValidationError, TimeoutError, KeyError):
        await socket.send_json(
            {
                "type": "error",
                "message": "通話の設定か音声データを読み取れませんでした。",
            }
        )
    except Exception:
        logger.exception("Haru conversation failed")
        await socket.send_json(
            {"type": "error", "message": "Haru の推論に失敗しました。"}
        )
    if socket.application_state is WebSocketState.CONNECTED:
        await socket.close()
