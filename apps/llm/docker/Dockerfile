FROM ghcr.io/ggml-org/llama.cpp:server-cuda13@sha256:8ecbe719ef08bfbc33b5588b3af8a024c60b00dd2657c19af3625f0cd1afd069 AS local
ENV HOME=/tmp
USER 65532:65532
ENTRYPOINT ["/bin/sh", "-ec", ": \"${LLAMA_API_KEY:?Start the LLM through the AI Studio API}\"; exec /app/llama-server \"$@\"", "llama-server"]

FROM python:3.12-slim AS cloud
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never \
    HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev
COPY src ./src
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.cloud:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
