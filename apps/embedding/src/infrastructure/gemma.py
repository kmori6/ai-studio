from pathlib import Path

import numpy as np
import torch
from numpy.typing import NDArray
from PIL import Image
from torch.nn.functional import normalize
from transformers.models.embedding_gemma2.modeling_embedding_gemma2 import (
    EmbeddingGemma2Model,
)
from transformers.models.embedding_gemma2.processing_embedding_gemma2 import (
    EmbeddingGemma2Processor,
)

from domain.embedding import PROMPTS, Purpose
from infrastructure.media import SAMPLE_RATE


class Embedder:
    def __init__(self, path: Path):
        if not torch.cuda.is_available():
            raise RuntimeError("EmbeddingGemma 2 requires a CUDA GPU")
        self.processor = EmbeddingGemma2Processor.from_pretrained(
            path, local_files_only=True
        )
        dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float32
        self.model = EmbeddingGemma2Model.from_pretrained(
            path, local_files_only=True, use_safetensors=True, dtype=dtype
        )
        self.model.to(device=torch.device("cuda:0")).eval()

    @torch.inference_mode()
    def encode(
        self,
        text: str,
        image: Image.Image | None,
        audio: NDArray[np.float32] | None,
        video: NDArray[np.uint8] | None,
        purpose: Purpose,
        dimensions: int,
    ) -> tuple[list[float], int]:
        markers = [
            (self.processor.image_token, image),
            (self.processor.audio_token, audio),
            (self.processor.video_token, video),
        ]
        if any(marker in text for marker, _ in markers):
            raise ValueError(
                "入力欄のメディア用トークンを取り除き、ファイルとして追加してください。"
            )
        prompt = " ".join(
            part
            for part in [
                PROMPTS[purpose],
                text,
                *(marker for marker, item in markers if item is not None),
            ]
            if part
        )
        inputs = self.processor(
            text=[prompt],
            images=[image] if image is not None else None,
            audio=[audio] if audio is not None else None,
            videos=[video] if video is not None else None,
            audio_kwargs={"sampling_rate": SAMPLE_RATE},
            videos_kwargs={"do_sample_frames": False},
            return_tensors="pt",
        )
        count = int(inputs.attention_mask.sum())
        if count > 8192:
            raise ValueError(
                "入力が8,192トークンを超えています。文章や添付ファイルを短くしてください。"
            )
        inputs = inputs.to(self.model.device, dtype=self.model.dtype)
        hidden = self.model(**inputs).last_hidden_state[..., :dimensions].float()
        mask = inputs.attention_mask.unsqueeze(-1)
        pooled = (hidden * mask).sum(dim=1) / mask.sum(dim=1).clamp(min=1)
        vector = normalize(pooled, dim=-1)[0].cpu().tolist()
        return vector, count
