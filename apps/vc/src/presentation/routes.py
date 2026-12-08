import asyncio
import logging
from hmac import compare_digest
from typing import Annotated

from fastapi import APIRouter, File, Form, Header, HTTPException, UploadFile, WebSocket
from starlette.concurrency import run_in_threadpool
from starlette.responses import Response
from starlette.websockets import WebSocketDisconnect

from application.convert import (
    MAX_REFERENCE_BYTES,
    MAX_SOURCE_BYTES,
    SAMPLE_RATE,
    SOURCE_SECONDS,
    AudioError,
    Conversion,
    Preset,
    VoiceModel,
    from_pcm,
    read_wav,
    wav_bytes,
)

logger = logging.getLogger(__name__)
FAILURE = "MeanVC2 で音声を変換できませんでした。"


def router(model: VoiceModel, device: str | None, token: str) -> APIRouter:
    api = APIRouter()
    lock = asyncio.Lock()

    def allowed(authorization: str) -> bool:
        return bool(token) and compare_digest(
            authorization.encode(), f"Bearer {token}".encode()
        )

    @api.get("/ready")
    async def ready() -> dict[str, object]:
        return {
            "ready": bool(device),
            "device": device or "",
            "capabilities": ["voice-conversion"],
        }

    @api.get("/health")
    async def health(authorization: Annotated[str, Header()] = "") -> dict[str, bool]:
        if not allowed(authorization):
            raise HTTPException(401)
        if device is None:
            raise HTTPException(503)
        return {"ready": True}

    @api.post("/convert")
    async def convert(
        source: Annotated[UploadFile, File()],
        reference: Annotated[UploadFile, File()],
        preset: Annotated[Preset, Form()] = Preset.QUALITY,
        authorization: Annotated[str, Header()] = "",
    ) -> Response:
        if not allowed(authorization):
            raise HTTPException(401)
        if device is None:
            raise HTTPException(503)
        source_data = await source.read(MAX_SOURCE_BYTES + 1)
        reference_data = await reference.read(MAX_REFERENCE_BYTES + 1)

        def convert_audio() -> bytes:
            source_audio = read_wav(source_data)
            target_audio = read_wav(reference_data, reference=True)
            conversion = Conversion(model.start(target_audio, preset))
            return wav_bytes(conversion.push(source_audio) + conversion.finish())

        try:
            async with lock:
                result = await run_in_threadpool(convert_audio)
        except AudioError as error:
            raise HTTPException(400, str(error)) from error
        except Exception as error:
            logger.exception("MeanVC2 file conversion failed")
            raise HTTPException(500, FAILURE) from error
        return Response(
            result, media_type="audio/wav", headers={"Cache-Control": "no-store"}
        )

    @api.websocket("/stream")
    async def stream(ws: WebSocket, preset: Preset = Preset.LOW_LATENCY) -> None:
        if not allowed(ws.headers.get("authorization", "")) or device is None:
            await ws.close(code=1008)
            return
        await ws.accept()
        try:
            await ws.send_json({"type": "configure"})
            reference = await asyncio.wait_for(ws.receive_bytes(), 15)
            target_audio = read_wav(reference, reference=True)
            async with lock:
                converter = await run_in_threadpool(model.start, target_audio, preset)
                conversion = Conversion(converter)
                await ws.send_json({"type": "ready"})
                while True:
                    message = await asyncio.wait_for(ws.receive(), 15)
                    if message["type"] == "websocket.disconnect":
                        return
                    if message.get("text") == "finish":
                        break
                    data = message.get("bytes")
                    if not data or len(data) > 8192 or len(data) % 2:
                        raise AudioError("ストリーミングの音声データが無効です。")
                    pcm = await run_in_threadpool(conversion.push, from_pcm(data))
                    if pcm:
                        await ws.send_bytes(pcm)
                    if conversion.samples >= SAMPLE_RATE * SOURCE_SECONDS:
                        break
                tail = await run_in_threadpool(conversion.finish)
                if tail:
                    await ws.send_bytes(tail)
                await ws.send_json({"type": "done"})
                await ws.close()
        except WebSocketDisconnect:
            return
        except (AudioError, TimeoutError) as error:
            detail = (
                str(error)
                if isinstance(error, AudioError)
                else "音声の受信がタイムアウトしました。"
            )
            await ws.send_json({"type": "error", "message": detail})
            await ws.close()
        except Exception:
            logger.exception("MeanVC2 streaming conversion failed")
            await ws.send_json({"type": "error", "message": FAILURE})
            await ws.close()

    return api
