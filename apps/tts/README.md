# 音声合成

日本語の文章を Irodori-TTS-v4.1-Small で読み上げ、WAV で再生・保存できます。声や話し方を文章で指定したり、利用許可のある参照音声を使って声質を指定したりできます。参照音声は 4 ファイル、合計 120 秒・32 MB までです。 [モデルカード](https://huggingface.co/Aratako/Irodori-TTS-v4.1-Small)

リポジトリのルートで `docker compose build tts` を実行し、[起動手順](../../README.md)に沿って AI Studio の「音声合成」を開きます。NVIDIA GPU と NVIDIA Container Toolkit が必要です。

管理 API はモデル、トークナイザー、[Semantic DACVAE コーデック](https://huggingface.co/Aratako/Semantic-DACVAE-Japanese-32dim) を検証して `apps/tts/models/` に保存します。初回は約 3.5 GB を取得します。「モデル管理」から事前のダウンロード、GPU の解放、削除ができます。

イメージには電子透かし用の SilentCipher を含めています。合成結果に透かしの有無を表示します。 [SilentCipher](https://github.com/sony/silentcipher)
