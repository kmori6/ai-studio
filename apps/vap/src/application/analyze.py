from dataclasses import dataclass
from typing import Protocol

import numpy as np
from numpy.typing import NDArray

from domain.projection import FRAME_SAMPLES, SAMPLE_RATE, Projection, Waveform

WAVEFORM_POINTS = 768


class Predictor(Protocol):
    def predict(self, frame: NDArray[np.float32], time: float) -> Projection: ...


@dataclass
class Analysis:
    duration: float
    waveforms: tuple[Waveform, Waveform]
    frames: list[Projection]


def waveform(channel: NDArray[np.float32]) -> Waveform:
    return [
        (float(samples.min()), float(samples.max()))
        for samples in np.array_split(channel, min(len(channel), WAVEFORM_POINTS))
    ]


def analyze(audio: NDArray[np.float32], model: Predictor) -> Analysis:
    frames = []
    for offset in range(0, len(audio), FRAME_SAMPLES):
        end = min(offset + FRAME_SAMPLES, len(audio))
        frame = audio[offset:end]
        if len(frame) < FRAME_SAMPLES:
            frame = np.pad(frame, ((0, FRAME_SAMPLES - len(frame)), (0, 0)))
        frames.append(model.predict(frame, end / SAMPLE_RATE))
    return Analysis(
        duration=len(audio) / SAMPLE_RATE,
        waveforms=(waveform(audio[:, 0]), waveform(audio[:, 1])),
        frames=frames,
    )
