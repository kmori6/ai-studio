import threading
from collections.abc import Sequence
from pathlib import Path
from typing import Any, Protocol, cast

from application.decide import MediaUpload
from infrastructure.media import prepare_media


class _SystemOne(Protocol):
    def system_one(
        self,
        state: str | None,
        questions: dict[str, dict[str, Any]],
        *,
        media: Sequence[object] | None,
    ) -> dict[str, Any]: ...


class LiquidDecisionModel:
    def __init__(self, model_path: Path) -> None:
        self._model_path = model_path
        self._model: _SystemOne | None = None
        self._lock = threading.Lock()

    def load(self) -> None:
        import torch
        from transformers import AutoModel

        if not torch.cuda.is_available():
            raise RuntimeError("Decision requires a CUDA GPU")
        self._model = cast(
            _SystemOne,
            AutoModel.from_pretrained(
                self._model_path,
                trust_remote_code=True,
                local_files_only=True,
                dtype=torch.bfloat16,
            )
            .to("cuda")
            .eval(),
        )

    def decide(
        self, state: str | None, question: dict[str, Any], upload: MediaUpload | None
    ) -> dict[str, Any]:
        import torch

        model = self._model
        if model is None:
            raise RuntimeError("Decision model is still loading")
        with prepare_media(upload) as media, self._lock, torch.inference_mode():
            return model.system_one(state or None, {"decision": question}, media=media)
