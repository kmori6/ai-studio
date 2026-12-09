FROM python:3.12-slim AS base
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY pyproject.toml uv.lock ./

FROM base AS cloud
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev
COPY src ./src
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.cloud:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]

FROM base AS local
ENV HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1
RUN --mount=type=cache,target=/root/.cache/uv \
    UV_CONCURRENT_DOWNLOADS=4 UV_HTTP_TIMEOUT=120 uv sync --locked --no-dev --extra local
COPY src ./src
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.local:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
