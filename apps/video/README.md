# 動画生成

文章と任意の参照画像から MP4 を生成できます。ローカルでは無音、クラウドでは音声付きの動画を生成します。

## ローカル

- モデル [Wan2.2-TI2V-5B (Apache-2.0)](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B-Diffusers/tree/b8fff7315c768468a5333511427288870b2e9635)
- 推論実装 [Diffusers (Apache-2.0)](https://huggingface.co/docs/diffusers/en/api/pipelines/wan)
- MP4 エンコード [PyAV (BSD-3-Clause)](https://github.com/PyAV-Org/PyAV/blob/v19.0.2/LICENSE.txt)

リポジトリのルートで次を実行します。

```sh
docker compose build video-generation
```

## クラウド

- [Gemini Omni 1.2 Flash](https://ai.google.dev/gemini-api/docs/omni)

リポジトリのルートで次を実行します。

```sh
docker compose build video-generation-cloud
cp -n apps/video/.env.sample apps/video/.env
chmod 600 apps/video/.env
```

`apps/video/.env` に `GEMINI_API_KEY` を設定します。
