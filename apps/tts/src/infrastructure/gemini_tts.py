import base64
import json
import wave
from collections.abc import AsyncGenerator
from io import BytesIO
from typing import Any, Final

import httpx

ORIGIN = "https://generativelanguage.googleapis.com/v1beta/"
MAX_AUDIO = 32 * 1024 * 1024
WAV: Final = "audio/wav"
PCM: Final = "audio/l16"


class GeminiError(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status


def check_status(response: httpx.Response) -> None:
    if response.is_success:
        return
    status = response.status_code
    message = {
        400: "Gemini が設定を受け付けませんでした。話者、音声設定、同意音声を確認してください。",
        401: "Gemini API キーを確認してください。",
        402: "Gemini API の課金設定を確認してください。",
        403: "Gemini API キーとプロジェクトの権限・課金設定を確認してください。",
        404: "Gemini のモデルまたは音声が見つかりません。音声 ID と有効期限を確認してください。",
        409: "Gemini 側で音声の設定が競合しました。",
        429: "Gemini API の利用上限に達しました。",
    }.get(status)
    if message:
        raise GeminiError(503 if status in (401, 403) else status, message)
    raise GeminiError(502, "Gemini から応答を取得できませんでした。")


def audio_data(block: dict[str, Any], mime: str, rate: int) -> bytes:
    encoded = block.get("data")
    if not isinstance(encoded, str) or len(encoded) > MAX_AUDIO * 4 // 3 + 4:
        raise GeminiError(
            502, "Gemini の音声データが無効か、サイズ上限を超えています。"
        )
    if (
        block.get("mime_type", mime).split(";")[0].lower() != mime
        or block.get("channels", 1) != 1
        or block.get("sample_rate", rate) != rate
    ):
        raise GeminiError(502, "Gemini から指定した形式の音声が返りませんでした。")
    data = base64.b64decode(encoded, validate=True)
    if not data or (mime == PCM and len(data) % 2):
        raise GeminiError(502, "Gemini の音声データが無効です。")
    if mime == WAV and (not data.startswith(b"RIFF") or data[8:12] != b"WAVE"):
        raise GeminiError(502, "Gemini から WAV 音声が返りませんでした。")
    return data


def wav(pcm: bytes, rate: int) -> bytes:
    output = BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        audio.writeframes(pcm)
    return output.getvalue()


class GeminiTts:
    def __init__(self, client: httpx.AsyncClient, key: str) -> None:
        self.client = client
        self.headers = {"x-goog-api-key": key}

    async def request(self, method: str, path: str, **options: Any) -> dict[str, Any]:
        response = await self.client.request(
            method, path, headers=self.headers, **options
        )
        check_status(response)
        if not response.content:
            return {}
        result: dict[str, Any] = response.json()
        return result

    async def synthesize(self, payload: dict[str, Any], mime: str, rate: int) -> bytes:
        result = await self.request("POST", "interactions", json=payload)
        for step in reversed(result.get("steps", [])):
            if step.get("type") != "model_output":
                continue
            for block in reversed(step.get("content", [])):
                if block.get("type") == "audio":
                    return audio_data(block, mime, rate)
        raise GeminiError(
            422, "Gemini が音声を生成しませんでした。台本や話し方を確認してください。"
        )

    async def stream(
        self, payload: dict[str, Any], mime: str, rate: int
    ) -> AsyncGenerator[bytes]:
        async with self.client.stream(
            "POST", "interactions", headers=self.headers, json=payload
        ) as response:
            check_status(response)
            completed = False
            async for line in response.aiter_lines():
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if data == "[DONE]":
                    break
                event = json.loads(data)
                kind = event.get("event_type")
                if kind == "error" or event.get("error"):
                    raise GeminiError(
                        502, "Gemini の音声ストリームでエラーが発生しました。"
                    )
                if kind == "interaction.completed":
                    completed = (
                        event.get("interaction", {}).get("status") == "completed"
                    )
                delta = event.get("delta", {})
                if (
                    kind == "step.delta"
                    and delta.get("type") == "audio"
                    and delta.get("data")
                ):
                    yield audio_data(delta, mime, rate)
            if not completed:
                raise GeminiError(502, "Gemini の音声ストリームが途中で終了しました。")
