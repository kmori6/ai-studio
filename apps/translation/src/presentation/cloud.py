import asyncio
import base64
import json
import os
import secrets

from fastapi import FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from starlette.websockets import WebSocketState
from websockets.asyncio.client import ClientConnection, connect
from websockets.exceptions import WebSocketException

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
TOKEN = os.environ.get("STUDIO_TRANSLATION_TOKEN", "")
KEY = os.environ.get("OPENAI_API_KEY", "").strip()
LANGUAGES = {
    "en",
    "ja",
    "zh",
    "ko",
    "fr",
    "de",
    "es",
    "it",
    "pt",
    "hi",
    "id",
    "vi",
    "ru",
}


def allowed(authorization: str) -> bool:
    return bool(TOKEN) and secrets.compare_digest(
        authorization.encode(), f"Bearer {TOKEN}".encode()
    )


@app.get("/health")
def health(authorization: str = Header("")) -> dict[str, bool]:
    if not allowed(authorization):
        raise HTTPException(401)
    return {"ready": True}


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
                    "message": "apps/translation/.env に OPENAI_API_KEY を設定してください。",
                }
            )
            return
        language = await asyncio.wait_for(browser.receive_text(), 10)
        if language not in LANGUAGES:
            await browser.send_json(
                {"type": "error", "message": "翻訳先の言語を選択してください。"}
            )
            return
        await relay(browser, language)
    except WebSocketDisconnect:
        return
    except (TimeoutError, WebSocketException, OSError):
        await browser.send_json(
            {
                "type": "error",
                "message": "OpenAI のリアルタイム翻訳に接続できませんでした。",
            }
        )
    finally:
        if browser.client_state != WebSocketState.DISCONNECTED:
            await browser.close()


async def send_audio(browser: WebSocket, upstream: ClientConnection) -> None:
    while True:
        message = await browser.receive()
        if message["type"] == "websocket.disconnect":
            return
        if (chunk := message.get("bytes")) and len(chunk) % 2 == 0:
            await upstream.send(
                json.dumps(
                    {
                        "type": "session.input_audio_buffer.append",
                        "audio": base64.b64encode(chunk).decode("ascii"),
                    }
                )
            )
        elif message.get("text") == "finish":
            await upstream.send('{"type":"session.close"}')
            while (await browser.receive())["type"] != "websocket.disconnect":
                pass
            return


async def receive_translation(browser: WebSocket, upstream: ClientConnection) -> None:
    async for message in upstream:
        event = json.loads(message)
        match event["type"]:
            case "session.updated":
                await browser.send_json({"type": "ready"})
            case "session.output_transcript.delta":
                await browser.send_json({"type": "partial", "delta": event["delta"]})
            case "session.output_audio.delta":
                await browser.send_bytes(base64.b64decode(event["delta"]))
            case "session.closed":
                await browser.send_json({"type": "done"})
                return
            case "error":
                await browser.send_json(
                    {
                        "type": "error",
                        "message": "OpenAI が音声または翻訳先の言語を受け付けませんでした。",
                    }
                )
                return


async def relay(browser: WebSocket, language: str) -> None:
    async with connect(
        "wss://api.openai.com/v1/realtime/translations?model=gpt-realtime-translate",
        additional_headers={"Authorization": f"Bearer {KEY}"},
        open_timeout=10,
        close_timeout=2,
    ) as upstream:
        await upstream.send(
            json.dumps(
                {
                    "type": "session.update",
                    "session": {"audio": {"output": {"language": language}}},
                }
            )
        )
        tasks = (
            asyncio.create_task(send_audio(browser, upstream)),
            asyncio.create_task(receive_translation(browser, upstream)),
        )
        try:
            done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                task.result()
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
