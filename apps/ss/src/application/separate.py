import wave
from io import BytesIO
from typing import Protocol

import numpy as np
from numpy.typing import NDArray

from domain.audio import SAMPLE_RATE


class Separator(Protocol):
    def separate(self, mixture: NDArray[np.float32]) -> NDArray[np.float32]: ...


def wav(samples: NDArray[np.float32]) -> bytes:
    output = BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setparams((1, 2, SAMPLE_RATE, 0, "NONE", ""))
        audio.writeframes(np.rint(samples * 32767).astype("<i2").tobytes())
    return output.getvalue()


def separate_speakers(
    model: Separator, mixture: NDArray[np.float32]
) -> tuple[bytes, bytes]:
    if not np.any(mixture):
        silence = wav(mixture)
        return silence, silence
    tracks = model.separate(mixture)
    if tracks.shape != (2, mixture.size) or not np.isfinite(tracks).all():
        raise RuntimeError("MossFormer2 returned invalid audio")
    # Apply the same gain to both tracks to preserve their relative levels.
    tracks /= max(1.0, float(np.abs(tracks).max()))
    return wav(tracks[0]), wav(tracks[1])
