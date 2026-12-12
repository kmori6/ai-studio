# OCR

画像や PDF から本文・表・数式を読み取り、結果を Markdown でコピーできます。

## ローカル

- 読み取り [PaddleOCR-VL-1.8 (Apache-2.0)](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8)
- レイアウト検出 [PP-DocLayoutV4 (Apache-2.0)](https://huggingface.co/PaddlePaddle/PP-DocLayoutV4_safetensors)

リポジトリのルートで次を実行します。

```sh
docker compose build ocr
```
