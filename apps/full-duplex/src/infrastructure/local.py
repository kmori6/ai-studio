import subprocess

import numpy as np
from haru.audio import SAMPLE_RATE, trim_silence
from numpy.typing import NDArray

REFERENCE_MAX_SECONDS = 180


def decode_reference(data: bytes) -> NDArray[np.float32]:
    decoded = subprocess.run(
        [
            "ffmpeg",
            "-nostdin",
            "-hide_banner",
            "-loglevel",
            "error",
            "-protocol_whitelist",
            "pipe",
            "-i",
            "pipe:0",
            "-t",
            str(REFERENCE_MAX_SECONDS + 1),
            "-ac",
            "1",
            "-ar",
            str(SAMPLE_RATE),
            "-f",
            "f32le",
            "pipe:1",
        ],
        input=data,
        capture_output=True,
        check=True,
        timeout=15,
    )
    samples = np.frombuffer(decoded.stdout, dtype="<f4")
    if len(samples) > SAMPLE_RATE * REFERENCE_MAX_SECONDS:
        raise ValueError("Reference is too long")
    voice = trim_silence(samples)
    if len(voice) < SAMPLE_RATE * 3:
        raise ValueError("Reference is too short")
    return voice.copy()
