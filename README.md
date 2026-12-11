# AI Studio

ローカル GPU やクラウドの AI モデルを試す Web アプリです。Rust の管理 API が推論コンテナの起動・停止とモデルの保存を担当します。

## 起動

1. 試したい機能をセットアップします。 [音声認識](apps/asr/README.md) · [音声合成](apps/tts/README.md) · [音声変換](apps/vc/README.md) · [翻訳](apps/translation/README.md) · [音声強調](apps/se/README.md) · [音声分離](apps/ss/README.md) · [OCR](apps/ocr/README.md) · [画像生成](apps/image/README.md) · [動画生成](apps/video/README.md) · [音楽生成](apps/music/README.md) · [VAD](apps/vad/README.md) · [VAP](apps/vap/README.md) · [話者ダイアライゼーション](apps/diarization/README.md) · [埋め込み](apps/embedding/README.md) · [Decision](apps/decision/README.md) · [フルデュプレックス](apps/full-duplex/README.md) · [LLM](apps/llm/README.md)
2. `apps/api` から管理 API を起動します。

   ```sh
   rustup update stable
   cargo run --locked
   ```

3. 別のターミナルで `apps/web` から Web を起動します。

   ```sh
   bun install --frozen-lockfile
   bun run dev
   ```

4. [AI Studio](http://127.0.0.1:5189/) を開きます。

アプリはループバックで待ち受けます。ローカル設定、ダウンロード済みモデル、ビルド出力は Git 管理外です。

## モデルのライセンス

[ローカルモデル、推論実装、クラウド API のライセンス一覧](MODEL-LICENSES.md)

## エージェント

`codex` CLI を API の実行環境にインストールします。`apps/api/.env.sample` を同じ場所の `.env` にコピーし、`OPENAI_API_KEY` を設定して API を起動します。`codex` が `PATH` にない場合は `STUDIO_CODEX_BIN` に実行ファイルの絶対パスを設定します。

右上からチャットを開くと、入力の相談、マイクでの文字入力、試験用 WAV や画像の作成ができます。開いているデモの入力欄・ボタン・結果を読み取り、依頼に応じて入力や実行を行います。WAV の作成には Docker を使います。エージェントの会話、画像生成、音声入力には設定した API キーを使います。

## Tailscale 経由で開く

サーバーで `tailscale serve --bg --https=5190 http://127.0.0.1:5189` を実行します。API と Web を起動する両方のターミナルで、表示された HTTPS URL をポート番号付き、末尾の `/` なしで `STUDIO_TAILSCALE_ORIGIN` に設定します。スマホで同じ tailnet に接続し、その URL をブラウザで開きます。HTTPS でマイクとカメラを使えます。

アクセスできる利用者は tailnet のポリシーで管理します。利用者はモデル管理や設定済みのクラウド API も操作できるため、信頼できる利用者にアクセスを限ってください。

[Apache License 2.0](LICENSE)
