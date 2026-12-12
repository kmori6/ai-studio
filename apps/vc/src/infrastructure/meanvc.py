from pathlib import Path
from tempfile import NamedTemporaryFile

import run_rt
import torch

from application.convert import Audio, ChunkConverter, Preset, wav_bytes


class MeanVoice:
    def __init__(self, model_dir: Path) -> None:
        self.runner: run_rt.VCRunner | None = None
        self.preset: Preset | None = None
        run_rt.VOCODER_PATH = str(model_dir / "vocos.pt")
        run_rt.SPEAKER_MODEL_PATH = str(model_dir / "wavlm_large_finetune.pth")
        run_rt.WAVLM_CONFIG_PATH = str(model_dir / "wavlm_large_cfg.pt")
        for profile, asr in (("40ms", 80), ("120ms", 160)):
            run_rt.MODEL_PATHS[profile]["ckpt"] = str(
                model_dir / f"meanvc2_{profile}_40ms.safetensors"
            )
            run_rt.MODEL_PATHS[profile]["asr_ckpt"] = str(
                model_dir / f"fastu2pp_{asr}ms.pt"
            )
        self.files = [
            run_rt.VOCODER_PATH,
            run_rt.SPEAKER_MODEL_PATH,
            run_rt.WAVLM_CONFIG_PATH,
            *(
                entry[key]
                for entry in run_rt.MODEL_PATHS.values()
                for key in ("ckpt", "asr_ckpt")
            ),
        ]

    def device(self) -> str | None:
        if torch.cuda.is_available() and all(
            Path(file).is_file() for file in self.files
        ):
            return f"gpu:{torch.cuda.get_device_name(0)}"
        return None

    def start(self, reference: Audio, preset: Preset) -> ChunkConverter:
        with torch.no_grad():
            if self.runner is not None and self.preset == preset:
                runner = self.runner
                embedding = run_rt.extract_embedding(
                    runner.spk_model, reference, device="cuda"
                )
                runner.vc_spk_emb = embedding
                runner.vc_gtm_kv = runner.vc.gtm(embedding)
                runner._init_cache()
            else:
                self.runner = None
                torch.cuda.empty_cache()
                profile = "40ms" if preset == Preset.LOW_LATENCY else "120ms"
                with NamedTemporaryFile(suffix=".wav") as target:
                    pcm = (reference * 32768).astype("<i2").tobytes()
                    target.write(wav_bytes(pcm))
                    target.flush()
                    runner = run_rt.VCRunner(target.name, device="cuda", model=profile)
                self.runner = runner
                self.preset = preset
        return runner
