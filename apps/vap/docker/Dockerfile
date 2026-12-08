FROM python:3.12-slim AS dependencies
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
RUN apt-get update \
    && apt-get install -y --no-install-recommends gcc libc6-dev portaudio19-dev \
    && rm -r /var/lib/apt/lists/*
WORKDIR /app
COPY pyproject.toml uv.lock ./
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev

FROM python:3.12-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg libportaudio2 \
    && rm -r /var/lib/apt/lists/*
WORKDIR /app
ENV HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HUB_OFFLINE=1
COPY --from=dependencies /app/.venv /app/.venv
ADD --chmod=0644 --checksum=sha256:024cc60e44dbab314b34295cb3247eb476e1dfab76023bef43f7c2f73809017a https://huggingface.co/maai-kyoto/vap_mc_jp_kyoto/resolve/336d0137c836c3f95b996ba7f20a6b9f27b667d5/vap_mc_state_dict_jp_kyoto_10hz_20000msec.pt /app/vap.pt
ADD --chmod=0644 --checksum=sha256:d0f474de968c7243c20f43dee1626681618f2f150d3e638e82b79e22563b17f1 https://dl.fbaipublicfiles.com/librilight/CPC_checkpoints/60k_epoch4-d0f474de.pt /app/cpc.pt
COPY src ./src
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.routes:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log", "--ws-max-size", "16384", "--ws-max-queue", "8"]
