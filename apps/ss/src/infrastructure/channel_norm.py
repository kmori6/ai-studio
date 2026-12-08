import torch
from torch import nn


class ChannelLayerNorm(nn.LayerNorm):
    def forward(self, samples: torch.Tensor) -> torch.Tensor:
        channels_last = samples.transpose(1, 2)
        return super().forward(channels_last).transpose(1, 2)
