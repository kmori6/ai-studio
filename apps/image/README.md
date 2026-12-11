# 画像生成

「OCR」の下の「画像生成」で、文章から画像を生成して PNG で保存できます。

## ローカル

```sh
docker compose build image-generation
```

NVIDIA GPU と NVIDIA Container Toolkit が必要です。Ming-Image-0.2-Design の生成モデル（INT8）、テキストエンコーダー（W4A8）、VAE の合計は約19.2 GBです。「モデル管理」から事前に取得できます。管理 API は固定リビジョンの SHA-256 を検証し、`apps/image/models/` に保存します。保存先は `STUDIO_IMAGE_MODEL_DIR` で変更できます。標準設定は 1024 × 1024、12ステップです。

Ming-Image の公式重みと Comfy-Org の量子化版は MIT です。推論設定は Comfy Org の公開ワークフローを参照しています。 [Ming-Image](https://huggingface.co/inclusionAI/Ming-Image-0.2-Design#license) · [量子化版](https://huggingface.co/Comfy-Org/Ming-Image) · [参照ワークフロー](https://github.com/Comfy-Org/workflow_templates/blob/bd764feff8ad86939f79d50631c2c77e6dab61b0/templates/image_ming_image_01_design_t2i.json) · [著作権表示とライセンス](NOTICE)

ローカルコンテナは ComfyUI を内部の HTTP 推論サーバーとして起動します。コンテナには ComfyUI のソースとライセンス、Python パッケージのライセンス情報が入ります。 [ComfyUI（GPL-3.0）](https://github.com/Comfy-Org/ComfyUI/blob/5732bd4cd573ea2760cd7d1965acf80909e0945d/LICENSE) · [comfy-aimdo（GPL-3.0）](https://github.com/Comfy-Org/comfy-aimdo/blob/8d6077b58333d651ea46cef4ab880a8adb7ac9ce/LICENSE) · [comfy-kitchen（Apache-2.0）](https://github.com/Comfy-Org/comfy-kitchen/blob/6022b48b7e39fdd31f0124de268a8267af46d4e0/LICENSE) · [NVIDIA CUDA の利用条件](https://docs.nvidia.com/cuda/eula/index.html)

## クラウド

```sh
cp apps/image/.env.sample apps/image/.env
docker compose build image-generation-cloud
```

`apps/image/.env` の `OPENAI_API_KEY` を設定します。標準のモデル ID は `gpt-image-2.6-sunburst` です。モデル ID 欄で `gpt-image-2.6-flare` や Images API に対応する GPT Image モデルを指定できます。入力は OpenAI に送信され、API 利用料が発生します。 [Images API](https://developers.openai.com/api/docs/guides/image-generation)
