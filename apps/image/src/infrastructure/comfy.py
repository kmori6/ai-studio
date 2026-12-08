import asyncio
import os
from asyncio.subprocess import Process
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Any
from uuid import uuid4

import httpx

from domain.image import PNG_SIGNATURE

ORIGIN = "http://127.0.0.1:8188"


class GenerationError(Exception):
    pass


class Comfy:
    def __init__(self, client: httpx.AsyncClient, process: Process, base: Path) -> None:
        self.client = client
        self.process = process
        self.base = base
        self.lock = asyncio.Lock()

    async def wait_until_ready(self) -> None:
        async with asyncio.timeout(100):
            while self.process.returncode is None:
                try:
                    reply = await self.client.get("/system_stats", timeout=2)
                    if reply.is_success:
                        if not any(
                            device.get("type") == "cuda"
                            for device in reply.json()["devices"]
                        ):
                            raise RuntimeError("ComfyUI did not find a CUDA GPU.")
                        return
                except httpx.TransportError:
                    pass
                await asyncio.sleep(0.5)
        raise RuntimeError("ComfyUI stopped before it was ready.")

    async def generate(self, workflow: dict[str, Any]) -> bytes:
        prompt_id = str(uuid4())
        try:
            async with asyncio.timeout(105):
                response = await self.client.post(
                    "/prompt", json={"prompt": workflow, "prompt_id": prompt_id}
                )
                response.raise_for_status()
                prompt_id = response.json()["prompt_id"]
                while True:
                    reply = await self.client.get(f"/history/{prompt_id}")
                    reply.raise_for_status()
                    if job := reply.json().get(prompt_id):
                        break
                    if self.process.returncode is not None:
                        raise GenerationError("画像生成サーバーが停止しました。")
                    await asyncio.sleep(0.4)
                if job["status"]["status_str"] != "success":
                    raise GenerationError("Ming-Image の画像生成に失敗しました。")
                output = job["outputs"]["image"]["images"][0]
                filename = output["filename"]
                if (
                    output["type"] != "temp"
                    or output["subfolder"]
                    or Path(filename).name != filename
                ):
                    raise GenerationError("生成した画像を取得できませんでした。")
                path = self.base / "temp" / filename
                try:
                    image = await asyncio.to_thread(path.read_bytes)
                finally:
                    path.unlink(missing_ok=True)
                if not image.startswith(PNG_SIGNATURE):
                    raise GenerationError("PNG 画像を取得できませんでした。")
                return image
        except TimeoutError as error:
            with suppress(httpx.HTTPError):
                await self.client.post("/interrupt", timeout=3)
            raise GenerationError("画像生成がタイムアウトしました。") from error
        except (httpx.HTTPError, KeyError, IndexError, OSError, ValueError) as error:
            raise GenerationError(
                "画像生成サーバーから結果を取得できませんでした。"
            ) from error
        finally:
            with suppress(httpx.HTTPError):
                await self.client.post(
                    "/history", json={"delete": [prompt_id]}, timeout=2
                )


@asynccontextmanager
async def open_comfy(model_directory: Path) -> AsyncIterator[Comfy]:
    base = Path("/tmp/comfy")
    base.mkdir(exist_ok=True)
    models = base / "models"
    if not models.exists():
        models.symlink_to(model_directory, target_is_directory=True)
    process = await asyncio.create_subprocess_exec(
        "/app/.venv/bin/python",
        "/opt/comfy/main.py",
        "--listen",
        "127.0.0.1",
        "--port",
        "8188",
        "--base-directory",
        str(base),
        "--front-end-root",
        "/opt/comfy-api",
        "--offline",
        "--disable-all-custom-nodes",
        "--disable-metadata",
        "--reserve-vram",
        "1",
        env={**os.environ, "HF_HUB_OFFLINE": "1"},
    )
    try:
        async with httpx.AsyncClient(
            base_url=ORIGIN, trust_env=False, timeout=10
        ) as client:
            server = Comfy(client, process, base)
            await server.wait_until_ready()
            yield server
    finally:
        if process.returncode is None:
            process.terminate()
            try:
                await asyncio.wait_for(process.wait(), timeout=5)
            except TimeoutError:
                process.kill()
                await process.wait()
