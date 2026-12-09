import logging
from typing import Annotated, Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from application.decide import Decide, InvalidMedia, MediaUpload, Question

logger = logging.getLogger(__name__)
MAX_FILE_SIZE = 20 * 1024 * 1024


async def read_upload(file: UploadFile) -> MediaUpload:
    data = await file.read(MAX_FILE_SIZE + 1)
    if len(data) > MAX_FILE_SIZE:
        raise HTTPException(413, "20 MB 以下のファイルを選んでください。")
    if not data:
        raise HTTPException(400, "ファイルが空です。別のファイルを選んでください。")

    content_type = file.content_type or ""
    if content_type.startswith("image/"):
        return MediaUpload("image", data)
    if content_type.startswith("audio/") or content_type in (
        "video/webm",
        "application/ogg",
    ):
        return MediaUpload("audio", data)
    raise HTTPException(400, "画像または音声ファイルを選んでください。")


def router_for(decide: Decide) -> APIRouter:
    router = APIRouter()

    @router.post("/decide")
    async def decision(
        state: Annotated[str, Form()] = "",
        question: Annotated[str, Form()] = "",
        file: Annotated[UploadFile | None, File()] = None,
    ) -> dict[str, Any]:
        try:
            spec = Question.model_validate_json(question)
        except ValidationError as exc:
            raise HTTPException(
                400, "質問と回答形式を確認してください。候補は2〜20件です。"
            ) from exc
        if not state.strip() and not file:
            raise HTTPException(400, "テキストまたはファイルを入力してください。")

        upload = await read_upload(file) if file else None
        try:
            return await run_in_threadpool(decide, state, spec, upload)
        except InvalidMedia as exc:
            raise HTTPException(400, str(exc)) from exc
        except Exception as exc:
            logger.exception("Decision model failed")
            raise HTTPException(
                500, "モデルの実行に失敗しました。API のログを確認してください。"
            ) from exc

    return router
