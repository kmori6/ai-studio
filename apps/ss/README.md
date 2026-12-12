# 音声分離

音声ファイルやマイク録音から、重なった2人の声を分けて再生・保存できます。

## ローカル

- モデル [MossFormer2_SS_16K (Apache-2.0)](https://huggingface.co/alibabasglab/MossFormer2_SS_16K)
- 推論実装 [ClearerVoice-Studio (Apache-2.0)](https://github.com/modelscope/ClearerVoice-Studio/blob/6b3774dc79c46ae8bed2a4fa5f706f0ac8c75c61/LICENSE) · [著作権表示とライセンス](NOTICE)

リポジトリのルートで次を実行します。

```sh
docker compose build speech-separation
```
