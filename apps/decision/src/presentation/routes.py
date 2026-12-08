import json
import logging
import math
from typing import Annotated, Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from application.decide import Decide, InvalidMedia, MediaUpload

logger = logging.getLogger(__name__)
MAX_FILE_SIZE = 20 * 1024 * 1024
ANSWER_TYPES = ("noul", "choice", "score", "text", "number", "date", "box", "boxes")


def parse_question(question: str) -> dict[str, Any]:
    try:
        spec = json.loads(question)
    except json.JSONDecodeError as exc:
        raise HTTPException(400, "質問と回答形式を確認してください。") from exc
    if (
        not isinstance(spec, dict)
        or spec.get("type") not in ANSWER_TYPES
        or not isinstance(spec.get("instructions"), str)
        or not spec["instructions"].strip()
    ):
        raise HTTPException(400, "質問と回答形式を入力してください。")
    kind = spec["type"]
    criteria = spec.get("criteria")
    if kind == "choice" and (
        not isinstance(criteria, dict)
        or len(criteria) < 2
        or not all(
            isinstance(value, str) or value is None for value in criteria.values()
        )
    ):
        raise HTTPException(400, "選択肢を2つ以上入力してください。")
    if kind == "score" and (
        not isinstance(criteria, list)
        or not 2 <= len(criteria) <= 10
        or not all(isinstance(value, str) and value.strip() for value in criteria)
    ):
        raise HTTPException(400, "評価段階を低い順に2〜10個入力してください。")
    if (
        kind == "noul"
        and criteria is not None
        and (
            not isinstance(criteria, dict)
            or not all(
                isinstance(criteria.get(key), str) and criteria[key].strip()
                for key in ("true", "false")
            )
        )
    ):
        raise HTTPException(400, "Yes と No の条件を両方入力してください。")
    if "multiple" in spec and (
        kind != "choice" or not isinstance(spec["multiple"], bool)
    ):
        raise HTTPException(400, "複数選択の設定は choice で指定してください。")
    if "max" in spec and (
        kind != "boxes" or type(spec["max"]) is not int or not 1 <= spec["max"] <= 16
    ):
        raise HTTPException(400, "最大件数は1〜16の整数にしてください。")
    if "range" in spec or "step" in spec:
        validate_range(kind, spec)
    return spec


def finite_number(value: object) -> bool:
    try:
        return (
            isinstance(value, (int, float))
            and not isinstance(value, bool)
            and math.isfinite(value)
        )
    except OverflowError:
        return False


def validate_range(kind: str, spec: dict[str, Any]) -> None:
    bounds = spec.get("range")
    if (
        kind != "number"
        or not isinstance(bounds, list)
        or len(bounds) != 2
        or not all(finite_number(value) for value in bounds)
        or not bounds[0] < bounds[1]
        or not finite_number(bounds[1] - bounds[0])
    ):
        raise HTTPException(400, "推定の最大値は最小値より大きい数値にしてください。")
    step = spec.get("step")
    if step is not None:
        if not finite_number(step) or step <= 0:
            raise HTTPException(400, "刻み幅は正の数値にしてください。")
        count = (bounds[1] - bounds[0]) / step
        if (
            not math.isfinite(count)
            or count < 1
            or not math.isclose(count, round(count))
        ):
            raise HTTPException(
                400, "刻み幅には、範囲を等分できる値を指定してください。"
            )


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
        spec = parse_question(question)
        if not state.strip() and not file:
            raise HTTPException(400, "テキストまたはファイルを入力してください。")

        upload = await read_upload(file) if file else None
        if spec["type"] in ("box", "boxes") and (not upload or upload.kind != "image"):
            raise HTTPException(400, "位置を検出するには画像を選んでください。")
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
