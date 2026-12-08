import wave
from enum import StrEnum
from io import BytesIO
from typing import Protocol

import numpy as np
from numpy.typing import NDArray

SAMPLE_RATE = 16_000
SOURCE_SECONDS = 60
REFERENCE_SECONDS = 10
CHUNK_SAMPLES = 2_560
MAX_SOURCE_BYTES = SAMPLE_RATE * SOURCE_SECONDS * 2 + 4096
MAX_REFERENCE_BYTES = SAMPLE_RATE * REFERENCE_SECONDS * 2 + 4096
Audio = NDArray[np.float32]


class Preset(StrEnum):
    QUALITY = "quality"
    LOW_LATENCY = "low_latency"


class AudioError(ValueError):
    pass


class ChunkConverter(Protocol):
    def process_chunk(self, samples: Audio) -> Audio | None: ...


class VoiceModel(Protocol):
    def start(self, reference: Audio, preset: Preset) -> ChunkConverter: ...


def read_wav(data: bytes, *, reference: bool = False) -> Audio:
    minimum = SAMPLE_RATE if reference else SAMPLE_RATE // 2
    maximum = SAMPLE_RATE * (REFERENCE_SECONDS if reference else SOURCE_SECONDS)
    if len(data) > (MAX_REFERENCE_BYTES if reference else MAX_SOURCE_BYTES):
        raise AudioError("参照音声は10秒、入力音声は60秒以内にしてください。")
    try:
        with wave.open(BytesIO(data)) as reader:
            if (
                reader.getnchannels() != 1
                or reader.getsampwidth() != 2
                or reader.getframerate() != SAMPLE_RATE
            ):
                raise AudioError("16 kHz のモノラル WAV を指定してください。")
            pcm = reader.readframes(maximum + 1)
    except (wave.Error, EOFError) as error:
        raise AudioError("音声データを読み込めませんでした。") from error
    if len(pcm) % 2 or not minimum <= len(pcm) // 2 <= maximum:
        raise AudioError("参照音声は1〜10秒、入力音声は0.5〜60秒で指定してください。")
    samples = from_pcm(pcm)
    if float(np.max(np.abs(samples))) < 0.0001:
        raise AudioError("音声が聞こえるファイルか録音を指定してください。")
    return samples


def from_pcm(pcm: bytes) -> Audio:
    return np.frombuffer(pcm, dtype="<i2").astype(np.float32) / np.float32(32768)


def wav_bytes(pcm: bytes) -> bytes:
    buffer = BytesIO()
    with wave.open(buffer, "wb") as writer:
        writer.setparams((1, 2, SAMPLE_RATE, 0, "NONE", "not compressed"))
        writer.writeframes(pcm)
    return buffer.getvalue()


class Conversion:
    def __init__(self, converter: ChunkConverter) -> None:
        self.converter = converter
        self.samples = 0
        self.emitted = 0
        self.pending = np.empty(0, dtype=np.float32)

    def _convert(self, samples: Audio) -> bytes:
        converted = self.converter.process_chunk(samples)
        if converted is None:
            return b""
        converted = converted[: self.samples - self.emitted]
        if not np.isfinite(converted).all():
            raise RuntimeError("MeanVC2 produced non-finite samples")
        self.emitted += len(converted)
        return (np.clip(converted, -1, 1) * 32767).astype("<i2").tobytes()

    def push(self, samples: Audio) -> bytes:
        self.samples += len(samples)
        if self.samples > SAMPLE_RATE * SOURCE_SECONDS:
            raise AudioError("入力音声は60秒以内にしてください。")
        audio = np.concatenate((self.pending, samples))
        end = len(audio) // CHUNK_SAMPLES * CHUNK_SAMPLES
        self.pending = audio[end:].copy()
        return b"".join(
            self._convert(audio[start : start + CHUNK_SAMPLES])
            for start in range(0, end, CHUNK_SAMPLES)
        )

    def finish(self) -> bytes:
        if self.samples < SAMPLE_RATE // 2:
            raise AudioError("入力音声は0.5秒以上必要です。")
        # Give the ASR and converter their look-ahead without extending the returned audio.
        tail = np.zeros(CHUNK_SAMPLES, dtype=np.float32)
        tail[: len(self.pending)] = self.pending
        parts = []
        for _ in range(4):
            parts.append(self._convert(tail))
            if self.emitted == self.samples:
                return b"".join(parts)
            tail.fill(0)
        raise RuntimeError("MeanVC2 did not flush the complete conversion")
