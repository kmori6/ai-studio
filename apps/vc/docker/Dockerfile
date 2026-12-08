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
# WavLM-Large configuration from Microsoft's MIT-licensed checkpoint.
RUN .venv/bin/python - <<'PYTHON'
import torch

config = {
    'extractor_mode': 'layer_norm',
    'encoder_layers': 24,
    'encoder_embed_dim': 1024,
    'encoder_ffn_embed_dim': 4096,
    'encoder_attention_heads': 16,
    'activation_fn': 'gelu',
    'dropout': 0.0,
    'attention_dropout': 0.0,
    'activation_dropout': 0.0,
    'encoder_layerdrop': 0.0,
    'dropout_input': 0.0,
    'dropout_features': 0.0,
    'layer_norm_first': True,
    'conv_feature_layers': '[(512,10,5)] + [(512,3,2)] * 4 + [(512,2,2)] * 2',
    'conv_bias': False,
    'feature_grad_mult': 1.0,
    'mask_length': 10,
    'mask_prob': 0.8,
    'mask_selection': 'static',
    'mask_other': 0.0,
    'no_mask_overlap': False,
    'mask_min_space': 1,
    'mask_channel_length': 10,
    'mask_channel_prob': 0.0,
    'mask_channel_selection': 'static',
    'mask_channel_other': 0.0,
    'no_mask_channel_overlap': False,
    'mask_channel_min_space': 1,
    'conv_pos': 128,
    'conv_pos_groups': 16,
    'relative_position_embedding': True,
    'num_buckets': 320,
    'max_distance': 800,
    'gru_rel_pos': True,
    'normalize': True,
}
torch.save(config, "/app/wavlm-large.pt")
PYTHON
ADD --checksum=sha256:904dc4d8749877f1dba1cda48200d2462dccbeb7c134d5e4ef6fa75e0198c8fe https://raw.githubusercontent.com/microsoft/unilm/31c5b904ca1bf2afb4c234a6675c683a4e5fc7cd/LICENSE /app/WAVLM-LICENSE
ADD --checksum=sha256:74295d561f60f770a4aa7525b71c0d119ec70422e9f5c601ee3c77e1b7822c91 https://raw.githubusercontent.com/microsoft/UniSpeech/6112826ac13a4327f4c9a7afa2a505e35b763514/LICENSE /app/SPEAKER-LICENSE
COPY src ./src
ENV HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HF_HUB_OFFLINE=1 \
    PYTHONPATH=/opt/meanvc2/runtime TORCHINDUCTOR_CACHE_DIR=/tmp/torchinductor \
    NVIDIA_DRIVER_CAPABILITIES=compute,utility
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "main:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log", "--ws-max-size", "393216", "--ws-max-queue", "8"]
