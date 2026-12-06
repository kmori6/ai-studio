from pathlib import Path

import torch
from transformers import AutoTokenizer, BatchEncoding, HunYuanDenseV1ForCausalLM


class TextTranslator:
    def __init__(self, folder: Path):
        if not torch.cuda.is_available():
            raise RuntimeError("CUDA is required for local text translation")
        dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
        self.tokenizer = AutoTokenizer.from_pretrained(folder, local_files_only=True)
        self.model = HunYuanDenseV1ForCausalLM.from_pretrained(
            folder, local_files_only=True, dtype=dtype
        )
        model: torch.nn.Module = self.model
        model.to(torch.device("cuda:0")).eval()

    @torch.inference_mode()
    def translate(self, source: str, target: str) -> str:
        prompt = (
            f"Translate the following text into {target}. "
            f"Return only the translated text.\n\n{source}"
        )
        inputs = self.tokenizer.apply_chat_template(
            [{"role": "user", "content": prompt}],
            add_generation_prompt=True,
            return_dict=True,
            return_tensors="pt",
        )
        if not isinstance(inputs, BatchEncoding):
            raise TypeError("Expected tokenized translation input")
        inputs.to(self.model.device)
        output = self.model.generate(  # type: ignore[misc]
            **inputs,
            do_sample=True,
            max_new_tokens=4096,
            temperature=0.7,
            top_p=0.6,
            top_k=20,
            repetition_penalty=1.05,
        )
        translation_tokens = output[:, inputs["input_ids"].shape[-1] :]
        return self.tokenizer.batch_decode(
            translation_tokens,
            skip_special_tokens=True,
            clean_up_tokenization_spaces=False,
        )[0].strip()
