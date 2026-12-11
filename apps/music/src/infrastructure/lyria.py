import asyncio
import base64
from typing import Any

import httpx

ORIGIN = "https://generativelanguage.googleapis.com"
TIMEOUT_SECONDS = 300
MAX_ENCODED_BYTES = 32 * 1024 * 1024


class LyriaError(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status


def generated_audio(interaction: dict[str, Any]) -> bytes:
    for step in reversed(interaction.get("steps", [])):
        if step.get("type") != "model_output":
            continue
        for content in reversed(step.get("content", [])):
            if content.get("type") != "audio":
                continue
            data = content.get("data")
            if not isinstance(data, str) or not data:
                continue
            if len(data) > MAX_ENCODED_BYTES:
                raise LyriaError(
                    502, "生成した音楽が大きすぎます。短い曲を指定してください。"
                )
            audio = base64.b64decode(data, validate=True)
            if audio.startswith(b"ID3") or (
                len(audio) >= 4 and audio[0] == 0xFF and (audio[1] & 0xE0) == 0xE0
            ):
                return audio
            raise LyriaError(502, "Lyria から MP3 を取得できませんでした。")
    raise LyriaError(
        422, "Lyria から音楽が返りませんでした。曲の説明を変えてください。"
    )


async def generate(client: httpx.AsyncClient, key: str, prompt: str) -> bytes:
    try:
        async with asyncio.timeout(TIMEOUT_SECONDS):
            response = await client.post(
                "/v1beta/interactions",
                headers={"x-goog-api-key": key},
                json={"model": "lyria-3.5", "input": prompt, "store": False},
            )
            status = response.status_code
            if status == 402:
                raise LyriaError(
                    402, "Gemini API の前払いクレジットを確認してください。"
                )
            if status in (401, 403, 404):
                raise LyriaError(
                    503, "Gemini API キーとプロジェクトの課金・権限を確認してください。"
                )
            if status == 429:
                raise LyriaError(429, "Gemini API の利用上限に達しました。")
            if status in (400, 422):
                raise LyriaError(422, "Lyria が入力を受け付けませんでした。")
            response.raise_for_status()
            return generated_audio(response.json())
    except (TimeoutError, httpx.TimeoutException) as error:
        raise LyriaError(504, "音楽生成がタイムアウトしました。") from error
    except (httpx.HTTPError, ValueError, TypeError, AttributeError) as error:
        raise LyriaError(502, "Lyria の音楽応答を取得できませんでした。") from error
