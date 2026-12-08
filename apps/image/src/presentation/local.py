import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from secrets import randbits
from typing import Annotated

from fastapi import Depends, FastAPI, Form, HTTPException, Request, Response

from domain.image import Size
from infrastructure.comfy import Comfy, GenerationError, open_comfy
from infrastructure.ming import graph
from presentation.auth import TOKEN, authorize


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    if not TOKEN:
        raise RuntimeError("Start Ming-Image through the AI Studio API.")
    path = Path(os.environ["STUDIO_IMAGE_MODEL_PATH"])
    async with open_comfy(path) as server:
        app.state.comfy = server
        yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/ready")
@app.get("/health", dependencies=[Depends(authorize)])
def ready(request: Request) -> dict[str, object]:
    server: Comfy = request.app.state.comfy
    if server.process.returncode is not None:
        raise HTTPException(503, "画像生成サーバーが停止しました。")
    return {"ready": True, "device": "gpu:0", "capabilities": ["image-generation"]}


@app.post("/generate", dependencies=[Depends(authorize)])
async def generate(
    request: Request,
    prompt: Annotated[str, Form(max_length=4000)],
    size: Annotated[Size, Form()] = "1024x1024",
    seed: Annotated[int | None, Form(ge=0, le=2**53 - 1)] = None,
    steps: Annotated[int, Form(ge=1, le=30)] = 12,
) -> Response:
    if not prompt.strip():
        raise HTTPException(422, "画像の説明を入力してください。")
    server: Comfy = request.app.state.comfy
    if server.lock.locked():
        raise HTTPException(409, "別の画像を生成しています。")
    width, height = (int(part) for part in size.split("x"))
    seed = randbits(53) if seed is None else seed
    async with server.lock:
        try:
            png = await server.generate(
                graph(prompt.strip(), width, height, seed, steps)
            )
        except GenerationError as error:
            raise HTTPException(502, str(error)) from error
    return Response(
        png,
        media_type="image/png",
        headers={"Cache-Control": "no-store", "X-Image-Seed": str(seed)},
    )
