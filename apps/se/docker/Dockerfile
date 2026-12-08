FROM python:3.12-slim AS runtime-download
ADD --checksum=sha256:e218b2087448d8e6b85f281ff0ba9dc7ea3c600c35a7ded033139b6ffcb70c71 https://github.com/nyosegawa/speech.cpp/releases/download/v0.12.0/speech-0.12.0-linux-x64-vulkan.zip /tmp/speech.zip
ADD --checksum=sha256:688f8aca0abe167966d277ed00bd594a5a51b028a4fbc1516ff9de7ef05c521a https://raw.githubusercontent.com/nyosegawa/speech.cpp/v0.12.0/LICENSE /opt/speech/LICENSE
RUN python -c 'from zipfile import ZipFile; ZipFile("/tmp/speech.zip").extract("speech", "/opt/speech")' \
    && chmod +x /opt/speech/speech

FROM python:3.12-slim
RUN sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources \
    && apt-get -o Acquire::Retries=3 update \
    && apt-get install -y --no-install-recommends ca-certificates ffmpeg libvulkan1 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=runtime-download /opt/speech /opt/speech
# Select the NVIDIA EGL driver for Vulkan in the headless container.
COPY <<EOF /etc/vulkan/nvidia-headless.json
{
  "file_format_version": "1.0.0",
  "ICD": {
    "library_path": "libEGL_nvidia.so.0",
    "api_version": "1.3.0"
  }
}
EOF
COPY --from=ghcr.io/astral-sh/uv:0.13.12 /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev
COPY src ./src
ENV HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    NVIDIA_DRIVER_CAPABILITIES=compute,utility,graphics \
    VK_DRIVER_FILES=/etc/vulkan/nvidia-headless.json
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "presentation.routes:app", "--app-dir", "src", "--host", "0.0.0.0", "--port", "8080", "--no-access-log"]
