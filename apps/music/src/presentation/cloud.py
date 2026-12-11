import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import Depends, FastAPI, HTTPException, Request, Response

from infrastructure.lyria import ORIGIN, TIMEOUT_SECONDS, LyriaError, generate
from presentation.common import Lyrics, Prompt, authorize, require_prompt


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    async with httpx.AsyncClient(
        base_url=ORIGIN,
        timeout=httpx.Timeout(TIMEOUT_SECONDS, connect=15),
        trust_env=False,
    ) as client:
        app.state.client = client
        yield


app = FastAPI(
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    dependencies=[Depends(authorize)],
)


@app.get("/health")
def health() -> dict[str, bool]:
    return {"ready": True}


@app.post("/generate")
async def generate_music(
    request: Request, prompt: Prompt, lyrics: Lyrics = ""
) -> Response:
    prompt = require_prompt(prompt)
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key:
        raise HTTPException(
            503, "apps/music/.env に GEMINI_API_KEY を設定してください。"
        )
    if lyrics := lyrics.strip():
        prompt = f"{prompt}\n\nUse these lyrics in the song:\n{lyrics}"
    try:
        audio = await generate(request.app.state.client, key, prompt)
    except LyriaError as error:
        raise HTTPException(error.status, str(error)) from error
    return Response(
        audio, media_type="audio/mpeg", headers={"Cache-Control": "no-store"}
    )
