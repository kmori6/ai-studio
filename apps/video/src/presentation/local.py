import logging
import os
from asyncio import Lock
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from secrets import randbelow
from typing import Annotated, Literal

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
from starlette.concurrency import run_in_threadpool
from torch.cuda import OutOfMemoryError

from infrastructure.wan import InvalidReference, WanVideo
from presentation.common import authorize, read_image

logger = logging.getLogger(__name__)
sizes = {"preview": (512, 288), "standard": (832, 480)}
max_seed = (1 << 32) - 1


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.model = await run_in_threadpool(
        WanVideo, Path(os.environ["STUDIO_VIDEO_MODEL_PATH"])
    )
    app.state.inference = Lock()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health", dependencies=[Depends(authorize)])
@app.get("/ready")
def ready() -> dict[str, bool | str | list[str]]:
    return {"ready": True, "device": "cuda:0", "capabilities": ["video-generation"]}


@app.post("/generate", dependencies=[Depends(authorize)])
async def generate_video(
    request: Request,
    prompt: Annotated[str, Form(min_length=1, max_length=4000)],
    aspect_ratio: Annotated[Literal["16:9", "9:16"], Form()] = "16:9",
    resolution: Annotated[Literal["preview", "standard"], Form()] = "preview",
    duration: Annotated[int, Form(ge=1, le=5)] = 2,
    steps: Annotated[int, Form(ge=1, le=50)] = 50,
    seed: Annotated[int | None, Form(ge=0, le=max_seed)] = None,
    image: Annotated[UploadFile | None, File()] = None,
) -> Response:
    prompt = prompt.strip()
    if not prompt:
        raise HTTPException(422, "動画の説明を入力してください。")
    reference = (await read_image(image))[1] if image else None
    width, height = sizes[resolution]
    size = (width, height) if aspect_ratio == "16:9" else (height, width)
    seed = randbelow(max_seed + 1) if seed is None else seed
    async with request.app.state.inference:
        try:
            video = await run_in_threadpool(
                request.app.state.model.generate,
                prompt,
                reference=reference,
                size=size,
                duration=duration,
                steps=steps,
                seed=seed,
            )
        except InvalidReference as error:
            raise HTTPException(
                422,
                "参照画像を読み込めませんでした。24 メガピクセル以下の JPEG、PNG、WebP を指定してください。",
            ) from error
        except OutOfMemoryError as error:
            raise HTTPException(
                503, "GPU メモリが不足しました。解像度または長さを下げてください。"
            ) from error
        except Exception as error:
            logger.exception("Wan video generation failed")
            raise HTTPException(
                500, "ローカルで動画を生成できませんでした。"
            ) from error
    return Response(
        video,
        media_type="video/mp4",
        headers={"Cache-Control": "no-store", "X-Video-Seed": str(seed)},
    )
