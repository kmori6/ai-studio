import base64
from dataclasses import dataclass
from typing import Literal

import httpx

from domain.image import PNG_SIGNATURE, Size


@dataclass
class OpenAiError(Exception):
    status: int
    message: str


async def generate(
    client: httpx.AsyncClient,
    key: str,
    prompt: str,
    size: Size,
    model: str,
    quality: Literal["low", "medium", "high"],
) -> bytes:
    if not key:
        raise OpenAiError(503, "apps/image/.env に OPENAI_API_KEY を設定してください。")
    try:
        response = await client.post(
            "https://api.openai.com/v1/images/generations",
            headers={"Authorization": f"Bearer {key}"},
            json={
                "model": model,
                "prompt": prompt,
                "size": size,
                "quality": quality,
                "output_format": "png",
                "n": 1,
            },
        )
        if response.status_code in {401, 403}:
            raise OpenAiError(
                502, "OpenAI の API キーとモデルの利用権限を確認してください。"
            )
        if response.status_code == 429:
            raise OpenAiError(429, "OpenAI の利用上限や請求設定を確認してください。")
        if response.status_code in {400, 404, 422}:
            raise OpenAiError(
                422,
                "OpenAI が入力を受理できませんでした。モデル ID や入力を確認してください。",
            )
        response.raise_for_status()
        image = base64.b64decode(response.json()["data"][0]["b64_json"], validate=True)
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as error:
        raise OpenAiError(502, "OpenAI から画像を取得できませんでした。") from error
    if not image.startswith(PNG_SIGNATURE):
        raise OpenAiError(502, "OpenAI から PNG 画像を取得できませんでした。")
    return image
