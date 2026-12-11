# 音声合成

ローカルとクラウドで文章を読み上げ、声や話し方を指定して再生・保存できます。

## ローカル

- モデル [Irodori-TTS-v5-Small (MIT)](https://huggingface.co/Aratako/Irodori-TTS-v5-Small)
- 推論実装 [Irodori-TTS (MIT)](https://github.com/Aratako/Irodori-TTS/blob/2cb61fbec0594815809cb59ed01487b1c7157060/LICENSE)
- コーデック [Semantic DACVAE の重み (MIT)](https://huggingface.co/Aratako/Semantic-DACVAE-Japanese-32dim) · [Meta DACVAE の実装 (Apache-2.0)](https://github.com/facebookresearch/dacvae/blob/414c20785fc3a28373073ea8ef7a1316eeeaca6e/LICENSE)

リポジトリのルートで次を実行します。

```sh
docker compose build tts
```

## クラウド

- [Gemini Text-to-Speech API](https://aistudio.google.com/docs/speech-generation)

リポジトリのルートで次を実行します。

```sh
docker compose build tts-cloud
cp -n apps/tts/.env.sample apps/tts/.env
chmod 600 apps/tts/.env
```

`apps/tts/.env` に `GEMINI_API_KEY` を設定します。
