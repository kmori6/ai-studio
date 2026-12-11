FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never \
    HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY cloud/pyproject.toml cloud/uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev
COPY src/infrastructure/gemini_tts.py ./src/infrastructure/gemini_tts.py
COPY src/presentation/cloud.py ./src/presentation/cloud.py
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.cloud:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
