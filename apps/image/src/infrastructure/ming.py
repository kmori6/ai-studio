from typing import Any


def graph(
    prompt: str, width: int, height: int, seed: int, steps: int
) -> dict[str, Any]:
    # The Ming sampling settings come from Comfy Org's workflow (see apps/image/NOTICE).
    return {
        "diffusion": {
            "class_type": "UNETLoader",
            "inputs": {
                "unet_name": "ming_image_0.2_design_int8_convrot.safetensors",
                "weight_dtype": "default",
            },
        },
        "encoder": {
            "class_type": "CLIPLoader",
            "inputs": {
                "clip_name": "ming_image_0.2_ling_mini_2.0_w4a8.safetensors",
                "type": "qwen_image",
                "device": "default",
            },
        },
        "conditioning": {
            "class_type": "CLIPTextEncode",
            "inputs": {"clip": ["encoder", 0], "text": prompt},
        },
        "attention": {
            "class_type": "ModelAttentionBackend",
            "inputs": {
                "model": ["diffusion", 0],
                "attention": "comfy kitchen attention",
            },
        },
        "model": {
            "class_type": "ModelSamplingFlux",
            "inputs": {
                "model": ["attention", 0],
                "max_shift": 1.15,
                "base_shift": 0.5,
                "width": width,
                "height": height,
            },
        },
        "latent": {
            "class_type": "EmptyLatentImage",
            "inputs": {"width": width, "height": height, "batch_size": 1},
        },
        "noise": {"class_type": "RandomNoise", "inputs": {"noise_seed": seed}},
        "sigmas": {
            "class_type": "BasicScheduler",
            "inputs": {
                "model": ["model", 0],
                "scheduler": "simple",
                "steps": steps,
                "denoise": 1.0,
            },
        },
        "sampler": {
            "class_type": "KSamplerSelect",
            "inputs": {"sampler_name": "euler"},
        },
        "guide": {
            "class_type": "BasicGuider",
            "inputs": {"model": ["model", 0], "conditioning": ["conditioning", 0]},
        },
        "generate": {
            "class_type": "SamplerCustomAdvanced",
            "inputs": {
                "noise": ["noise", 0],
                "guider": ["guide", 0],
                "sampler": ["sampler", 0],
                "sigmas": ["sigmas", 0],
                "latent_image": ["latent", 0],
            },
        },
        "vae": {
            "class_type": "VAELoader",
            "inputs": {"vae_name": "ming_image_vae_bf16.safetensors"},
        },
        "pixels": {
            "class_type": "VAEDecode",
            "inputs": {"samples": ["generate", 0], "vae": ["vae", 0]},
        },
        "image": {"class_type": "PreviewImage", "inputs": {"images": ["pixels", 0]}},
    }
