from pathlib import Path

import numpy as np
import numpy.typing as npt
import torch
from transformers import (
    AutoModelForSpeechSeq2Seq,
    AutoProcessor,
    pipeline,
)


class SpeechTranslator:
    def __init__(self, folder: Path):
        if not torch.cuda.is_available():
            raise RuntimeError("CUDA is required for local speech translation")
        dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
        whisper = AutoModelForSpeechSeq2Seq.from_pretrained(
            folder, local_files_only=True, dtype=dtype
        ).to("cuda:0")
        processor = AutoProcessor.from_pretrained(folder, local_files_only=True)
        self.recognize = pipeline(
            "automatic-speech-recognition",
            model=whisper,
            tokenizer=processor.tokenizer,
            feature_extractor=processor.feature_extractor,
            device=0,
        )

    def speech_text(
        self, audio: npt.NDArray[np.float32], task: str, source: str | None
    ) -> str:
        generate_kwargs = {"task": task}
        if source:
            generate_kwargs["language"] = source
        result = self.recognize(
            {"raw": audio, "sampling_rate": 16_000},
            return_timestamps=True,
            generate_kwargs=generate_kwargs,
        )
        if not isinstance(result, dict):
            raise TypeError("Expected one Whisper result")
        return result["text"].strip()

    @torch.inference_mode()
    def translate(
        self, audio: npt.NDArray[np.float32], source: str | None
    ) -> tuple[str, str]:
        if not np.any(audio):
            return "", ""
        transcript = self.speech_text(audio, "transcribe", source)
        if not transcript:
            return "", ""
        if source == "English":
            return transcript, transcript
        return transcript, self.speech_text(audio, "translate", source)
