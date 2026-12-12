# 話者ダイアライゼーション

音声ファイルやマイク入力から、誰がいつ話しているかを表示します。マイクではリアルタイムに確認できます。

## ローカル

- モデル [NVIDIA Nemotron 3 Diarization (OpenMDW-1.1)](https://huggingface.co/nvidia/Nemotron-3-Diarization)
- 推論実装 [Transformers (Apache-2.0)](https://huggingface.co/docs/transformers/en/model_doc/nemotron3_diarization)

リポジトリのルートで次を実行します。

```sh
docker compose build diarization
```
