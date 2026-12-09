import os
import secrets
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response
from starlette.concurrency import run_in_threadpool

from application.decide import Decide
from infrastructure.model import SmaugDecisionModel
from presentation.routes import router_for


def create_app(model: SmaugDecisionModel, token: str) -> FastAPI:
    if not token:
        raise RuntimeError("Start Decision through the AI Studio API")
    authorization = f"Bearer {token}".encode()

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        await run_in_threadpool(model.load)
        yield

    app = FastAPI(
        title="AI Studio Decision",
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    @app.middleware("http")
    async def authorize(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        if request.method == "GET" and request.url.path == "/ready":
            return await call_next(request)
        supplied = request.headers.get("authorization", "").encode()
        if not secrets.compare_digest(supplied, authorization):
            return JSONResponse({"detail": "認証が必要です。"}, status_code=401)
        return await call_next(request)

    @app.get("/ready")
    def ready() -> dict[str, object]:
        return {"ready": True, "device": model.device, "capabilities": ["decision"]}

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(router_for(Decide(model)))
    return app


app = create_app(
    SmaugDecisionModel(Path(os.environ["DECISION_MODEL_PATH"])),
    os.environ["STUDIO_DECISION_TOKEN"],
)
