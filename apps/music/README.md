# 音楽生成

ローカルとクラウドで、曲の説明と任意の歌詞から音楽を生成し、再生・保存できます。

## ローカル

- モデル [ACE-Step 1.5 XL Turbo (MIT)](https://huggingface.co/ACE-Music/acestep-v15-xl-turbo-diffusers) · [付属 VAE (MIT)](https://huggingface.co/ACE-Music/ace-step-v1.5-1d-vae-stable-audio-format) · [Qwen3-Embedding-0.6B (Apache-2.0)](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B)
- 推論実装 [Diffusers (Apache-2.0)](https://github.com/huggingface/diffusers/blob/v0.43.0/LICENSE)

リポジトリのルートで次を実行します。

```sh
docker compose build music-generation
```

## クラウド

- [Gemini Music Generation API](https://ai.google.dev/gemini-api/docs/music-generation)

リポジトリのルートで次を実行します。

```sh
docker compose build music-generation-cloud
cp -n apps/music/.env.sample apps/music/.env
chmod 600 apps/music/.env
```

`apps/music/.env` に `GEMINI_API_KEY` を設定します。
