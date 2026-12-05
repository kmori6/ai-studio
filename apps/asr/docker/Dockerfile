FROM nvidia/cuda:12.8.1-base-ubuntu24.04 AS release

ADD --checksum=sha256:b9e5e436bb0e1b1958f1a1ddaacf99f68631f0dde7cfb11ecba33464b4f6396a https://github.com/NVIDIA/NeMo-Speech.cpp/releases/download/v0.3.1/nemo-speech-0.3.1-linux-x86_64-cuda.tar.gz /tmp/nemo-speech.tar.gz
RUN mkdir -p /opt/nemo-speech \
    && tar -xzf /tmp/nemo-speech.tar.gz --strip-components=1 -C /opt/nemo-speech

FROM nvidia/cuda:12.8.1-base-ubuntu24.04
COPY --from=release /opt/nemo-speech /opt/nemo-speech
ENV HOME=/tmp NVIDIA_DRIVER_CAPABILITIES=compute,utility
USER 65532:65532
ENTRYPOINT ["/bin/sh", "-ec", ": \"${NEMO_SPEECH_HTTP_API_KEY:?Start ASR through the AI Studio API}\"; exec /opt/nemo-speech/bin/nemo-speech \"$@\"", "--"]
