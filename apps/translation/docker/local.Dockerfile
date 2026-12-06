FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
WORKDIR /app
COPY local/pyproject.toml local/uv.lock ./
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never \
    HOME=/tmp HF_HUB_OFFLINE=1 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    NVIDIA_DRIVER_CAPABILITIES=compute,utility
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --cache-dir /root/.cache/uv
COPY src ./src
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.local:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
