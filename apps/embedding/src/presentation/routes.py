import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from secrets import compare_digest
from typing import Annotated

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse

from domain.embedding import Purpose
from infrastructure.gemma import Embedder
from infrastructure.media import (
    MAX_FILE_BYTES,
    MAX_TOTAL_BYTES,
    read_audio,
    read_image,
    read_video,
)

TOKEN = os.environ.get("STUDIO_EMBEDDING_TOKEN", "")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.embedder = Embedder(Path(os.environ["STUDIO_EMBEDDING_MODEL_PATH"]))
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/ready")
def ready() -> dict[str, object]:
    return {"ready": True, "device": "gpu:0", "capabilities": ["embedding"]}


@app.get("/health")
def health(request: Request) -> dict[str, bool]:
    header = request.headers.get("authorization", "").encode()
    if not TOKEN or not compare_digest(header, f"Bearer {TOKEN}".encode()):
        raise HTTPException(401)
    return {"ready": True}


@app.post("/encode")
def encode(
    request: Request,
    text: Annotated[str, Form(max_length=8000)] = "",
    purpose: Annotated[Purpose, Form()] = "plain",
    dimensions: Annotated[int, Form()] = 768,
    image: Annotated[UploadFile | None, File()] = None,
    audio: Annotated[UploadFile | None, File()] = None,
    video: Annotated[UploadFile | None, File()] = None,
) -> JSONResponse:
    health(request)
    text = text.strip()
    sizes = [item.size or 0 for item in (image, audio, video) if item is not None]
    if any(size == 0 for size in sizes) or not (text or sizes):
        raise HTTPException(
            422, "テキストか、有効なメディアファイルを追加してください。"
        )
    if any(size > MAX_FILE_BYTES for size in sizes) or sum(sizes) > MAX_TOTAL_BYTES:
        raise HTTPException(413, "添付ファイルは各32 MB、合計64 MB以下にしてください。")
    if dimensions not in (128, 256, 512, 768):
        raise HTTPException(422, "128・256・512・768 次元から選んでください。")
    embedder: Embedder = request.app.state.embedder
    try:
        vision = read_image(image.file) if image else None
        sound = read_audio(audio.file) if audio else None
        frames = read_video(video.file) if video else None
    except ValueError as error:
        raise HTTPException(422, str(error)) from None
    try:
        vector, tokens = embedder.encode(
            text, vision, sound, frames, purpose, dimensions
        )
    except ValueError as error:
        raise HTTPException(422, str(error)) from None
    return JSONResponse(
        {
            "vector": vector,
            "dimensions": dimensions,
            "tokens": tokens,
            "purpose": purpose,
        },
        headers={"Cache-Control": "no-store"},
    )
