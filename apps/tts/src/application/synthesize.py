from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Protocol

from domain.synthesis import (
    MAX_CONTINUATION_SECONDS,
    MAX_REFERENCE_SECONDS,
    REFERENCE_RATE,
    Speech,
    SynthesisOptions,
)


class Synthesizer(Protocol):
    def synthesize(
        self, options: SynthesisOptions, references: list[str], continuation: str | None
    ) -> Speech: ...


class AudioDecoder(Protocol):
    def __call__(
        self, data: bytes, output: Path, sample_limit: int, label: str, limit_error: str
    ) -> int: ...


def synthesize(
    engine: Synthesizer,
    decode: AudioDecoder,
    options: SynthesisOptions,
    references: list[bytes],
    continuation: bytes | None,
) -> Speech:
    with TemporaryDirectory() as directory:
        paths = []
        remaining = MAX_REFERENCE_SECONDS * REFERENCE_RATE
        for index, data in enumerate(references):
            path = Path(directory) / f"reference-{index}.wav"
            remaining -= decode(
                data,
                path,
                remaining,
                "参照音声",
                f"参照音声の合計は {MAX_REFERENCE_SECONDS} 秒以内にしてください。",
            )
            paths.append(str(path))
        continuation_path = None
        if continuation is not None:
            path = Path(directory) / "continuation.wav"
            decode(
                continuation,
                path,
                MAX_CONTINUATION_SECONDS * REFERENCE_RATE,
                "続きの元音声",
                f"続きの元音声は {MAX_CONTINUATION_SECONDS} 秒以内にしてください。",
            )
            continuation_path = str(path)
        return engine.synthesize(options, paths, continuation_path)
