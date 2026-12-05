import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from secrets import compare_digest
from typing import Annotated, Literal

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, StringConstraints

from infrastructure.openai import OpenAiError, open_stream, response_chunks

TOKEN = os.environ.get("STUDIO_LLM_TOKEN", "")


def authorize(authorization: Annotated[str | None, Header()] = None) -> None:
    if not TOKEN or not compare_digest(
        (authorization or "").encode(), f"Bearer {TOKEN}".encode()
    ):
        raise HTTPException(401)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(120, connect=15), trust_env=False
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


class Chat(BaseModel):
    model: Annotated[
        str, StringConstraints(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_:.\-/]{0,127}$")
    ]
    instructions: Annotated[str, StringConstraints(max_length=8_000)] = ""
    messages: Annotated[list[Message], Field(min_length=1, max_length=200)]


@app.get("/health")
def health() -> dict[str, bool]:
    return {"ready": True}


@app.post("/chat")
async def chat(body: Chat, request: Request) -> StreamingResponse:
    if body.messages[-1].role != "user" or not body.messages[-1].content.strip():
        raise HTTPException(422, "メッセージを入力してください。")
    try:
        upstream = await open_stream(
            request.app.state.http,
            os.environ.get("OPENAI_API_KEY", "").strip(),
            body.model,
            [message.model_dump() for message in body.messages],
            body.instructions,
        )
    except OpenAiError as exc:
        raise HTTPException(exc.status, str(exc)) from exc
    return StreamingResponse(response_chunks(upstream), media_type="text/event-stream")
