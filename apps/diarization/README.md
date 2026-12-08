# 話者ダイアライゼーション

NVIDIA Nemotron 3 Diarization をローカル GPU で実行し、1つの録音で最大8人の発話区間を表示します。話者番号は録音ごとに割り当てられます。同時に話した区間は複数の帯に表示されます。

Linux x86-64、Docker Compose、CUDA 13.2 対応の NVIDIA GPU ドライバーと NVIDIA Container Toolkit が必要です。リポジトリルートでイメージをビルドし、[起動手順](../../README.md)に沿って AI Studio を起動します。

```sh
docker compose build diarization
```

- **オフライン**では、32 MB・10 分以下のファイルを選ぶか、マイクで録音して解析します。話者の帯をクリックすると、その区間から再生できます。
- **リアルタイム**では、マイクの波形と現在の話者を表示します。1.04 秒、0.64 秒、0.32 秒の入力バッファから選べます。実際の表示までには推論時間も加わります。

初回の解析時、または「モデル管理」から、公式の safetensors 版を約397 MB取得します。管理 API は固定リビジョンと SHA-256 で検証し、`apps/diarization/models/` に保存します。保存先は管理 API の `STUDIO_DIARIZATION_MODEL_DIR` で変更できます。 [モデルカード](https://huggingface.co/nvidia/Nemotron-3-Diarization) · [Transformers の実行仕様](https://huggingface.co/docs/transformers/en/model_doc/nemotron3_diarization)
