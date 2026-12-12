# Decision

テキスト・画像・音声について質問し、判定結果と確率を確認できます。

## ローカル

- モデル [Smaug-Decisions (Apache-2.0)](https://huggingface.co/abacusai/Smaug-Decisions)

リポジトリのルートで次を実行します。

```sh
docker compose build decision
```

## クラウド

- [OpenAI Decisions API](https://developers.openai.com/ja-JP/api/docs/guides/decisions)（GPT-6 Luna）

リポジトリのルートで次を実行します。

```sh
docker compose build decision-cloud
cp -n apps/decision/.env.sample apps/decision/.env
chmod 600 apps/decision/.env
```

`apps/decision/.env` に `OPENAI_API_KEY` を設定します。
