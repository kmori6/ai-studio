from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any

import torch
from diffusers import AutoencoderKLWan, WanImageToVideoPipeline, WanPipeline
from diffusers.utils import encode_video
from PIL import Image, ImageOps

FPS = 24


class InvalidReference(ValueError):
    pass


class WanImagePipeline(WanImageToVideoPipeline):
    def prepare_latents(self, *args: Any, **kwargs: Any) -> Any:
        # Image conditioning uses the VAE between text encoding and denoising.
        self.text_encoder.to("cpu")
        latents = super().prepare_latents(*args, **kwargs)
        self.vae.to("cpu")
        return latents


def prepare_reference(data: bytes, size: tuple[int, int]) -> Image.Image:
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
            if image.width * image.height > 24_000_000:
                raise InvalidReference
            return ImageOps.fit(ImageOps.exif_transpose(image).convert("RGB"), size)
    except (OSError, Image.DecompressionBombError) as error:
        raise InvalidReference from error


class WanVideo:
    def __init__(self, model_path: Path) -> None:
        if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported():
            raise RuntimeError(
                "Wan video generation requires a CUDA GPU with BF16 support."
            )
        vae = AutoencoderKLWan.from_pretrained(
            model_path / "vae", dtype=torch.float32, local_files_only=True
        )
        vae.enable_tiling()
        self.text = WanPipeline.from_pretrained(
            model_path, dtype=torch.bfloat16, vae=vae, local_files_only=True
        )
        self.image = WanImagePipeline(
            tokenizer=self.text.tokenizer,
            text_encoder=self.text.text_encoder,
            transformer=self.text.transformer,
            vae=vae,
            scheduler=type(self.text.scheduler).from_config(self.text.scheduler.config),
            expand_timesteps=True,
        )

    def generate(
        self,
        prompt: str,
        *,
        reference: bytes | None,
        size: tuple[int, int],
        duration: int,
        steps: int,
        seed: int,
    ) -> bytes:
        options = {
            "prompt": prompt,
            "width": size[0],
            "height": size[1],
            "num_frames": duration * FPS + 1,
            "num_inference_steps": steps,
            "guidance_scale": 5.0,
            "generator": torch.Generator(device="cpu").manual_seed(seed),
        }
        pipeline = self.image if reference is not None else self.text
        with torch.inference_mode():
            # Both pipelines share the weights. Install offload hooks on the active one.
            pipeline.enable_model_cpu_offload(device="cuda")
            try:
                if reference is None:
                    frames = self.text(**options).frames[0]
                else:
                    image = prepare_reference(reference, size)
                    frames = self.image(image=image, **options).frames[0]
            finally:
                pipeline.remove_all_hooks()
                pipeline.to("cpu", silence_dtype_warnings=True)
                torch.cuda.empty_cache()
        with TemporaryDirectory() as directory:
            output = Path(directory) / "video.mp4"
            encode_video(frames, fps=FPS, output_path=str(output))
            return output.read_bytes()
