import audioop
import base64
import json
import os
import re
import secrets
import wave
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from io import BytesIO
from typing import Annotated, Any, Literal

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field, StringConstraints, model_validator

from infrastructure.gemini_tts import (
    MAX_AUDIO,
    ORIGIN,
    PCM,
    WAV,
    GeminiError,
    GeminiTts,
    wav,
)

Model = Literal["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"]
DEFAULT_MODEL: Model = "gemini-3.8-flash-lite-tts"
VoiceId = Annotated[
    str, StringConstraints(pattern=r"^[A-Za-z0-9_-]+$", max_length=16000)
]
Mime = Literal["audio/wav", "audio/l16", "audio/mulaw", "audio/alaw"]
Rate = Literal[8000, 16000, 24000]
NO_STORE = {"Cache-Control": "no-store"}
FILTERS = {
    "language_code",
    "region_code",
    "accent",
    "gender",
    "pitch",
    "persona",
    "context",
    "type",
    "search",
    "page_size",
    "page_token",
}
STATEFUL_VOICE = re.compile(r"voice_[A-Za-z0-9_-]{1,512}")


class Speaker(BaseModel):
    name: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)
    ]
    voice: VoiceId


class Turn(BaseModel):
    speaker: int = Field(ge=0)
    text: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=16000)
    ]
    style: str = Field(default="", max_length=1000)


class Speech(BaseModel):
    model: Model = DEFAULT_MODEL
    speakers: list[Speaker] = Field(min_length=1, max_length=8)
    turns: list[Turn] = Field(min_length=1, max_length=32)
    mime: Mime = WAV
    rate: Rate = 24000
    stream: bool = False

    @model_validator(mode="after")
    def validate_script(self) -> "Speech":
        if len({speaker.name for speaker in self.speakers}) != len(self.speakers):
            raise ValueError("話者名を重複させないでください。")
        if any(turn.speaker >= len(self.speakers) for turn in self.turns):
            raise ValueError("台本の話者を確認してください。")
        if sum(len(turn.text) for turn in self.turns) > 24000:
            raise ValueError("台本は合計24,000文字までです。")
        if self.mime in ("audio/mulaw", "audio/alaw") and self.rate != 8000:
            raise ValueError("μ-law と A-law は 8 kHz を指定してください。")
        return self

    def requests(self) -> list[dict[str, Any]]:
        # Gemini accepts two prebuilt speakers in a single speech_config.
        used = sorted({turn.speaker for turn in self.turns})
        native_dialogue = len(used) == 2 and not any(
            self.speakers[index].voice.startswith(("voice_", "voicekey_"))
            for index in used
        )
        if native_dialogue:
            voices = {
                index: f"Speaker{number + 1}" for number, index in enumerate(used)
            }
            return [
                self.payload(
                    self.turns,
                    {
                        "speakers": [
                            {"speaker": tag, "voice": self.speakers[index].voice}
                            for index, tag in voices.items()
                        ],
                    },
                    voices,
                )
            ]
        if len(used) == 1:
            return [self.payload(self.turns, [{"voice": self.speakers[used[0]].voice}])]
        return [
            self.payload([turn], [{"voice": self.speakers[turn.speaker].voice}])
            for turn in self.turns
        ]

    def payload(
        self,
        turns: list[Turn],
        config: list[dict[str, str]] | dict[str, list[dict[str, str]]],
        voices: dict[int, str] | None = None,
    ) -> dict[str, Any]:
        content = []
        for turn in turns:
            metadata = {"type": "speech_metadata"}
            if voices is not None:
                metadata["speaker"] = voices[turn.speaker]
            if turn.style.strip():
                metadata["style"] = turn.style.strip()
            content.append(
                {"type": "text", "text": turn.text, "annotations": [metadata]}
            )
        return {
            "model": self.model,
            "input": [{"type": "user_input", "content": content}],
            "generation_config": {"speech_config": config},
            "stream": self.stream,
            "store": False,
        }


class VoiceCreation(BaseModel):
    mode: Literal["design", "remix", "replicate"]
    model: Model = DEFAULT_MODEL
    display_name: str = Field(default="", max_length=120)
    language_code: str = Field(default="", pattern=r"^[a-zA-Z0-9-]{0,35}$")
    gender: Literal["", "female", "male", "neutral"] = ""
    prompt: str = Field(default="", max_length=2000)
    base_voice: VoiceId | None = None
    source_audio: str = Field(default="", max_length=5 * 1024 * 1024)
    consent_audio: str = Field(default="", max_length=5 * 1024 * 1024)
    store: bool = True

    def payload(self) -> dict[str, Any]:
        voice: dict[str, Any] = {
            "type": "replicated" if self.mode == "replicate" else "prompted",
        }
        if self.display_name.strip():
            voice["display_name"] = self.display_name.strip()
        if self.mode == "replicate":
            voice["model"] = self.model
            validate_wav(self.source_audio, reference=True)
            validate_wav(self.consent_audio, reference=False)
            voice["replicated"] = {
                "source_audio": {"mime_type": WAV, "data": self.source_audio},
                "consent_audio": {"mime_type": WAV, "data": self.consent_audio},
            }
            return {"store": self.store, "voice": voice}
        if not self.prompt.strip() or (self.mode == "remix" and not self.base_voice):
            raise HTTPException(
                422, "声の説明と、リミックスの場合は元の声を入力してください。"
            )
        voice["prompted"] = {"input": self.prompt.strip()}
        if self.mode == "remix":
            voice["model"] = "gemini-3.8-flash-tts"
            voice["prompted"]["base_voice"] = self.base_voice
        if self.language_code:
            voice["language_code"] = self.language_code
        if self.gender:
            voice["gender"] = self.gender
        return {"store": True, "voice": voice}


def validate_wav(data: str, *, reference: bool) -> None:
    label = "参照音声" if reference else "同意音声"
    try:
        with wave.open(BytesIO(base64.b64decode(data, validate=True)), "rb") as audio:
            duration = audio.getnframes() / audio.getframerate()
            if not audio.getnframes():
                raise ValueError("empty audio")
    except (ValueError, EOFError, wave.Error) as error:
        raise HTTPException(
            422, f"{label}の WAV ファイルを確認してください。"
        ) from error
    if reference and not 10 <= duration <= 30:
        raise HTTPException(422, "参照音声は10〜30秒にしてください。")


def authorize(authorization: Annotated[str, Header()] = "") -> None:
    token = os.getenv("STUDIO_TTS_TOKEN", "")
    if (
        not token
        or not authorization.isascii()
        or not secrets.compare_digest(authorization, f"Bearer {token}")
    ):
        raise HTTPException(401, "認証できませんでした。")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    async with httpx.AsyncClient(
        base_url=ORIGIN, timeout=httpx.Timeout(180, connect=15), trust_env=False
    ) as client:
        app.state.client = client
        yield


app = FastAPI(
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
    dependencies=[Depends(authorize)],
)


@app.exception_handler(GeminiError)
async def provider_error(_: Request, error: GeminiError) -> JSONResponse:
    return JSONResponse(
        {"detail": str(error)}, status_code=error.status, headers=NO_STORE
    )


@app.exception_handler(RequestValidationError)
async def invalid_request(_: Request, error: RequestValidationError) -> JSONResponse:
    validation = error.errors()[0]
    message = validation.get("ctx", {}).get("error")
    return JSONResponse(
        {
            "detail": str(message)
            if message
            else "入力内容と音声設定を確認してください。"
        },
        status_code=422,
        headers=NO_STORE,
    )


@app.exception_handler(httpx.HTTPError)
async def network_error(_: Request, error: httpx.HTTPError) -> JSONResponse:
    timeout = isinstance(error, httpx.TimeoutException)
    message = (
        "Gemini からの応答がタイムアウトしました。"
        if timeout
        else "Gemini に接続できませんでした。"
    )
    return JSONResponse(
        {"detail": message}, status_code=504 if timeout else 502, headers=NO_STORE
    )


def provider(request: Request) -> GeminiTts:
    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key:
        raise HTTPException(503, "apps/tts/.env に GEMINI_API_KEY を設定してください。")
    return GeminiTts(request.app.state.client, key)


@app.get("/health")
def health() -> dict[str, bool]:
    return {"ready": True}


def sse(data: dict[str, Any]) -> bytes:
    return f"data: {json.dumps(data, ensure_ascii=False)}\n\n".encode()


async def stream_speech(
    client: GeminiTts,
    payloads: list[dict[str, Any]],
    mime: str,
    source_rate: int,
    rate: int,
) -> AsyncIterator[bytes]:
    total = 0
    resampler = None
    try:
        for payload in payloads:
            chunks = client.stream(payload, mime, source_rate)
            try:
                async for chunk in chunks:
                    if rate != source_rate:
                        chunk, resampler = audioop.ratecv(
                            chunk, 2, 1, source_rate, rate, resampler, 1, 1
                        )
                    if not chunk:
                        continue
                    total += len(chunk)
                    if total > MAX_AUDIO:
                        raise GeminiError(
                            413, "合成した音声がサイズ上限を超えています。"
                        )
                    yield sse({"audio": base64.b64encode(chunk).decode()})
            finally:
                await chunks.aclose()
        if not total:
            raise GeminiError(422, "Gemini が音声を生成しませんでした。")
        yield sse({"done": True})
    except GeminiError as error:
        yield sse({"error": str(error)})
    except (httpx.HTTPError, ValueError, AttributeError, TypeError):
        yield sse({"error": "Gemini の音声ストリームを取得できませんでした。"})


@app.post("/synthesize")
async def synthesize(
    speech: Speech, client: Annotated[GeminiTts, Depends(provider)]
) -> Response:
    payloads = speech.requests()
    # Gemini currently accepts 24 kHz for WAV/PCM and 8 kHz for G.711.
    source_rate = 8000 if speech.mime in ("audio/mulaw", "audio/alaw") else 24000
    mime = (
        PCM
        if speech.mime == WAV
        and (speech.stream or len(payloads) > 1 or speech.rate != source_rate)
        else speech.mime
    )
    for payload in payloads:
        payload["response_format"] = {
            "type": "audio",
            "mime_type": mime,
            "sample_rate": source_rate,
        }
    if speech.stream:
        return StreamingResponse(
            stream_speech(client, payloads, mime, source_rate, speech.rate),
            media_type="text/event-stream",
            headers=NO_STORE,
        )
    try:
        audio = bytearray()
        for payload in payloads:
            audio.extend(await client.synthesize(payload, mime, source_rate))
            if len(audio) > MAX_AUDIO:
                raise HTTPException(413, "合成した音声がサイズ上限を超えています。")
    except (ValueError, AttributeError, TypeError) as error:
        raise HTTPException(502, "Gemini の音声応答を読み取れませんでした。") from error
    result = bytes(audio)
    if speech.rate != source_rate:
        result, _ = audioop.ratecv(result, 2, 1, source_rate, speech.rate, None, 1, 1)
    if mime != speech.mime:
        result = wav(result, speech.rate)
    return Response(result, media_type=speech.mime, headers=NO_STORE)


@app.get("/voices")
async def voices(
    request: Request, client: Annotated[GeminiTts, Depends(provider)]
) -> JSONResponse:
    filters = [
        (key, value)
        for key, value in request.query_params.multi_items()
        if key in FILTERS
    ]
    return JSONResponse(
        await client.request("GET", "voices", params=filters), headers=NO_STORE
    )


@app.post("/voices")
async def create_voice(
    creation: VoiceCreation, client: Annotated[GeminiTts, Depends(provider)]
) -> JSONResponse:
    result = await client.request("POST", "voices", json=creation.payload())
    # Input recordings must never be returned to the browser a second time.
    result.pop("replicated", None)
    return JSONResponse(result, headers=NO_STORE)


@app.api_route("/voices/{voice_id}", methods=["GET", "DELETE"])
async def voice(
    voice_id: str, request: Request, client: Annotated[GeminiTts, Depends(provider)]
) -> JSONResponse:
    if not STATEFUL_VOICE.fullmatch(voice_id):
        raise HTTPException(400, "保存済みの voice_ ID を指定してください。")
    result = await client.request(request.method, f"voices/{voice_id}")
    result.pop("replicated", None)
    return JSONResponse(result, headers=NO_STORE)
