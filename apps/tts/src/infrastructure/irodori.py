from io import BytesIO
from pathlib import Path

import soundfile
from irodori_tts.inference_runtime import InferenceRuntime, RuntimeKey, SamplingRequest

from domain.synthesis import Speech, SynthesisOptions


class Irodori:
    def __init__(self, model_path: Path, device: str) -> None:
        precision = "bf16" if device == "cuda" else "fp32"
        self.runtime = InferenceRuntime.from_key(
            RuntimeKey(
                checkpoint=str(model_path / "model.safetensors"),
                codec_repo=str(model_path / "weights.pth"),
                model_device=device,
                codec_device=device,
                model_precision=precision,
                codec_precision="fp32",
            )
        )

    def synthesize(
        self, options: SynthesisOptions, references: list[str], continuation: str | None
    ) -> Speech:
        result = self.runtime.synthesize(
            SamplingRequest(
                text=options.text,
                voice_caption=options.voice_caption,
                style_caption=options.style_caption,
                original_text=options.original_text,
                continuation_wav=continuation,
                ref_wavs=references or None,
                seconds=options.seconds,
                duration_scale=options.duration_scale,
                num_steps=options.num_steps,
                seed=options.seed,
                cfg_scale_text=options.cfg_scale_text,
                cfg_scale_voice=options.cfg_scale_voice,
                cfg_scale_style=options.cfg_scale_style,
                cfg_scale_tag=options.cfg_scale_tag,
                cfg_scale_speaker=options.cfg_scale_speaker,
            )
        )
        output = BytesIO()
        soundfile.write(
            output,
            result.audio.detach().float().cpu().numpy().reshape(-1),
            result.sample_rate,
            format="WAV",
            subtype="PCM_16",
        )
        return Speech(output.getvalue(), result.used_seed)
