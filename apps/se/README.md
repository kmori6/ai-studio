# 音声強調

## オフライン

NVIDIA NemotronLabs RE-USE を使い、録音の雑音、残響、音割れなどを補正します。Linux x86-64、Docker Compose、Vulkan 対応の NVIDIA ドライバーと NVIDIA Container Toolkit が必要です。

リポジトリルートでイメージをビルドし、[起動手順](../../README.md)に沿って AI Studio を開きます。

```sh
docker compose build speech-enhancement
```

「音声強調」で音声ファイルを添付するかマイクで録音し、「音声を強調する」を押します。音声は 60 秒・32 MB までで、処理結果はモノラルです。重なった発話では主話者を残す傾向があります。出力サンプルレートを元より高く設定すると、電話音声などの高域補完を試せます。

処理前・処理後の切り替えでは再生位置を引き継ぎます。「再生音量をそろえる」を有効にすると、プレビューの RMS レベルをそろえます。保存する WAV には比較用の音量調整を適用しません。

初回の実行時、または「モデル管理」から F32 GGUF（約 39 MB）を取得します。モデルは固定リビジョンと SHA-256 を確認して `apps/se/models/` に保存します。保存先は管理 API の `STUDIO_SPEECH_ENHANCEMENT_MODEL_DIR` で変更できます。 [モデルと OpenMDW 1.1 ライセンス](https://huggingface.co/nvidia/NVIDIA-NemotronLabs-RE-USE) · [GGUF 変換](https://huggingface.co/sakasegawa/NVIDIA-NemotronLabs-RE-USE-GGUF/tree/117011d06bba5522006f5fcfeadfdb714b58b236) · [speech.cpp v0.12.0](https://github.com/nyosegawa/speech.cpp/releases/tag/v0.12.0)

## ストリーミング

初回は `apps/web` で依存関係をインストールしたあと、公式 GigaEdge Enhance Web SDK をセットアップします。`unzip` と `tar` が必要です。

```sh
bun run setup:gigaedge
```

セットアップ時に公式リリースの SHA-256 を検証します。SDK、モデル、付属のライセンス表示は `apps/web/public/gigaedge/` に展開します。このディレクトリは Git 管理外です。 [GigaEdge Enhance の MIT ライセンス](https://github.com/salute-developers/giga-edge-enhance/blob/v1.0.0/LICENSE.txt)

「音声強調」の「ストリーミング」を開き、マイクで開始するか音声ファイルを再生します。ブラウザの CPU で処理するので、Docker や GPU は不要です。マイクは localhost または HTTPS で使えます。1回の処理は60秒までです。

48 kHz の標準・ハイブリッド、通話帯域向けの 8 kHz 軽量モデルを選べます。処理中は前後の波形を表示し、必要に応じて処理音をモニターできます。停止後は聴き比べと 48 kHz モノラル WAV の保存ができます。 [GigaEdge Enhance Web SDK](https://github.com/salute-developers/giga-edge-enhance/releases/tag/v1.0.0)
