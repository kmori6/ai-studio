# 画像生成

ローカルとクラウドで、文章から画像を生成して PNG で保存できます。

## ローカル

- モデル [Ming-Image-0.2-Design INT8 / W4A8 (MIT)](https://huggingface.co/Comfy-Org/Ming-Image)
- 推論実装 [ComfyUI (GPL-3.0)](https://github.com/Comfy-Org/ComfyUI)

リポジトリのルートで次を実行します。

```sh
docker compose build image-generation
```

## クラウド

- [OpenAI Images API](https://developers.openai.com/api/docs/guides/image-generation)

リポジトリのルートで次を実行します。

```sh
docker compose build image-generation-cloud
cp -n apps/image/.env.sample apps/image/.env
chmod 600 apps/image/.env
```

`apps/image/.env` に `OPENAI_API_KEY` を設定します。
