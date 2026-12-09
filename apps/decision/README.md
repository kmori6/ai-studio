# Decision

ローカルの Smaug-Decisions は、テキスト、画像1枚、または音声クリップ1本について、質問1件を判定します。音声は録音、画像はカメラ撮影でも入力できます。 [モデルカード](https://huggingface.co/abacusai/Smaug-Decisions)

| 回答形式 | 結果 |
| --- | --- |
| Yes / No | どちらか1つと、それぞれの確率 |
| 1つ選ぶ | 2〜20件の候補から1つと、合計が約100%になる確率 |
| 複数選ぶ | 2〜20件の候補それぞれの該当確率。50%以上の候補を選択として表示 |

候補には説明を付けられます。判定ルールと背景情報も任意で指定できます。添付は20 MB以下です。音声は16 kHz・モノラルに変換し、30秒を超える場合は最後の30秒を使います。画像はモデル既定の560ソフトトークンで処理します。モデルカードの言語表記は英語です。

## セットアップ

Linux x86-64、Docker Compose、CUDA 13.2 対応の NVIDIA GPU ドライバーと NVIDIA Container Toolkit が必要です。リポジトリルートでビルドします。

```sh
docker compose build decision
```

[起動手順](../../README.md)に沿って AI Studio の管理 API と Web を起動し、「Decision」を開きます。「モデル管理」から事前に取得・起動・GPU 解放・削除ができます。初回判定時にも必要に応じて取得します。取得量は約17.3 GBです。BF16 の重みを使い、約5.6 GBの層別埋め込みテーブルを CPU 側に置きます。

既定の保存先は `apps/decision/models/smaug-decisions/` です。管理 API 起動時の `STUDIO_DECISION_MODEL_DIR` で変更できます。相対パスの基準はリポジトリルートです。推論サービスは SHA-256 を検証した固定版の重み・判定用コード・ライセンスを読み取ります。モデルと付属の判定用コードは Apache-2.0 です。 [固定リビジョン](https://huggingface.co/abacusai/Smaug-Decisions/tree/659438c0ed99ef5736cd09f01efcd476d6baab30) · [ライセンス](https://huggingface.co/abacusai/Smaug-Decisions/blob/659438c0ed99ef5736cd09f01efcd476d6baab30/LICENSE)

## サンプルの出典

「この例を実行」の入力文・質問・選択肢は AI Studio 用に作成しています。音声は合成した木の打音、画像はプログラムで描画した図形の見本板です。リポジトリルートから `python3 apps/decision/tools/generate_examples.py` で再生成できます。

## クラウド

「クラウド」では OpenAI Decisions API と GPT-6 Luna を使い、テキスト・JSON・画像について真偽の確率、単一選択、段階評価を試せます。結果画面で確率の内訳とレスポンス JSON を確認できます。

リポジトリルートで `apps/decision/.env.sample` を `apps/decision/.env` にコピーし、`OPENAI_API_KEY` を設定してからビルドします。

```sh
docker compose build decision-cloud
```

入力と質問は OpenAI に送信されます。 [Decisions API](https://developers.openai.com/ja-JP/api/docs/guides/decisions)
