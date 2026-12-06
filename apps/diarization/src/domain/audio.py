from typing import Literal, TypedDict

SAMPLE_RATE = 16_000
MAX_SECONDS = 600

Latency = Literal["low_latency", "very_low_latency", "ultra_low_latency"]


class Segment(TypedDict):
    speaker: int
    start: float
    end: float
