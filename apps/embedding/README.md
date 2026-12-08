# 埋め込み

EmbeddingGemma 2（Apache License 2.0）をローカル GPU で実行します。テキスト、画像、音声、動画を単独でも、組み合わせても埋め込めます。

Linux x86-64、Docker Compose、CUDA 13.2 対応の NVIDIA GPU ドライバーと NVIDIA Container Toolkit が必要です。リポジトリルートでイメージをビルドし、[起動手順](../../README.md)に沿って AI Studio を起動します。

```sh
docker compose build embedding
```

- **ベクトル生成**では、用途と次元数（128・256・512・768）を選び、ベクトルを確認して JSON をコピーできます。
- **類似度比較**では、2つの入力を同じ次元数で埋め込み、コサイン類似度（−1〜1）を確認できます。生成済みのベクトルも A または B に使えます。
- **類似検索**では、この画面に追加した候補をクエリとのコサイン類似度順に表示します。検索には768次元を使い、候補はページを開いている間だけ保持します。

ファイルは各32 MB・合計64 MB、音声と動画は各60秒までです。動画は映像から最大16フレームを抽出します。動画の音声も使いたい場合は、音声ファイルとして添付します。テキストとメディアは8,192トークンの入力枠を共有します。

初回の実行時、または「モデル管理」から約1.53 GBを取得します。管理 API は固定リビジョンと SHA-256 で検証し、`apps/embedding/models/` に保存します。保存先は管理 API の `STUDIO_EMBEDDING_MODEL_DIR` で変更できます。 [モデルカード](https://huggingface.co/google/embeddinggemma-2) · [Transformers の実行仕様](https://huggingface.co/docs/transformers/en/model_doc/embedding_gemma2)
