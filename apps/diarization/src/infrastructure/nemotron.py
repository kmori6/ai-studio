from copy import copy
from pathlib import Path

import numpy as np
import torch
from domain.audio import SAMPLE_RATE, Latency, Segment
from numpy.typing import NDArray
from transformers.models.nemotron3_diarization.modeling_nemotron3_diarization import (
    Nemotron3DiarizationForAudioFrameClassification,
    Nemotron3DiarizationSpeakerCache,
)
from transformers.models.nemotron3_diarization.processing_nemotron3_diarization import (
    Nemotron3DiarizationProcessor,
)


def segments(
    processor: Nemotron3DiarizationProcessor,
    logits: torch.Tensor,
    mask: torch.Tensor | None = None,
    *,
    offset: float = 0.0,
    end: float,
) -> list[Segment]:
    return [
        {
            "speaker": int(segment["Speaker"]),
            "start": round(offset + segment["Start"], 2),
            "end": min(end, round(offset + segment["End"], 2)),
        }
        for segment in processor.extract_speaker_dict(logits, mask)[0]
        if offset + segment["Start"] < end
    ]


class Diarizer:
    def __init__(self, path: Path):
        if not torch.cuda.is_available():
            raise RuntimeError("Nemotron 3 Diarization requires a CUDA GPU")
        self.processor = Nemotron3DiarizationProcessor.from_pretrained(
            path, local_files_only=True
        )
        dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float32
        self.model = Nemotron3DiarizationForAudioFrameClassification.from_pretrained(
            path, local_files_only=True, use_safetensors=True, dtype=dtype
        )
        self.model.to(device=torch.device("cuda:0"))
        self.model.eval()

    @torch.inference_mode()
    def analyze(self, audio: NDArray[np.float32]) -> list[Segment]:
        inputs = self.processor(audio, sampling_rate=SAMPLE_RATE).to(
            self.model.device, dtype=self.model.dtype
        )
        output = self.model(**inputs)
        return segments(
            self.processor,
            output.logits.float().cpu(),
            inputs.attention_mask.cpu(),
            end=len(audio) / SAMPLE_RATE,
        )


class LiveDiarization:
    def __init__(self, diarizer: Diarizer, latency: Latency):
        self.model = diarizer.model
        self.processor = copy(diarizer.processor)
        self.processor.set_streaming_mode(latency)
        self.cache: Nemotron3DiarizationSpeakerCache | None = None
        self.samples = np.empty(0, dtype=np.float32)
        self.frame = 0
        self.sample_offset = 0
        self.until = 0.0
        self.recent: list[Segment] = []

    @torch.inference_mode()
    def push(self, data: bytes) -> bool:
        self.samples = np.concatenate(
            (self.samples, np.frombuffer(data, dtype="<i2").astype(np.float32) / 32768)
        )
        updated = False
        while True:
            first = self.frame == 0
            size = (
                self.processor.num_samples_first_audio_chunk
                if first
                else self.processor.num_samples_per_audio_chunk
            )
            if len(self.samples) < size:
                return updated
            inputs = self.processor(
                self.samples[:size],
                sampling_rate=SAMPLE_RATE,
                is_streaming=True,
                is_first_audio_chunk=first,
            ).to(self.model.device, dtype=self.model.dtype)
            output = self.model(**inputs, speaker_cache=self.cache)
            self.cache = output.speaker_cache
            self.frame += self.processor.num_mel_frames_per_step
            next_offset = self.processor.audio_chunk_start(self.frame)
            self.samples = self.samples[next_offset - self.sample_offset :].copy()
            self.sample_offset = next_offset
            start = self.until
            hop = self.processor.feature_extractor.hop_length
            self.until = round(self.frame * hop / SAMPLE_RATE, 2)
            self.recent.extend(
                segments(
                    self.processor,
                    output.logits.float().cpu(),
                    offset=start,
                    end=self.until,
                )
            )
            # Keep a little more history than the four seconds displayed by the browser.
            self.recent = [
                entry for entry in self.recent if entry["end"] > self.until - 5
            ]
            updated = True
