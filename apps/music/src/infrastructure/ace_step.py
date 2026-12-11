import wave
from io import BytesIO
from pathlib import Path

import torch
from diffusers import AceStepPipeline


class AceStep:
    def __init__(self, model_path: Path) -> None:
        if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported():
            raise RuntimeError("ACE-Step requires a CUDA GPU with BF16 support.")
        self.pipeline = AceStepPipeline.from_pretrained(
            model_path, dtype=torch.bfloat16, local_files_only=True
        )
        self.pipeline.enable_model_cpu_offload(device="cuda")
        self.pipeline.set_progress_bar_config(disable=True)

    def generate(
        self, prompt: str, lyrics: str, language: str, duration: int, seed: int
    ) -> bytes:
        with torch.inference_mode():
            try:
                samples = self.pipeline(
                    prompt=prompt,
                    lyrics=lyrics or "[Instrumental]",
                    vocal_language=language if lyrics else "unknown",
                    audio_duration=float(duration),
                    num_inference_steps=8,
                    guidance_scale=1.0,
                    shift=3.0,
                    generator=torch.Generator(device="cpu").manual_seed(seed),
                ).audios[0]
            except Exception:
                self.pipeline.maybe_free_model_hooks()
                raise
            pcm = samples.cpu().float().clamp(-1, 1).mul(32767).round().to(torch.int16)
        output = BytesIO()
        with wave.open(output, "wb") as audio:
            audio.setnchannels(pcm.shape[0])
            audio.setsampwidth(2)
            audio.setframerate(self.pipeline.sample_rate)
            audio.writeframes(pcm.T.contiguous().numpy().tobytes())
        return output.getvalue()
