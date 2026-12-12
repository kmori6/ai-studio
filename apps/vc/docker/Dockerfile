FROM python:3.12-slim AS upstream
ADD --checksum=sha256:1c7dad50d5f23be924cecd73890c8992ef11bb6d538355cdd242a2e1849dea73 https://codeload.github.com/ASLP-lab/MeanVC2/tar.gz/13acf84c1bf135ea5edad9c245b345289b06b33e /tmp/meanvc2.tar.gz
RUN mkdir -p /opt/meanvc2 \
    && tar -xf /tmp/meanvc2.tar.gz -C /opt/meanvc2 --strip-components=1 --wildcards \
        '*/runtime' '*/src/config' '*/README.md'

FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev
COPY --from=upstream /opt/meanvc2 /opt/meanvc2
ADD --checksum=sha256:904dc4d8749877f1dba1cda48200d2462dccbeb7c134d5e4ef6fa75e0198c8fe https://raw.githubusercontent.com/microsoft/unilm/31c5b904ca1bf2afb4c234a6675c683a4e5fc7cd/LICENSE /app/WAVLM-LICENSE
ADD --checksum=sha256:74295d561f60f770a4aa7525b71c0d119ec70422e9f5c601ee3c77e1b7822c91 https://raw.githubusercontent.com/microsoft/UniSpeech/6112826ac13a4327f4c9a7afa2a505e35b763514/LICENSE /app/SPEAKER-LICENSE
COPY src ./src
ENV HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HUB_OFFLINE=1 \
    PYTHONPATH=/opt/meanvc2/runtime TORCHINDUCTOR_CACHE_DIR=/tmp/torchinductor \
    NVIDIA_DRIVER_CAPABILITIES=compute,utility
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "main:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log", "--ws-max-size", "393216", "--ws-max-queue", "8"]
