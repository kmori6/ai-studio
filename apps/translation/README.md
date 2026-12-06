# 翻訳

[起動手順](../../README.md)に沿って AI Studio を起動し、「翻訳」を開きます。

## ローカル

Linux x86-64、Docker Compose、CUDA 12.8 対応の NVIDIA GPU ドライバーと NVIDIA Container Toolkit が必要です。リポジトリルートでビルドします。

```sh
docker compose build translation
```

### 音声

Whisper large-v3 で録音やファイルを英語に翻訳します。原文と訳文を表示します。ファイルは5分・50 MBまでです。 [Whisper large-v3 · Apache 2.0](https://huggingface.co/openai/whisper-large-v3)

### テキスト

Hy-MT3-1.8B で入力テキストを翻訳します。翻訳先は102言語から選べます。原文は4,000文字までです。 [Hy-MT3-1.8B · Apache 2.0](https://huggingface.co/tencent/Hy-MT3-1.8B)

「モデル管理」から音声モデル（約3.1 GB）とテキストモデル（約3.6 GB）を個別に取得・削除できます。初回の翻訳時にも必要に応じて取得します。管理 API は固定リビジョンからの取得と SHA-256 の検証を行い、`apps/translation/models/` に保存します。保存先は音声が `STUDIO_TRANSLATION_MODEL_DIR`、テキストが `STUDIO_TEXT_TRANSLATION_MODEL_DIR` で変更できます。

## クラウド

マイクまたは音声ファイルを GPT-Realtime-Translate にストリーミングし、訳文と翻訳音声を受け取ります。翻訳完了後は音声を WAV で保存できます。入力音声は OpenAI に送信されます。ファイルは5分・50 MBまでです。

リポジトリルートで `apps/translation/.env.sample` を `apps/translation/.env` にコピーし、`OPENAI_API_KEY` を設定してからビルドします。

```sh
docker compose build translation-cloud
```

[GPT-Realtime-Translate](https://developers.openai.com/ja-JP/api/docs/models/gpt-realtime-translate)
