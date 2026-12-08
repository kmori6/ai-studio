# OCR

PaddleOCR-VL-1.8 と PP-DocLayoutV4 で、画像や PDF の本文・表・数式をローカルで読み取ります。結果と原本上の領域を照らし合わせ、Markdown をコピーできます。PDF は指定したページを読み取ります。PNG、JPEG、WebP、PDF を20 MBまで受け付けます。

Linux x86-64、Docker Compose、CUDA 13.2 対応の NVIDIA GPU ドライバーと NVIDIA Container Toolkit が必要です。推論には PaddleOCR の Transformers バックエンドを使います。リポジトリルートでイメージをビルドします。

```sh
docker compose build ocr
```

[起動手順](../../README.md)に沿って AI Studio を起動し、「OCR」を開きます。モデルは初回の読み取りに合わせて取得するか、「モデル管理」から先に取得できます。固定リビジョンからのダウンロード後に SHA-256 を検証し、約2.1 GBを `apps/ocr/models/` に保存します。保存先は管理 API の環境変数 `STUDIO_OCR_MODEL_DIR` で変更できます。

画像と PDF ページは長辺2,400ピクセル以内で処理します。 [PaddleOCR-VL-1.8](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8) · [PP-DocLayoutV4](https://huggingface.co/PaddlePaddle/PP-DocLayoutV4_safetensors)
