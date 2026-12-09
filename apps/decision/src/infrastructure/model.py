import importlib.util
import json
import threading
from pathlib import Path
from types import ModuleType
from typing import Any

import numpy as np
import torch
from PIL import Image
from transformers import AutoModelForMultimodalLM, AutoProcessor

from application.decide import MediaUpload, Option, Question
from infrastructure.media import SAMPLE_RATE, prepare_media


def load_reference(path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(
        "smaug_decide", path / "smaug_decide.py"
    )
    if spec is None or spec.loader is None:
        raise RuntimeError("Smaug-Decisions reference renderer is missing")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def move_to_cuda(model: Any) -> None:
    # Gemma's per-layer lookup table alone is 5.6 GB. Move only the selected rows to CUDA.
    embedding = model.get_per_layer_input_embeddings()
    model.set_per_layer_input_embeddings(None)
    try:
        model.to("cuda")
    finally:
        model.set_per_layer_input_embeddings(embedding)
    embedding.register_forward_pre_hook(lambda _module, args: (args[0].cpu(),))
    embedding.register_forward_hook(lambda _module, _args, output: output.to("cuda"))


class SmaugDecisionModel:
    def __init__(self, model_path: Path) -> None:
        self.model_path = model_path
        self.device = "gpu:0" if torch.cuda.is_available() else "cpu"
        self._torch_device = "cuda" if self.device == "gpu:0" else "cpu"
        self._lock = threading.Lock()

    def load(self) -> None:
        self._reference = load_reference(self.model_path)
        self._readout = json.loads((self.model_path / "readout.json").read_text())
        self._processor = AutoProcessor.from_pretrained(
            self.model_path, local_files_only=True
        )
        self._model = AutoModelForMultimodalLM.from_pretrained(
            self.model_path, local_files_only=True, dtype=torch.bfloat16
        ).eval()
        if self._torch_device == "cuda":
            move_to_cuda(self._model)
        letters = self._readout["letters"]
        self._letter_ids = torch.tensor(
            [
                self._processor.tokenizer(letter, add_special_tokens=False)[
                    "input_ids"
                ][0]
                for letter in letters
            ],
            device=self._torch_device,
        )

    def decide(
        self, state: str, question: Question, upload: MediaUpload | None
    ) -> dict[str, Any]:
        options = question.options or [Option(label="Yes"), Option(label="No")]
        labels = [option.label for option in options]
        descriptions = [option.description for option in options]
        multi = question.type == "multiple"
        with prepare_media(upload) as media, self._lock, torch.inference_mode():
            inputs: dict[str, Any] = {}
            tag = None
            media_tokens = 0
            if isinstance(media, Image.Image):
                image_tokens = self._readout["image_soft_tokens"]
                inputs = {
                    "images": [media],
                    "images_kwargs": {"max_soft_tokens": image_tokens},
                }
                tag = "<|image|>"
                media_tokens = image_tokens + 2
            elif isinstance(media, np.ndarray):
                inputs = {"audio": [media]}
                tag = "<|audio|>"
                media_tokens = (
                    len(media) / SAMPLE_RATE * self._reference.AUDIO_TOKENS_PER_SECOND
                    + 2
                )

            budget = int(
                max(
                    400,
                    (self._reference.MAX_TOKENS - media_tokens - 80 - 10 * len(labels))
                    * 3.5,
                )
            )
            context = "\n".join(
                value for value in (question.context, state if tag else "") if value
            )
            prompt = self._reference.render(
                question.instructions,
                labels,
                descriptions,
                multi,
                tag,
                question.rules,
                context,
                state if tag is None else None,
                budget,
            )
            batch = self._processor(
                text=[prompt], add_special_tokens=False, return_tensors="pt", **inputs
            ).to(self._torch_device, dtype=torch.bfloat16)
            hidden = (
                self._model.model(**batch, use_cache=False)
                .last_hidden_state[0, -1]
                .float()
            )
            weights = self._model.lm_head.weight[
                self._letter_ids[: len(labels)]
            ].float()
            logits = weights @ hidden
            cap = self._readout["final_logit_softcapping"]
            if cap:
                logits = torch.tanh(logits / cap) * cap
            scores = (
                torch.sigmoid(logits - self._readout["multi_bias_b"])
                if multi
                else torch.softmax(logits, dim=-1)
            ).tolist()
        selected = (
            [label for label, score in zip(labels, scores, strict=True) if score >= 0.5]
            if multi
            else [labels[max(range(len(scores)), key=scores.__getitem__)]]
        )
        return {
            "answers": {
                "decision": {
                    "type": question.type,
                    "selected": selected,
                    "probabilities": [
                        {"option": label, "probability": score}
                        for label, score in zip(labels, scores, strict=True)
                    ],
                }
            }
        }
