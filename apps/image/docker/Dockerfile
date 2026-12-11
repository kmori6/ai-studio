FROM python:3.12-slim AS api
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY pyproject.toml uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev

FROM api AS cloud
COPY src ./src
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.cloud:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]

FROM api AS comfy
ADD --checksum=sha256:b5ac61f9a54462199c8aac7918674e992b1fdd27634c4d1c5bbe6116cdb8e4eb https://codeload.github.com/Comfy-Org/ComfyUI/tar.gz/5732bd4cd573ea2760cd7d1965acf80909e0945d /tmp/comfy.tar.gz
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --extra local \
    && mkdir -p /opt/comfy /opt/comfy-api \
    && tar -xzf /tmp/comfy.tar.gz -C /opt/comfy --strip-components=1 \
    && rm /tmp/comfy.tar.gz

FROM comfy AS local
COPY src ./src
COPY NOTICE ./NOTICE
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.local:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
