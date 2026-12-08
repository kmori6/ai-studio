# 音声合成

日本語の文章を Irodori-TTS-v5-Small で読み上げ、WAV で再生・保存できます。 [モデルカード](https://huggingface.co/Aratako/Irodori-TTS-v5-Small)

- 声質は文章または参照音声で指定し、話し方は別の欄で指定します。本文には `[pause]` や `<whisper>…</whisper>` などの演出タグを入れられます。
- 元音声とその文字起こしを添付すると、本文に入力した続きを生成します。通常の合成は最大60秒です。
- 参照音声は4ファイル・合計120秒、続きの元音声は60秒までです。添付音声の合計は32 MBまでです。

## 起動

リポジトリのルートで `docker compose build tts` を実行し、[起動手順](../../README.md)に沿って「音声合成」を開きます。NVIDIA GPU と NVIDIA Container Toolkit が必要です。

管理 API はモデル、トークナイザー、コーデックの SHA-256 を検証し、`apps/tts/models/irodori-tts-v5-small/` に保存します。初回は約5.2 GBを取得します。「モデル管理」から事前ダウンロード、GPU の解放、削除ができます。

## ライセンス

Irodori-TTS v5 のコードと重みは MIT、Semantic DACVAE の重みは MIT 表記で、元の Meta DACVAE は Apache-2.0 です。モデルカードの条件に従って商用利用できます。声の再現には本人の明示的な同意が必要です。 [Irodori-TTS のコードライセンス](https://github.com/Aratako/Irodori-TTS/blob/2cb61fbec0594815809cb59ed01487b1c7157060/LICENSE) · [モデルの条件](https://huggingface.co/Aratako/Irodori-TTS-v5-Small#license--ethical-restrictions) · [Semantic DACVAE](https://huggingface.co/Aratako/Semantic-DACVAE-Japanese-32dim) · [Meta DACVAE](https://huggingface.co/facebook/dacvae-watermarked)
