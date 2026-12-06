# AI Studio

ローカル GPU やクラウドの AI モデルを試す Web アプリです。Rust の管理 API が推論コンテナの起動・停止とモデルの保存を担当します。

## 起動

1. 試したい機能をセットアップします。 [音声認識](apps/asr/README.md) · [音声合成](apps/tts/README.md) · [翻訳](apps/translation/README.md) · [OCR](apps/ocr/README.md) · [VAD](apps/vad/README.md) · [VAP](apps/vap/README.md) · [話者ダイアライゼーション](apps/diarization/README.md) · [埋め込み](apps/embedding/README.md) · [Decision](apps/decision/README.md) · [フルデュプレックス](apps/full-duplex/README.md) · [LLM](apps/llm/README.md)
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

[Apache License 2.0](LICENSE)
