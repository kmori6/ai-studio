FROM python:3.12-slim AS upstream
ADD --checksum=sha256:e92f300a6b41b5c0d2bb4a0455db100680581eb62f34a67db0ab5bfad09aa88a https://files.pythonhosted.org/packages/bd/54/bfb9f87e3d1e42aec149bc4216732a2b620a04f5b23753b7b44263bd7304/clearvoice-0.1.2-py3-none-any.whl /tmp/clearvoice.whl
RUN python -m zipfile -e /tmp/clearvoice.whl /tmp/clearvoice \
    && mkdir -p /opt/mossformer2_ss \
    && for file in __init__.py conv_module.py fsmn.py mossformer2.py mossformer2_block.py; do \
         cp "/tmp/clearvoice/clearvoice/models/mossformer2_ss/$file" /opt/mossformer2_ss/; \
       done \
    && sed -i \
         -e '1i# AI Studio removed the unused torchinfo import and supplies channel-wise LayerNorm.' \
         -e '/^from torchinfo import summary$/d' \
         -e 's/^from \.layer_norm import CLayerNorm, GLayerNorm, GlobLayerNorm, ILayerNorm$/from infrastructure.channel_norm import ChannelLayerNorm as CLayerNorm/' \
         /opt/mossformer2_ss/mossformer2_block.py

FROM python:3.12-slim
RUN sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources \
    && apt-get -o Acquire::Retries=3 update \
    && apt-get install -y --no-install-recommends ca-certificates ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
COPY pyproject.toml uv.lock ./
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev
COPY --from=upstream /opt/mossformer2_ss /opt/mossformer2_ss
RUN install -d -m 0755 /opt/licenses
ADD --chmod=0644 --checksum=sha256:c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4 https://raw.githubusercontent.com/modelscope/ClearerVoice-Studio/6b3774dc79c46ae8bed2a4fa5f706f0ac8c75c61/LICENSE /opt/licenses/Apache-2.0.txt
ADD --chmod=0644 --checksum=sha256:c590e42ada471364cf0807aa29ed5f8dda4a7ab9e5d585be774d63ff596d9005 https://raw.githubusercontent.com/lucidrains/FLASH-pytorch/ef3bee782565e2e71815572186efdc2d8377fc6c/LICENSE /opt/licenses/FLASH-MIT.txt
COPY NOTICE /opt/licenses/NOTICE
COPY src ./src
ENV HOME=/tmp PYTHONPATH=/opt:/app/src PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    NVIDIA_DRIVER_CAPABILITIES=compute,utility
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.routes:app", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
