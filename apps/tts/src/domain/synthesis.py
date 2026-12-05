from dataclasses import dataclass

MAX_REFERENCE_BYTES = 32 * 1024 * 1024
MAX_REFERENCE_SECONDS = 120
MAX_REFERENCES = 4
REFERENCE_RATE = 48_000


@dataclass(frozen=True)
class SynthesisOptions:
    text: str
    caption: str | None
    seconds: float | None
    duration_scale: float
    num_steps: int | None
    seed: int | None
    cfg_scale_text: float
    cfg_scale_caption: float
    cfg_scale_speaker: float


@dataclass(frozen=True)
class Speech:
    wav: bytes
    seed: int
    watermarked: bool
