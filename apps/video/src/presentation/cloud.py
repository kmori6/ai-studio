import os
import re
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated, Literal

import httpx
from fastapi import (
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Request,
    Response,
    UploadFile,
)

from infrastructure.gemini import ORIGIN, TIMEOUT_SECONDS, GeminiError, generate
from presentation.common import authorize, read_image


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


def gemini_credentials() -> tuple[str, str | None]:
    provider = os.getenv("GEMINI_VIDEO_PROVIDER", "developer").strip()
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if provider == "developer":
        if not key:
            raise HTTPException(
                503, "apps/video/.env に GEMINI_API_KEY を設定してください。"
            )
        return key, None
    if provider == "vertex":
        project = os.getenv("GOOGLE_CLOUD_PROJECT", "").strip()
        key = os.getenv("GOOGLE_CLOUD_API_KEY", "").strip() or key
        if not key or not re.fullmatch(r"[a-z][a-z0-9-]{4,28}[a-z0-9]", project):
            raise HTTPException(
                503,
                "apps/video/.env の GOOGLE_CLOUD_PROJECT にプロジェクト ID、GEMINI_API_KEY に Google Cloud の API キーを設定してください。",
            )
        return key, project
    raise HTTPException(
        503, "GEMINI_VIDEO_PROVIDER に developer または vertex を指定してください。"
    )


@app.post("/generate")
async def generate_video(
    request: Request,
    prompt: Annotated[str, Form(min_length=1, max_length=4000)],
    aspect_ratio: Annotated[Literal["16:9", "9:16"], Form()] = "16:9",
    resolution: Annotated[Literal["360p", "720p", "1080p", "4k"], Form()] = "720p",
    duration: Annotated[int, Form(ge=3, le=15)] = 5,
    image: Annotated[UploadFile | None, File()] = None,
) -> Response:
    prompt = prompt.strip()
    if not prompt:
        raise HTTPException(422, "動画の説明を入力してください。")
    key, cloud_project = gemini_credentials()
    reference = await read_image(image) if image else None
    try:
        video = await generate(
            request.app.state.client,
            key,
            prompt,
            reference,
            aspect_ratio=aspect_ratio,
            resolution=resolution,
            duration=duration,
            cloud_project=cloud_project,
        )
    except GeminiError as error:
        raise HTTPException(error.status, str(error)) from error
    return Response(
        video, media_type="video/mp4", headers={"Cache-Control": "no-store"}
    )
