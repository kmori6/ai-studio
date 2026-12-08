import base64
import json
import os
import secrets
from typing import Annotated, Literal

import httpx
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field, ValidationError

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
TOKEN = os.environ.get("STUDIO_DECISION_TOKEN", "")
KEY = os.environ.get("OPENAI_API_KEY", "").strip()


class Choice(BaseModel):
    value: str
    description: str


class Level(BaseModel):
    label: str
    description: str


class Question(BaseModel):
    type: Literal["predicate", "choice", "score"]
    instructions: str = Field(min_length=1, max_length=16_000)
    choices: list[Choice] | None = Field(default=None, min_length=2, max_length=255)
    levels: list[Level] | None = Field(default=None, min_length=2, max_length=10)


@app.get("/health")
def health(authorization: Annotated[str, Header()] = "") -> dict[str, bool]:
    if not TOKEN or not secrets.compare_digest(
        authorization.encode(), f"Bearer {TOKEN}".encode()
    ):
        raise HTTPException(401)
    return {"ready": True}


@app.post("/decide")
async def decide(
    question: Annotated[str, Form()],
    state: Annotated[str, Form()] = "",
    input_type: Annotated[Literal["text", "json", "image"], Form()] = "text",
    file: Annotated[UploadFile | None, File()] = None,
    authorization: Annotated[str, Header()] = "",
) -> dict:
    health(authorization)
    if not KEY:
        raise HTTPException(
            503, "apps/decision/.env に OPENAI_API_KEY を設定してください。"
        )
    try:
        spec = Question.model_validate_json(question)
    except ValidationError:
        raise HTTPException(422, "質問と選択肢を確認してください。") from None
    if (spec.type == "choice" and not spec.choices) or (
        spec.type == "score" and not spec.levels
    ):
        raise HTTPException(422, "回答形式に必要な候補を入力してください。")
    content: list[dict] = []
    if input_type == "json":
        try:
            data = json.loads(state)
            if not isinstance(data, dict) and not (
                isinstance(data, list) and all(isinstance(item, dict) for item in data)
            ):
                raise ValueError("Expected object or array of objects")
            if (
                len(
                    json.dumps(
                        data, separators=(",", ":"), ensure_ascii=False, allow_nan=False
                    ).encode()
                )
                > 256 * 1024
            ):
                raise ValueError("JSON is too large")
            content.append({"type": "input_json", "data": data})
        except (ValueError, RecursionError):
            raise HTTPException(422, "正しい JSON を入力してください。") from None
    elif state.strip():
        content.append({"type": "input_text", "text": state})
    if input_type == "image":
        if not file or not file.size or file.size > 20_000_000:
            raise HTTPException(422, "20 MB 以下の画像を選んでください。")
        mime = file.content_type
        if mime not in ("image/png", "image/jpeg", "image/webp", "image/gif"):
            raise HTTPException(422, "PNG、JPEG、WebP、GIF の画像を選んでください。")
        image = base64.b64encode(await file.read()).decode("ascii")
        content.append(
            {"type": "input_image", "image_url": f"data:{mime};base64,{image}"}
        )
    if not content:
        raise HTTPException(422, "判定する入力を指定してください。")
    payload = {
        "model": "gpt-6-luna",
        "input": [{"role": "user", "content": content}],
        "questions": [{"name": "decision", **spec.model_dump(exclude_none=True)}],
    }
    try:
        async with httpx.AsyncClient(timeout=100) as client:
            result = await client.post(
                "https://api.openai.com/v1/decisions",
                headers={"Authorization": f"Bearer {KEY}"},
                json=payload,
            )
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "OpenAI に接続できませんでした。") from None
    if result.status_code == 429:
        raise HTTPException(429, "OpenAI の利用上限に達しました。")
    if result.status_code in (401, 403):
        raise HTTPException(
            502, "OpenAI API キーとモデルの利用権限を確認してください。"
        )
    if result.status_code in (400, 413, 422):
        raise HTTPException(422, "OpenAI が入力または質問を受け付けませんでした。")
    if not result.is_success:
        raise HTTPException(502, "OpenAI の判定に失敗しました。")
    return result.json()
