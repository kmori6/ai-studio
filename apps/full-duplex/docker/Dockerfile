FROM python:3.12-slim AS base
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never \
    HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1

FROM base AS cloud
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --extra cloud
COPY src ./src
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.cloud:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]

FROM base AS local
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -r /var/lib/apt/lists/*
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --extra local
COPY src ./src
ENV HF_HOME=/tmp/huggingface HF_HUB_OFFLINE=1 NVIDIA_DRIVER_CAPABILITIES=compute,utility
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.local:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log", "--ws-max-size", "12582912", "--ws-max-queue", "2"]
