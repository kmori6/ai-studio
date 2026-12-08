# 音声認識

NVIDIA Nemotron 3.5 ASR 0.6B で音声をローカル処理します。 [モデルカード](https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b)

## セットアップ

Linux x86-64、Docker Engine 28 以上と Docker Compose、NVIDIA GPU と NVIDIA Container Toolkit が必要です。リポジトリルートでイメージをビルドします。 [Docker の GPU 設定](https://docs.docker.com/compose/how-tos/gpu-support/)

```sh
docker compose build asr
```

[起動手順](../../README.md)に沿って AI Studio を起動し、「音声認識」を開きます。マイクとファイルは両モードで使えます。ストリーミングは途中結果を表示し、オフラインは5分以内の音声をまとめて認識します。対応ファイル形式はブラウザによって異なります。

## モデル管理

API は公式の Q8 GGUF（742 MB）をダウンロードし、SHA-256 を検証して `apps/asr/models/` に保存します。「モデル管理」からダウンロード、起動、GPU 解放、削除を操作できます。GPU を解放してもモデルはディスクに残ります。

保存先を変える場合は API 起動時に `STUDIO_MODEL_DIR` を設定します。相対パスはリポジトリルートが基準です。推論コンテナはモデルを読み取り専用で参照します。API 停止後はルートで `docker compose stop asr` を実行できます。

NeMo-Speech.cpp と CUDA はイメージのビルド時に取得します。モデルの利用には OpenMDW-1.1 が適用されます。 [NeMo-Speech.cpp のライセンス](https://github.com/NVIDIA/NeMo-Speech.cpp/blob/v0.3.1/LICENSE) · [モデルの利用条件](https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b#licenseterms-of-use)

## クラウド

「クラウド」では、GPT-Transcribe で録音・ファイルを一括文字起こしし、GPT-Live-Transcribe でマイク・ファイルの途中結果を表示します。「認識設定」では文脈、キーワード、言語を指定できます。ストリーミングでは認識の遅延も調整できます。

リポジトリルートで `apps/asr/.env.sample` を `apps/asr/.env` にコピーし、`OPENAI_API_KEY` を設定してからビルドします。

```sh
docker compose build asr-cloud
```

音声と認識設定は OpenAI に送信されます。一括モードのファイルは25 MBまでです。 [GPT-Transcribe](https://developers.openai.com/api/docs/models/gpt-transcribe) · [GPT-Live-Transcribe](https://developers.openai.com/api/docs/models/gpt-live-transcribe)
