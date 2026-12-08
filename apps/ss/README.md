# 音声分離

MossFormer2_SS_16K を使い、重なった2人の声を分けます。ファイルまたはマイクで録音した音声を入力し、話者ごとの 16 kHz モノラル WAV を再生・保存できます。入力は30秒・32 MBまでです。

## 起動

リポジトリのルートで `docker compose build speech-separation` を実行し、[起動手順](../../README.md)に沿って「音声分離」を開きます。Linux x86-64、NVIDIA GPU、NVIDIA Container Toolkit が必要です。

初回は [ModelScope の固定リビジョン](https://modelscope.cn/models/alibabasglab/MossFormer2_SS_16K) から約670 MB の公式重みを取得し、SHA-256 を検証して `apps/ss/models/mossformer2-ss-16k/` に保存します。「モデル管理」から事前に取得・削除できます。保存先は管理 API の `STUDIO_SPEECH_SEPARATION_MODEL_DIR` で変更できます。

## ライセンス

ClearerVoice-Studio の推論コードと Alibaba Speech Lab の公式重みは Apache-2.0 で、商用利用できます。推論コードの出典と変更箇所は `NOTICE` に記載し、Docker イメージにもライセンス文を収録しています。 [公式モデルカード](https://huggingface.co/alibabasglab/MossFormer2_SS_16K) · [コードライセンス](https://github.com/modelscope/ClearerVoice-Studio/blob/6b3774dc79c46ae8bed2a4fa5f706f0ac8c75c61/LICENSE) · [NOTICE](NOTICE)
