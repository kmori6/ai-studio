from dataclasses import dataclass

MAX_REFERENCE_BYTES = 32 * 1024 * 1024
MAX_REFERENCE_SECONDS = 120
MAX_CONTINUATION_SECONDS = 60
MAX_REFERENCES = 4
REFERENCE_RATE = 48_000


@dataclass(frozen=True)
class SynthesisOptions:
    text: str
    voice_caption: str | None
    style_caption: str | None
    original_text: str | None
    seconds: float | None
    duration_scale: float
    num_steps: int | None
    seed: int | None
    cfg_scale_text: float
    cfg_scale_voice: float
    cfg_scale_style: float
    cfg_scale_tag: float
    cfg_scale_speaker: float


@dataclass(frozen=True)
class Speech:
    wav: bytes
    seed: int
