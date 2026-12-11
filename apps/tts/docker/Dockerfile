FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential ca-certificates ffmpeg git libsndfile1 \
    && rm -r /var/lib/apt/lists/*
RUN apt-get update \
    && apt-get install -y --no-install-recommends cmake pkg-config \
    && rm -r /var/lib/apt/lists/*
WORKDIR /app
COPY pyproject.toml uv.lock ./
ENV HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never HF_HUB_OFFLINE=1 \
    NVIDIA_DRIVER_CAPABILITIES=compute,utility
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --extra local --cache-dir /root/.cache/uv
COPY src ./src
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.routes:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
