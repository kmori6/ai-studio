import asyncio
import base64
import json
import os
import secrets
from typing import Annotated, Literal

import httpx
from fastapi import (
    FastAPI,
    File,
    Form,
    Header,
    HTTPException,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
)
from pydantic import BaseModel, Field, ValidationError, field_validator
from starlette.websockets import WebSocketState
from websockets.asyncio.client import ClientConnection, connect
from websockets.exceptions import WebSocketException

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
TOKEN = os.environ.get("STUDIO_ASR_TOKEN", "")
KEY = os.environ.get("OPENAI_API_KEY", "").strip()
MAX_FILE = 25_000_000


def allowed(authorization: str) -> bool:
    return bool(TOKEN) and secrets.compare_digest(
        authorization.encode(), f"Bearer {TOKEN}".encode()
    )


class Hints(BaseModel):
    prompt: str = Field(default="", max_length=500)
    keywords: list[str] = Field(default_factory=list, max_length=30)
    languages: list[str] = Field(default_factory=list, max_length=10)
    delay: Literal["minimal", "low", "medium", "high", "xhigh"] = "medium"

    @field_validator("keywords")
    @classmethod
    def keyword_lines(cls, values: list[str]) -> list[str]:
        if any(
            not value.strip() or len(value) > 120 or set(value) & set("<>\r\n")
            for value in values
        ):
            raise ValueError("Invalid keyword")
        return values

    @field_validator("languages")
    @classmethod
    def language_codes(cls, values: list[str]) -> list[str]:
        if any(
            len(value) > 5
            or not value.isascii()
            or not value.replace("-", "").isalpha()
            for value in values
        ):
            raise ValueError("Invalid language code")
        return values


@app.get("/health")
def health(authorization: Annotated[str, Header()] = "") -> dict[str, bool]:
    if not allowed(authorization):
        raise HTTPException(401)
    return {"ready": True}


@app.post("/transcribe")
async def transcribe(
    file: Annotated[UploadFile, File()],
    settings: Annotated[str, Form()] = "{}",
    authorization: Annotated[str, Header()] = "",
) -> dict:
    health(authorization)
    if not KEY:
        raise HTTPException(503, "apps/asr/.env に OPENAI_API_KEY を設定してください。")
    try:
        hints = Hints.model_validate_json(settings)
    except ValidationError:
        raise HTTPException(422, "認識設定を確認してください。") from None
    if not file.size or file.size > MAX_FILE:
        raise HTTPException(413, "音声ファイルは 25 MB 以下にしてください。")
    parts = [("model", (None, "gpt-transcribe"))]
    if hints.prompt:
        parts.append(("prompt", (None, hints.prompt)))
    parts.extend(("keywords[]", (None, keyword)) for keyword in hints.keywords)
    parts.extend(("languages[]", (None, language)) for language in hints.languages)
    try:
        async with httpx.AsyncClient(timeout=100) as client:
            result = await client.post(
                "https://api.openai.com/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {KEY}"},
                files=[
                    *parts,
                    (
                        "file",
                        (file.filename or "audio.wav", file.file, file.content_type),
                    ),
                ],
            )
    except httpx.HTTPError:
        raise HTTPException(502, "OpenAI に接続できませんでした。") from None
    if result.status_code == 429:
        raise HTTPException(429, "OpenAI の利用上限に達しました。")
    if result.status_code in (401, 403):
        raise HTTPException(
            502, "OpenAI API キーとモデルの利用権限を確認してください。"
        )
    if result.status_code in (400, 413, 422):
        raise HTTPException(422, "OpenAI が音声または認識設定を受け付けませんでした。")
    if not result.is_success:
        raise HTTPException(502, "OpenAI の音声認識に失敗しました。")
    return result.json()


@app.websocket("/stream")
async def stream(browser: WebSocket) -> None:
    if not allowed(browser.headers.get("authorization", "")):
        await browser.close(code=1008)
        return
    await browser.accept()
    try:
        if not KEY:
            await browser.send_json(
                {
                    "type": "error",
                    "message": "apps/asr/.env に OPENAI_API_KEY を設定してください。",
                }
            )
            return
        settings = Hints.model_validate_json(
            await asyncio.wait_for(browser.receive_text(), 10)
        )
        await relay(browser, settings)
    except WebSocketDisconnect:
        return
    except ValidationError:
        await browser.send_json(
            {"type": "error", "message": "認識設定を確認してください。"}
        )
    except (TimeoutError, WebSocketException, OSError):
        await browser.send_json(
            {
                "type": "error",
                "message": "OpenAI のストリーミング認識に接続できませんでした。",
            }
        )
    finally:
        if browser.client_state != WebSocketState.DISCONNECTED:
            await browser.close()


async def relay(browser: WebSocket, hints: Hints) -> None:
    async with connect(
        "wss://api.openai.com/v1/realtime?intent=transcription",
        additional_headers={"Authorization": f"Bearer {KEY}"},
        open_timeout=10,
        close_timeout=2,
    ) as upstream:
        transcription = {
            "model": "gpt-live-transcribe",
            **{name: value for name, value in hints.model_dump().items() if value},
        }
        await upstream.send(
            json.dumps(
                {
                    "type": "session.update",
                    "session": {
                        "type": "transcription",
                        "audio": {
                            "input": {
                                "format": {"type": "audio/pcm", "rate": 24000},
                                "transcription": transcription,
                                "turn_detection": None,
                            }
                        },
                    },
                }
            )
        )

        async def send_audio() -> None:
            size = 0
            while True:
                message = await browser.receive()
                if message["type"] == "websocket.disconnect":
                    return
                if (chunk := message.get("bytes")) and len(chunk) % 2 == 0:
                    size += len(chunk)
                    await upstream.send(
                        json.dumps(
                            {
                                "type": "input_audio_buffer.append",
                                "audio": base64.b64encode(chunk).decode("ascii"),
                            }
                        )
                    )
                elif message.get("text") == "finish":
                    if size < 4800:
                        await browser.send_json(
                            {
                                "type": "error",
                                "message": "0.1 秒以上の音声を入力してください。",
                            }
                        )
                        return
                    await upstream.send('{"type":"input_audio_buffer.commit"}')
                    # Keep listening for a disconnect while the final result is in flight.
                    while (await browser.receive())["type"] != "websocket.disconnect":
                        pass
                    return

        sender = asyncio.create_task(send_audio())
        receiver = asyncio.create_task(receive_transcript(browser, upstream))
        try:
            done, _ = await asyncio.wait(
                (sender, receiver), return_when=asyncio.FIRST_COMPLETED
            )
            for task in done:
                task.result()
        finally:
            for task in (sender, receiver):
                task.cancel()
            await asyncio.gather(sender, receiver, return_exceptions=True)


async def receive_transcript(browser: WebSocket, events: ClientConnection) -> None:
    async for message in events:
        event = json.loads(message)
        match event["type"]:
            case "session.updated":
                await browser.send_json({"type": "ready"})
            case "conversation.item.input_audio_transcription.delta":
                await browser.send_json({"type": "partial", "delta": event["delta"]})
            case "conversation.item.input_audio_transcription.completed":
                await browser.send_json({"type": "final", "text": event["transcript"]})
                return
            case "error" | "conversation.item.input_audio_transcription.failed":
                await browser.send_json(
                    {
                        "type": "error",
                        "message": "OpenAI が音声または認識設定を受け付けませんでした。",
                    }
                )
                return
