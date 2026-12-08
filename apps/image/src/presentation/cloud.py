import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated, Literal

import httpx
from fastapi import Depends, FastAPI, Form, HTTPException, Request, Response

from domain.image import DEFAULT_OPENAI_MODEL, Size
from infrastructure.openai import OpenAiError
from infrastructure.openai import generate as generate_image
from presentation.auth import authorize


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(105, connect=15), trust_env=False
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
async def generate(
    request: Request,
    prompt: Annotated[str, Form(max_length=4000)],
    model: Annotated[
        str, Form(pattern=r"^gpt-image-[A-Za-z0-9._-]{1,110}$")
    ] = DEFAULT_OPENAI_MODEL,
    size: Annotated[Size, Form()] = "1024x1024",
    quality: Annotated[Literal["low", "medium", "high"], Form()] = "medium",
) -> Response:
    if not prompt.strip():
        raise HTTPException(422, "画像の説明を入力してください。")
    try:
        png = await generate_image(
            request.app.state.client,
            os.getenv("OPENAI_API_KEY", "").strip(),
            prompt.strip(),
            size,
            model,
            quality,
        )
    except OpenAiError as error:
        raise HTTPException(error.status, error.message) from error
    return Response(png, media_type="image/png", headers={"Cache-Control": "no-store"})
