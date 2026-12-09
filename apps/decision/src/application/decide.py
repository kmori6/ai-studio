from dataclasses import dataclass
from typing import Annotated, Any, Literal, Protocol, Self

from pydantic import BaseModel, Field, StringConstraints, model_validator


@dataclass(frozen=True)
class MediaUpload:
    kind: Literal["audio", "image"]
    data: bytes


class InvalidMedia(ValueError):
    pass


class Option(BaseModel):
    label: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)
    ]
    description: str = Field(default="", max_length=300)


class Question(BaseModel):
    type: Literal["predicate", "choice", "multiple"]
    instructions: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)
    ]
    options: list[Option] = Field(default_factory=list, max_length=20)
    rules: str = Field(default="", max_length=4000)
    context: str = Field(default="", max_length=4000)

    @model_validator(mode="after")
    def validate_options(self) -> Self:
        labels = [option.label for option in self.options]
        if self.type == "predicate":
            if labels and labels != ["Yes", "No"]:
                raise ValueError("Yes / No の条件を確認してください。")
        elif len(labels) < 2 or len(set(labels)) != len(labels):
            raise ValueError("異なる候補を2〜20件入力してください。")
        return self


class DecisionModel(Protocol):
    def decide(
        self, state: str, question: Question, upload: MediaUpload | None
    ) -> dict[str, Any]: ...


class Decide:
    def __init__(self, model: DecisionModel) -> None:
        self.model = model

    def __call__(
        self, state: str, question: Question, upload: MediaUpload | None
    ) -> dict[str, Any]:
        return self.model.decide(state, question, upload)
