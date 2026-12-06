import os
import secrets
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, Form, Header, HTTPException, Request
from infrastructure.text_model import TextTranslator

TOKEN = os.environ.get("STUDIO_TRANSLATION_TOKEN", "")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.translator = TextTranslator(
        Path(os.environ["STUDIO_TRANSLATION_MODEL_PATH"])
    )
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/ready")
def ready() -> dict[str, object]:
    return {"ready": True, "device": "gpu:0", "capabilities": ["text-translation"]}


@app.get("/health")
def health(authorization: Annotated[str, Header()] = "") -> dict[str, bool]:
    if not TOKEN or not secrets.compare_digest(
        authorization.encode(), f"Bearer {TOKEN}".encode()
    ):
        raise HTTPException(401)
    return {"ready": True}


@app.post("/translate")
def translate(
    request: Request,
    text: Annotated[str, Form(min_length=1, max_length=4000)],
    target: Annotated[str, Form(min_length=1, max_length=64)],
    authorization: Annotated[str, Header()] = "",
) -> dict[str, str]:
    health(authorization)
    if not text.strip():
        raise HTTPException(422, "翻訳するテキストを入力してください。")
    if not target.strip() or not all(c.isalpha() or c in " ()-'" for c in target):
        raise HTTPException(422, "翻訳先の言語を選んでください。")
    translator: TextTranslator = request.app.state.translator
    translation = translator.translate(text, target)
    if not translation:
        raise HTTPException(502, "訳文を取得できませんでした。")
    return {"translation": translation}
