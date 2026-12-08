import asyncio
import subprocess
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

import httpx

ORIGIN = "http://127.0.0.1:8081"


@asynccontextmanager
async def speech_server(model: Path) -> AsyncIterator[httpx.Client]:
    if not model.is_file():
        raise RuntimeError("Speech enhancement model file is missing.")
    process = await asyncio.create_subprocess_exec(
        "/opt/speech/speech",
        "serve",
        str(model),
        "--host",
        "127.0.0.1",
        "--port",
        "8081",
        "--device",
        "gpu",
        stdin=subprocess.DEVNULL,
    )
    try:
        with httpx.Client(base_url=ORIGIN, timeout=80, trust_env=False) as client:
            for _ in range(120):
                if process.returncode is not None:
                    raise RuntimeError(
                        "speech.cpp exited before the GPU model was ready."
                    )
                try:
                    response = await asyncio.to_thread(
                        client.get, "/health", timeout=0.25
                    )
                    if response.is_success:
                        break
                except httpx.RequestError:
                    pass
                await asyncio.sleep(0.25)
            else:
                raise RuntimeError("speech.cpp did not become ready.")
            yield client
    finally:
        if process.returncode is None:
            process.terminate()
            try:
                await asyncio.wait_for(process.wait(), timeout=3)
            except TimeoutError:
                process.kill()
                await process.wait()


def enhance(client: httpx.Client, audio: bytes, bandwidth: str) -> bytes:
    settings = {"bwe": bandwidth} if bandwidth != "original" else {}
    response = client.post(
        "/v1/audio/enhancements",
        files={"file": ("audio.wav", audio, "audio/wav")},
        data=settings,
    )
    response.raise_for_status()
    return response.content
