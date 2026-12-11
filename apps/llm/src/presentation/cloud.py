import asyncio
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from secrets import compare_digest
from typing import Annotated, Literal

import httpx
from fastapi import (
    Depends,
    FastAPI,
    Header,
    HTTPException,
    Request,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, StringConstraints
from websockets.exceptions import WebSocketException

from infrastructure.openai import (
    OpenAiError,
    QueryValue,
    connect_responses,
    request_responses,
    response_chunks,
)

TOKEN = os.environ.get("STUDIO_LLM_TOKEN", "")
ResourceId = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,168}$")]
CONVERSATION_OPERATIONS = {
    "conversation_create": ("POST", ""),
    "conversation_retrieve": ("GET", ""),
    "conversation_update": ("POST", ""),
    "conversation_delete": ("DELETE", ""),
    "conversation_items_create": ("POST", "/items"),
    "conversation_items_list": ("GET", "/items"),
    "conversation_item_retrieve": ("GET", "/items/{item_id}"),
    "conversation_item_delete": ("DELETE", "/items/{item_id}"),
}


def authorize(authorization: Annotated[str | None, Header()] = None) -> None:
    if not TOKEN or not compare_digest(
        (authorization or "").encode(), f"Bearer {TOKEN}".encode()
    ):
        raise HTTPException(401)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(900, connect=15), trust_env=False
    ) as client:
        app.state.http = client
        yield


app = FastAPI(
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    dependencies=[Depends(authorize)],
)


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class LegacyChat(BaseModel):
    model: Annotated[
        str, StringConstraints(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_:.\-/]{0,127}$")
    ]
    instructions: Annotated[str, StringConstraints(max_length=8_000)] = ""
    messages: Annotated[list[Message], Field(min_length=1, max_length=200)]


class Operation(BaseModel):
    operation: str
    response_id: ResourceId | None = None
    conversation_id: ResourceId | None = None
    item_id: ResourceId | None = None
    parameters: dict[str, object] = Field(default_factory=dict)


@app.get("/health")
def health() -> dict[str, bool]:
    return {"ready": True}


@app.post("/chat")
async def chat(body: dict[str, object], request: Request) -> StreamingResponse:
    # Preserve the original text-chat contract for existing callers.
    if "messages" in body and "input" not in body:
        try:
            legacy = LegacyChat.model_validate(body)
        except ValueError as exc:
            raise HTTPException(
                422, "メッセージかモデル ID を確認してください。"
            ) from exc
        if (
            legacy.messages[-1].role != "user"
            or not legacy.messages[-1].content.strip()
        ):
            raise HTTPException(422, "メッセージを入力してください。")
        body = {
            "model": legacy.model,
            "input": [message.model_dump() for message in legacy.messages],
            "stream": True,
            "store": False,
        }
        if legacy.instructions:
            body["instructions"] = legacy.instructions
    return await forward(request, "POST", "/responses", body=body)


@app.post("/operations")
async def operations(body: Operation, request: Request) -> StreamingResponse:
    if body.operation in CONVERSATION_OPERATIONS:
        method, suffix = CONVERSATION_OPERATIONS[body.operation]
        path = "/conversations"
        if body.operation != "conversation_create":
            if not body.conversation_id or not body.conversation_id.startswith("conv_"):
                raise HTTPException(422, "Conversation ID を確認してください。")
            if "{item_id}" in suffix and not body.item_id:
                raise HTTPException(422, "Item ID を入力してください。")
            path += f"/{body.conversation_id}{suffix.format(item_id=body.item_id)}"
    elif body.operation in ("count", "compact"):
        method = "POST"
        path = (
            "/responses/input_tokens"
            if body.operation == "count"
            else "/responses/compact"
        )
    elif body.operation in ("retrieve", "input_items", "cancel", "delete"):
        if not body.response_id or not body.response_id.startswith("resp_"):
            raise HTTPException(422, "Response ID を確認してください。")
        path = f"/responses/{body.response_id}"
        method = "GET"
        if body.operation == "cancel":
            return await forward(request, "POST", f"{path}/cancel")
        if body.operation == "delete":
            return await forward(request, "DELETE", path)
        if body.operation == "input_items":
            path += "/input_items"
    else:
        raise HTTPException(422, "利用できるレスポンス操作を選択してください。")

    if method == "POST":
        return await forward(request, method, path, body=body.parameters)
    if method == "DELETE":
        return await forward(request, method, path)
    query: list[tuple[str, QueryValue]] = []
    for name, value in body.parameters.items():
        values = value if isinstance(value, list) else [value]
        if isinstance(value, list):
            name = f"{name.removesuffix('[]')}[]"
        for item in values:
            if not isinstance(item, (str, int, float, bool)) and item is not None:
                raise HTTPException(422, f"クエリ項目 {name} の値を確認してください。")
            query.append((name, item))
    return await forward(request, "GET", path, params=query)


async def forward(
    request: Request,
    method: str,
    path: str,
    *,
    body: dict[str, object] | None = None,
    params: list[tuple[str, QueryValue]] | None = None,
) -> StreamingResponse:
    try:
        upstream = await request_responses(
            request.app.state.http,
            os.environ.get("OPENAI_API_KEY", "").strip(),
            method,
            path,
            body=body,
            params=params,
            multi_agent=request.headers.get("x-studio-responses-beta") == "multi-agent",
        )
    except OpenAiError as exc:
        raise HTTPException(exc.status, str(exc)) from exc
    return StreamingResponse(
        response_chunks(upstream),
        status_code=upstream.status_code,
        media_type=upstream.headers.get("content-type", "application/json"),
    )


@app.websocket("/websocket")
async def websocket(browser: WebSocket, multi_agent: bool = False) -> None:
    await browser.accept()
    try:
        async with connect_responses(
            os.environ.get("OPENAI_API_KEY", "").strip(), multi_agent
        ) as upstream:

            async def send_upstream() -> None:
                async for message in browser.iter_text():
                    await upstream.send(message)

            async def send_browser() -> None:
                async for message in upstream:
                    await browser.send_text(
                        message if isinstance(message, str) else message.decode()
                    )

            tasks = [
                asyncio.create_task(send_upstream()),
                asyncio.create_task(send_browser()),
            ]
            try:
                done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
                for task in done:
                    task.result()
                if tasks[0] in done:
                    return
            finally:
                for task in tasks:
                    task.cancel()
                await asyncio.gather(*tasks, return_exceptions=True)
    except WebSocketDisconnect:
        return
    except OpenAiError as exc:
        await browser.send_json({"type": "error", "message": str(exc)})
    except (WebSocketException, OSError, TimeoutError):
        await browser.send_json(
            {
                "type": "error",
                "message": "Responses API の WebSocket 接続が終了しました。",
            }
        )
    await browser.close()
