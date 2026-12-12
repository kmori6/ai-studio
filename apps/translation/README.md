# 翻訳

テキストや音声を翻訳できます。クラウドではマイクや音声ファイルをストリーミングし、訳文と翻訳音声を受け取れます。

## ローカル

- 音声の英訳 [Whisper large-v3 (Apache-2.0)](https://huggingface.co/openai/whisper-large-v3)
- テキストの翻訳 [Hy-MT3-1.8B (Apache-2.0)](https://huggingface.co/tencent/Hy-MT3-1.8B)

リポジトリのルートで次を実行します。

```sh
docker compose build translation
```

## クラウド

- [OpenAI Realtime Translate API](https://developers.openai.com/ja-JP/api/docs/models/gpt-realtime-translate)

リポジトリのルートで次を実行します。

```sh
docker compose build translation-cloud
cp -n apps/translation/.env.sample apps/translation/.env
chmod 600 apps/translation/.env
```

`apps/translation/.env` に `OPENAI_API_KEY` を設定します。
