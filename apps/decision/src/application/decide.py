from dataclasses import dataclass
from typing import Any, Literal, Protocol


@dataclass(frozen=True)
class MediaUpload:
    kind: Literal["audio", "image"]
    data: bytes


class InvalidMedia(ValueError):
    pass


class DecisionModel(Protocol):
    def decide(
        self, state: str | None, question: dict[str, Any], upload: MediaUpload | None
    ) -> dict[str, Any]: ...


class Decide:
    def __init__(self, model: DecisionModel) -> None:
        self.model = model

    def __call__(
        self, state: str | None, question: dict[str, Any], upload: MediaUpload | None
    ) -> dict[str, Any]:
        return self.model.decide(state, question, upload)
