# 音声強調

録音の雑音、残響、音割れなどを補正できます。ストリーミングではマイクや音声ファイルをリアルタイムで処理します。

## ローカル

- オフライン [NVIDIA NemotronLabs RE-USE (OpenMDW-1.1)](https://huggingface.co/nvidia/NVIDIA-NemotronLabs-RE-USE) · [speech.cpp (MIT)](https://github.com/nyosegawa/speech.cpp/blob/v0.12.0/LICENSE)
- ストリーミング [GigaEdge Enhance Web SDK (MIT)](https://github.com/salute-developers/giga-edge-enhance/releases/tag/v1.0.0)

オフラインを使うには、リポジトリのルートで次を実行します。

```sh
docker compose build speech-enhancement
```
