import asyncio
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from secrets import compare_digest
from typing import Annotated

from fastapi import FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from starlette.concurrency import run_in_threadpool

from application.synthesize import synthesize as run_synthesis
from domain.synthesis import MAX_REFERENCE_BYTES, MAX_REFERENCES, SynthesisOptions
from infrastructure.audio import decode_audio
from infrastructure.irodori import Irodori

TOKEN = os.getenv("STUDIO_TTS_TOKEN", "")
DEVICE = os.getenv("IRODORI_DEVICE", "cuda")


def require_auth(request: Request) -> None:
    authorization = request.headers.get("authorization", "")
    if not TOKEN or not compare_digest(
        authorization.encode(), f"Bearer {TOKEN}".encode()
    ):
        raise HTTPException(401)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    if not TOKEN:
        raise RuntimeError("Start TTS through the AI Studio API.")
    app.state.engine = await run_in_threadpool(
        Irodori,
        Path(os.getenv("IRODORI_MODEL_PATH", "/models/irodori-tts-v5-small")),
        DEVICE,
    )
    app.state.session = asyncio.Lock()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/ready")
def ready() -> dict[str, object]:
    return {
        "ready": True,
        "device": "gpu:0" if DEVICE == "cuda" else DEVICE,
        "capabilities": ["tts"],
    }


@app.get("/health")
def health(request: Request) -> dict[str, bool]:
    require_auth(request)
    return {"ready": True}


@app.post("/synthesize")
async def synthesize(
    request: Request,
    text: Annotated[str, Form(min_length=1, max_length=1000)],
    voice_caption: Annotated[str | None, Form(max_length=300)] = None,
    style_caption: Annotated[str | None, Form(max_length=300)] = None,
    original_text: Annotated[str | None, Form(max_length=1000)] = None,
    caption: Annotated[str | None, Form(max_length=300)] = None,
    seconds: Annotated[float | None, Form(ge=0.5, le=60)] = None,
    duration_scale: Annotated[float, Form(ge=0.5, le=2)] = 1.0,
    num_steps: Annotated[int | None, Form(ge=4, le=100)] = None,
    seed: Annotated[int | None, Form(ge=0, le=2**63 - 1)] = None,
    cfg_scale_text: Annotated[float, Form(ge=0, le=10)] = 3.0,
    cfg_scale_voice: Annotated[float, Form(ge=0, le=10)] = 3.0,
    cfg_scale_style: Annotated[float | None, Form(ge=0, le=10)] = None,
    cfg_scale_tag: Annotated[float, Form(ge=0, le=10)] = 5.0,
    cfg_scale_caption: Annotated[float | None, Form(ge=0, le=10)] = None,
    cfg_scale_speaker: Annotated[float, Form(ge=0, le=10)] = 5.0,
    references: Annotated[list[UploadFile] | None, File()] = None,
    continuation: Annotated[UploadFile | None, File()] = None,
) -> Response:
    require_auth(request)
    if not text.strip():
        raise HTTPException(422, "読み上げる文章を入力してください。")
    uploads = references or []
    voice = (voice_caption or "").strip()
    transcript = (original_text or "").strip()
    if len(uploads) > MAX_REFERENCES:
        raise HTTPException(422, "参照音声は 4 ファイルまで選べます。")
    if uploads and voice:
        raise HTTPException(
            422, "声質の説明と参照音声はどちらか一方を指定してください。"
        )
    if (continuation is not None) != bool(transcript):
        raise HTTPException(422, "続きの元音声と文字起こしを両方指定してください。")
    audio = []
    remaining = MAX_REFERENCE_BYTES
    for upload in [*uploads, continuation] if continuation is not None else uploads:
        data = await upload.read(remaining + 1)
        remaining -= len(data)
        if remaining < 0:
            raise HTTPException(413, "添付音声の合計を 32 MB 以下にしてください。")
        audio.append(data)
    prefix_audio = audio.pop() if continuation is not None else None
    if cfg_scale_style is None:
        cfg_scale_style = 5.0 if cfg_scale_caption is None else cfg_scale_caption
    options = SynthesisOptions(
        text=text.strip(),
        voice_caption=voice or None,
        style_caption=(style_caption or caption or "").strip() or None,
        original_text=transcript or None,
        seconds=seconds,
        duration_scale=duration_scale,
        num_steps=num_steps,
        seed=seed,
        cfg_scale_text=cfg_scale_text,
        cfg_scale_voice=cfg_scale_voice,
        cfg_scale_style=cfg_scale_style,
        cfg_scale_tag=cfg_scale_tag,
        cfg_scale_speaker=cfg_scale_speaker,
    )
    session = request.app.state.session
    if session.locked():
        raise HTTPException(409, "別の音声を合成しています。")
    async with session:
        try:
            result = await run_in_threadpool(
                run_synthesis,
                request.app.state.engine,
                decode_audio,
                options,
                audio,
                prefix_audio,
            )
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
    return Response(
        result.wav,
        media_type="audio/wav",
        headers={
            "X-Irodori-Seed": str(result.seed),
            "Cache-Control": "no-store",
        },
    )
