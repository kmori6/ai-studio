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
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --cache-dir /root/.cache/uv
# SilentCipher uses /Models for its default local checkpoints when run from /app.
ADD --chmod=0644 --checksum=sha256:ff64f80d2391fdfc888e4103c499be4a2c958e59626587a1eab6db93204814c7 https://huggingface.co/sony/silentcipher/resolve/a1c4d021905e0dc5b24be5f68db5fc4dba410ee1/44_1_khz/73999_iteration/enc_c.ckpt /Models/44_1_khz/73999_iteration/enc_c.ckpt
ADD --chmod=0644 --checksum=sha256:c23b57635172b2fbd3a8531d15ba76b5885a10d0fe902ccb823c521c56041b33 https://huggingface.co/sony/silentcipher/resolve/a1c4d021905e0dc5b24be5f68db5fc4dba410ee1/44_1_khz/73999_iteration/dec_c.ckpt /Models/44_1_khz/73999_iteration/dec_c.ckpt
ADD --chmod=0644 --checksum=sha256:829540c058270d29788f05294894d45bf436e44add0e1099422242ebb94b7088 https://huggingface.co/sony/silentcipher/resolve/a1c4d021905e0dc5b24be5f68db5fc4dba410ee1/44_1_khz/73999_iteration/dec_m_0.ckpt /Models/44_1_khz/73999_iteration/dec_m_0.ckpt
ADD --chmod=0644 --checksum=sha256:27735fd4db0c00c29fef7af872ad1e5efe854e48d530a86c75beac2b87f09ce3 https://huggingface.co/sony/silentcipher/resolve/a1c4d021905e0dc5b24be5f68db5fc4dba410ee1/44_1_khz/73999_iteration/hparams.yaml /Models/44_1_khz/73999_iteration/hparams.yaml
ADD --chmod=0644 --checksum=sha256:157b6af8c1bc4eac646abdf17473934a85e8815ade3a346cd83a58a171586a73 https://raw.githubusercontent.com/sony/silentcipher/c11afe0e2df73f1ac0f848e2903b8af36e6a0b10/LICENSE /Models/SILENTCIPHER-LICENSE
RUN chmod 0755 /Models /Models/44_1_khz /Models/44_1_khz/73999_iteration
COPY src ./src
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.routes:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
