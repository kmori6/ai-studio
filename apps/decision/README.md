# Decision

LiquidAI d1-Omni-2B で、テキスト・音声・画像から分類、情報抽出、位置検出を試せます。録音やカメラ撮影にも対応します。 [モデルカード](https://huggingface.co/LiquidAI/d1-Omni-2B)

## セットアップ

Linux x86-64、Docker Compose、CUDA 13.2 対応の NVIDIA GPU ドライバーと NVIDIA Container Toolkit が必要です。リポジトリルートでイメージをビルドします。

```sh
docker compose build decision
```

[起動手順](../../README.md)に沿って AI Studio を起動し、「Decision」を開きます。「この例を実行」で、Yes / No、単一・複数選択、段階評価、文字列・数値・日付の抽出、数値推定、単一・複数の位置検出を試せます。添付ファイルは20 MB以下です。

モデルは固定リビジョンから取得し、各ファイルの SHA-256 を検証して `apps/decision/models/d1-omni-2b/` に保存します。「モデル管理」から事前に取得、起動、GPU 解放、削除を行えます。判定時にも必要に応じてモデルを取得します。重みは約4.33 GBです。

保存先を変えるには管理 API 起動時に `STUDIO_DECISION_MODEL_DIR` を設定します。相対パスの基準はリポジトリルートです。推論コンテナは検証済みのモデルと付属コードを読み取り専用で参照し、同梱の Python コードを実行します。 [固定リビジョン](https://huggingface.co/LiquidAI/d1-Omni-2B/tree/a0b7ef8eb06a45718a171cf08ac774a5d34432b8) · [LFM Open License v1.0](https://huggingface.co/LiquidAI/d1-Omni-2B/blob/main/LICENSE)

## サンプルの出典

「この例を実行」の入力文・質問・選択肢は AI Studio 用に作成しています。音声は合成した4回の木の打音、画像はプログラムで描画した図形の見本板です。リポジトリのルートから `python3 apps/decision/tools/generate_examples.py` で再生成できます。

## クラウド

「クラウド」では OpenAI Decisions API と GPT-6 Luna を使い、テキスト・JSON・画像について真偽の確率、単一選択、段階評価を試せます。結果画面で確率の内訳とレスポンス JSON を確認できます。

リポジトリルートで `apps/decision/.env.sample` を `apps/decision/.env` にコピーし、`OPENAI_API_KEY` を設定してからビルドします。

```sh
docker compose build decision-cloud
```

入力と質問は OpenAI に送信されます。 [Decisions API](https://developers.openai.com/ja-JP/api/docs/guides/decisions)
