from dataclasses import dataclass
from typing import Protocol

import numpy as np
from numpy.typing import NDArray

from domain.voice import FRAME_SAMPLES, SAMPLE_RATE, SpeechActivity, pad_segments

WAVEFORM_POINTS = 768


class FrameScorer(Protocol):
    def score(self, samples: NDArray[np.float32]) -> float: ...


@dataclass
class Segment:
    start: float
    end: float


@dataclass
class Analysis:
    duration: float
    waveform: list[tuple[float, float]]
    segments: list[Segment]


def analyze(
    audio: NDArray[np.float32], scorer: FrameScorer, threshold: float
) -> Analysis:
    activity = SpeechActivity(threshold)
    segments: list[tuple[int, int]] = []
    for offset in range(0, len(audio), FRAME_SAMPLES):
        probability = scorer.score(audio[offset : offset + FRAME_SAMPLES])
        segment = activity.update(probability, offset)
        if segment is not None:
            segments.append(segment)
    if activity.start is not None:
        segments.append((activity.start, len(audio)))
    return Analysis(
        duration=len(audio) / SAMPLE_RATE,
        waveform=[
            (float(samples.min()), float(samples.max()))
            for samples in np.array_split(audio, min(len(audio), WAVEFORM_POINTS))
        ],
        segments=[
            Segment(start=start / SAMPLE_RATE, end=end / SAMPLE_RATE)
            for start, end in pad_segments(segments, len(audio))
        ],
    )
