from typing import TypedDict

SAMPLE_RATE = 16_000
FRAME_RATE = 10
FRAME_SAMPLES = SAMPLE_RATE // FRAME_RATE

Pair = tuple[float, float]
Waveform = list[Pair]


class Projection(TypedDict):
    time: float
    p_now: Pair
    p_future: Pair
    vad: Pair
    p_bins: tuple[list[float], list[float]]
    p_bins_now: Pair
    p_bins_future: Pair
