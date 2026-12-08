# 音声変換

MeanVC2 をローカルの NVIDIA GPU で動かし、入力音声の声質を参照音声に近づけます。参照には本人が使用に同意した声を指定してください。公式論文の音質評価は中国語（普通話）です。

## 起動

リポジトリのルートで `docker compose build voice-conversion` を実行し、[音声変換ページ](http://127.0.0.1:5189/voice-conversion) を開きます。初回はモデル管理から約 2 GB の重みを取得できます。管理 API はファイルの SHA-256 を検証し、`apps/vc/models/meanvc2/` に保存します。

- オフラインでは、音声ファイルか録音をまとめて変換し、入力と結果を再生できます。
- ストリーミングでは、マイクで話すかファイルを実時間で流し、変換音をモニターできます。停止後は WAV を保存できます。
- 参照音声は 1〜10 秒、入力音声は 0.5〜60 秒です。品質優先と低遅延は、それぞれ公式の 120 ms と 40 ms のプリセットを使います。この値はモデルのチャンク長です。

## ライセンス

[MeanVC2 のコード](https://github.com/ASLP-lab/MeanVC2/blob/13acf84c1bf135ea5edad9c245b345289b06b33e/README.md#-license--disclaimer) と [公式の重み](https://huggingface.co/ASLP-lab/MeanVC2) は Apache-2.0 表記です。Docker のビルド時に固定リビジョンの公式ランタイムと README を取得します。

WavLM-Large の設定は [MIT ライセンスの WavLM](https://github.com/microsoft/unilm/tree/master/wavlm) に由来します。著作権表示とライセンス文は [NOTICE](NOTICE) に記載しています。推論に使う [Microsoft UniSpeech の話者エンコーダー](https://github.com/microsoft/UniSpeech/blob/main/downstreams/speaker_verification/README.md) は [CC BY-SA 3.0](https://github.com/microsoft/UniSpeech/blob/main/LICENSE) です。管理 API は元の重みと同じ SHA-256 の [ミラー](https://huggingface.co/bezzam/wavlm_large_finetune_seed_tts_eval) から取得します。話者エンコーダーを再配布する場合は出典と許諾を表示し、改変版の配布には継承条件が適用されます。
