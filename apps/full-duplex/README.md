# フルデュプレックス

ローカルとクラウドで、マイクで話しながらモデルの返答を聞ける音声通話を試せます。

## ローカル

- モデル [Haru-4B (Apache-2.0)](https://huggingface.co/higurashi-ai/Haru-4B)

リポジトリのルートで次を実行します。

```sh
docker compose build full-duplex
```

## クラウド

- [OpenAI Live API](https://developers.openai.com/api/docs/models/gpt-live-1.1)

リポジトリのルートで次を実行します。

```sh
docker compose build full-duplex-cloud
cp -n apps/full-duplex/.env.sample apps/full-duplex/.env
chmod 600 apps/full-duplex/.env
```

`apps/full-duplex/.env` に `OPENAI_API_KEY` を設定します。
