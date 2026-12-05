from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Protocol

from domain.synthesis import (
    MAX_REFERENCE_SECONDS,
    REFERENCE_RATE,
    Speech,
    SynthesisOptions,
)


class Synthesizer(Protocol):
    def synthesize(
        self, options: SynthesisOptions, references: list[str]
    ) -> Speech: ...


class ReferenceDecoder(Protocol):
    def __call__(self, data: bytes, output: Path, sample_limit: int) -> int: ...


def synthesize(
    engine: Synthesizer,
    decode: ReferenceDecoder,
    options: SynthesisOptions,
    references: list[bytes],
) -> Speech:
    with TemporaryDirectory() as directory:
        paths = []
        remaining = MAX_REFERENCE_SECONDS * REFERENCE_RATE
        for index, data in enumerate(references):
            path = Path(directory) / f"reference-{index}.wav"
            remaining -= decode(data, path, remaining)
            paths.append(str(path))
        return engine.synthesize(options, paths)
