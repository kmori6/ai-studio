from argparse import Namespace
from pathlib import Path

import numpy as np
import torch
from mossformer2_ss.mossformer2 import MossFormer2_SS_16K
from numpy.typing import NDArray
from torch.nn import functional as F
from torch.nn.modules.utils import consume_prefix_in_state_dict_if_present

from domain.audio import SAMPLE_RATE


class MossFormer:
    def __init__(self, checkpoint_path: Path) -> None:
        if not torch.cuda.is_available():
            raise RuntimeError("MossFormer2 requires a CUDA GPU")
        settings = Namespace(
            encoder_embedding_dim=512,
            mossformer_sequence_dim=512,
            num_mossformer_layer=24,
            encoder_kernel_size=16,
            num_spks=2,
        )
        model = MossFormer2_SS_16K(settings).model
        checkpoint = torch.load(
            checkpoint_path, map_location="cpu", weights_only=True, mmap=True
        )
        weights = checkpoint["model"]
        consume_prefix_in_state_dict_if_present(weights, "module.")
        model.load_state_dict(weights, strict=True)
        self.model = model.to("cuda").eval()

    @torch.inference_mode()
    def separate(self, mixture: NDArray[np.float32]) -> NDArray[np.float32]:
        samples = torch.from_numpy(mixture).unsqueeze(0).to("cuda")
        # The upstream decoder pads short inputs to its two-second window.
        samples = F.pad(samples, (0, max(0, 2 * SAMPLE_RATE - mixture.size)))
        tracks = torch.cat(self.model(samples), dim=0)[:, : mixture.size]
        return tracks.cpu().numpy()
