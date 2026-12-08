from pathlib import Path
from typing import TypedDict

import numpy as np
import torch
from paddleocr import PaddleOCRVL
from PIL import Image


class Block(TypedDict):
    id: int
    label: str
    text: str
    bounds: tuple[float, float, float, float]


class DocumentReader:
    def __init__(self, model_path: Path):
        if not torch.cuda.is_available():
            raise RuntimeError("PaddleOCR requires a CUDA GPU")
        self.pipeline = PaddleOCRVL(
            pipeline_version="v1.8",
            engine="transformers",
            device="gpu:0",
            layout_detection_model_dir=str(model_path / "layout"),
            vl_rec_model_dir=str(model_path / "recognition"),
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
            use_layout_detection=True,
            use_queues=False,
        )

    def read(self, image: Image.Image) -> tuple[list[Block], str]:
        bgr = np.asarray(image)[:, :, ::-1].copy()
        result = next(iter(self.pipeline.predict(bgr)), None)
        if result is None:
            return [], ""
        data = result.json
        blocks: list[Block] = []
        for block_id, row in enumerate(
            data.get("res", data).get("parsing_res_list", [])
        ):
            x1, y1, x2, y2 = row["block_bbox"]
            bounds = (
                min(1.0, max(0.0, float(x1) / image.width)),
                min(1.0, max(0.0, float(y1) / image.height)),
                min(1.0, max(0.0, float(x2) / image.width)),
                min(1.0, max(0.0, float(y2) / image.height)),
            )
            if bounds[0] < bounds[2] and bounds[1] < bounds[3]:
                blocks.append(
                    {
                        "id": block_id,
                        "label": row["block_label"],
                        "text": row["block_content"],
                        "bounds": bounds,
                    }
                )
        return blocks, str(result.markdown.get("markdown_texts", ""))
