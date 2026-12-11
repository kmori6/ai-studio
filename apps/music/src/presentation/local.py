import logging
import os
from asyncio import Lock
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from secrets import randbelow
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Form, HTTPException, Request, Response
from starlette.concurrency import run_in_threadpool
from torch.cuda import OutOfMemoryError

from infrastructure.ace_step import AceStep
from presentation.common import Lyrics, Prompt, authorize, require_prompt

logger = logging.getLogger(__name__)
MAX_SEED = (1 << 32) - 1


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.model = await run_in_threadpool(
        AceStep, Path(os.environ["STUDIO_MUSIC_MODEL_PATH"])
    )
    app.state.inference = Lock()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health", dependencies=[Depends(authorize)])
@app.get("/ready")
def ready() -> dict[str, bool | str | list[str]]:
    return {"ready": True, "device": "cuda:0", "capabilities": ["music-generation"]}


@app.post("/generate", dependencies=[Depends(authorize)])
async def generate_music(
    request: Request,
    prompt: Prompt,
    lyrics: Lyrics = "",
    language: Annotated[Literal["ja", "en", "zh", "ko"], Form()] = "ja",
    duration: Annotated[int, Form(ge=10, le=60)] = 30,
    seed: Annotated[int | None, Form(ge=0, le=MAX_SEED)] = None,
) -> Response:
    prompt = require_prompt(prompt)
    seed = randbelow(MAX_SEED + 1) if seed is None else seed
    async with request.app.state.inference:
        try:
            audio = await run_in_threadpool(
                request.app.state.model.generate,
                prompt,
                lyrics.strip(),
                language,
                duration,
                seed,
            )
        except OutOfMemoryError as error:
            raise HTTPException(
                503, "GPU メモリが不足しました。曲を短くしてください。"
            ) from error
        except Exception as error:
            logger.exception("ACE-Step generation failed")
            raise HTTPException(
                500, "ローカルで音楽を生成できませんでした。"
            ) from error
    return Response(
        audio,
        media_type="audio/wav",
        headers={"Cache-Control": "no-store", "X-Music-Seed": str(seed)},
    )
