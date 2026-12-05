import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated, Literal

import httpx
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, StringConstraints

from infrastructure.cloud import LiveSessionError, create_session
from presentation.auth import authorized


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    async with httpx.AsyncClient(timeout=20, trust_env=False) as client:
        app.state.http = client
        yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health")
def health(authorization: Annotated[str | None, Header()] = None) -> dict[str, bool]:
    if not authorized(authorization):
        raise HTTPException(401)
    return {"ready": True}


class SdpOffer(BaseModel):
    sdp: Annotated[str, StringConstraints(min_length=4, max_length=32_768)]
    instructions: Annotated[str, StringConstraints(max_length=2_000)]
    voice: Literal["marin", "cedar", "alloy", "coral"]


@app.post("/session", status_code=201)
async def session(
    offer: SdpOffer, authorization: Annotated[str | None, Header()] = None
) -> dict[str, str]:
    if not authorized(authorization):
        raise HTTPException(401)
    if not offer.sdp.startswith("v=0"):
        raise HTTPException(400, "WebRTC の接続情報が無効です。")
    try:
        answer = await create_session(
            app.state.http,
            os.environ.get("OPENAI_API_KEY", "").strip(),
            offer.sdp,
            offer.instructions,
            offer.voice,
        )
    except LiveSessionError as exc:
        raise HTTPException(exc.status, str(exc)) from exc
    return {"sdp": answer}
