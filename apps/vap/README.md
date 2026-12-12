# VAP

2人の音声を別々のチャンネルで入力し、現在の発話確率と次にどちらが話しそうかを確認できます。

## ローカル

- モデル [日本語 MC-VAP (MIT)](https://huggingface.co/maai-kyoto/vap_mc_jp_kyoto) · [CPC エンコーダー (MIT)](https://github.com/facebookresearch/CPC_audio)
- 推論実装 [MaAI (MIT)](https://maai-kyoto.github.io/MaAI/api/models/vap/)

リポジトリのルートで次を実行します。

```sh
docker compose build vap
```
