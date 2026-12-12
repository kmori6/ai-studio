# 音声変換

音声ファイルやマイク入力の声質を参照音声に近づけます。参照には本人が使用に同意した声を指定してください。

## ローカル

- モデル [MeanVC2 (Apache-2.0)](https://huggingface.co/ASLP-lab/MeanVC2)
- 話者エンコーダー [Microsoft UniSpeech の WavLM-Large + ECAPA-TDNN (CC BY-SA 3.0)](https://github.com/microsoft/UniSpeech/blob/6112826ac13a4327f4c9a7afa2a505e35b763514/downstreams/speaker_verification/README.md)

リポジトリのルートで次を実行します。

```sh
docker compose build voice-conversion
```
