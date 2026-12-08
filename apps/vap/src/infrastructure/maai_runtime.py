import os

import numpy as np
import torch
from maai import Maai, MaaiInput
from numpy.typing import NDArray

from domain.projection import FRAME_RATE, Pair, Projection


def pair(values: list[float]) -> Pair:
    first, second = values
    return first, second


class MaaiPredictor:
    def __init__(self) -> None:
        torch.set_num_threads(1)
        self.runtime = Maai(
            mode="vap",
            lang="jp_kyoto",
            audio_ch1=MaaiInput.Base(),
            audio_ch2=MaaiInput.Base(),
            local_model=os.getenv("VAP_MODEL_PATH", "/app/vap.pt"),
            cpc_model=os.getenv("VAP_CPC_PATH", "/app/cpc.pt"),
            frame_rate=FRAME_RATE,
            context_len_sec=20,
            device="cpu",
            return_p_bins=True,
        )

    def reset(self) -> None:
        self.runtime.reset_runtime_state()

    def predict(self, frame: NDArray[np.float32], time: float) -> Projection:
        self.runtime.process(frame[:, 0], frame[:, 1])
        out = self.runtime.result_dict_queue.get_nowait()
        bins1, bins2 = out["p_bins"]
        return {
            "time": time,
            "p_now": pair(out["p_now"]),
            "p_future": pair(out["p_future"]),
            "vad": pair(out["vad"]),
            "p_bins": (bins1, bins2),
            "p_bins_now": pair(out["p_bins_now"]),
            "p_bins_future": pair(out["p_bins_future"]),
        }
