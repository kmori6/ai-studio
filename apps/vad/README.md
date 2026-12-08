# VAD

AI Studio の「VAD」で音声ファイルの発話区間を波形上で確認したり、マイクの発話状態をリアルタイムの波形と一緒に確認したりできます。発話区間を選ぶと、プレーヤーがその区間の開始位置に移動します。音声ファイルは 32 MB 以下、10 分以内です。

リポジトリのルートで `docker compose build vad` を実行します。管理 API が解析時にコンテナを起動します。Silero VAD v6.3 の ONNX モデルはイメージに含まれ、CPU で動作します。音声はローカルで処理します。[Silero VAD v6.3](https://github.com/snakers4/silero-vad/releases/tag/v6.3)
