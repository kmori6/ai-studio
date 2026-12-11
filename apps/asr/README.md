# 音声認識

ローカルとクラウドでマイクや音声ファイルを文字起こしできます。ストリーミングでは途中結果を表示します。

## ローカル

- モデル [NVIDIA Nemotron 3.5 ASR Streaming 0.6B (OpenMDW-1.1)](https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b)
- 推論実装 [NeMo-Speech.cpp (Apache-2.0)](https://github.com/NVIDIA/NeMo-Speech.cpp)

リポジトリのルートで次を実行します。

```sh
docker compose build asr
```

## クラウド

- 一括文字起こし [GPT-Transcribe](https://developers.openai.com/api/docs/models/gpt-transcribe)
- ストリーミング [GPT-Live-Transcribe](https://developers.openai.com/api/docs/models/gpt-live-transcribe)

リポジトリのルートで次を実行します。

```sh
docker compose build asr-cloud
cp -n apps/asr/.env.sample apps/asr/.env
chmod 600 apps/asr/.env
```

`apps/asr/.env` に `OPENAI_API_KEY` を設定します。
