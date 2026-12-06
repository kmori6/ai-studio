FROM python:3.12-slim AS dependencies
RUN sed -i "s|http://deb.debian.org|https://deb.debian.org|g" /etc/apt/sources.list.d/debian.sources \
    && apt-get -o Acquire::Retries=3 update \
    && apt-get install -y --no-install-recommends ca-certificates ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
COPY pyproject.toml uv.lock ./
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev

FROM dependencies
COPY src ./src
ENV HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    HF_HUB_OFFLINE=1 NVIDIA_DRIVER_CAPABILITIES=compute,utility
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.routes:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log", "--ws-max-size", "8192", "--ws-max-queue", "8"]
