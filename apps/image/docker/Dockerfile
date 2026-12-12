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
RUN mkdir -p /opt/ming
# https://comfy.org/hub/workflows/ming-image-0-2-design-text-to-image/
ADD --chmod=0644 --checksum=sha256:b3da68b26ce35cdbe1608a1e9e999a8210a6a12f0c78c1be324304cc53a71519 https://comfy.org/catalog-media/d38c174a-a0ad-4131-b23e-7e76ca61e597/a5c4b361-a68e-4a7e-90a6-5ccd6fc0a119 /opt/ming/workflow.json
ADD --chmod=0644 --checksum=sha256:5dccd61c80c847cd6b22fa98124010163ab8646e573557a16a5cae31122f2056 https://raw.githubusercontent.com/Comfy-Org/workflow_templates/bd764feff8ad86939f79d50631c2c77e6dab61b0/LICENSE /opt/ming/LICENSE
COPY src ./src
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.local:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
