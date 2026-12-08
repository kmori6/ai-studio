# VAP

二人の発話を別々のチャンネルで入力し、現在の発話確率と次の発話を試せます。ステレオファイルは左が話者 1、右が話者 2 です。マイクを使う場合は話者ごとに入力を選べます。モノラルファイルやマイク一台では、話者 2 を無音として扱います。ファイルは 32 MB 以下、2 分以内です。

ルートで `docker compose build vap` を実行し、[VAP ページ](http://127.0.0.1:5189/vap)を開きます。管理 API が利用時にコンテナを起動します。[日本語 MC-VAP](https://huggingface.co/maai-kyoto/vap_mc_jp_kyoto) の 10 Hz・文脈 20 秒版と [Libri-Light の CPC エンコーダー](https://github.com/facebookresearch/libri-light/tree/main/eval#pre-computed-checkpoints) をビルド時に取得します。解析はローカルの CPU で行います。

## 出力

| 出力 | 表示内容 |
| --- | --- |
| `vad` | 話者ごとの現在の発話確率 |
| `p_now` / `p_future` | 0〜0.6 秒先と 0.6〜2 秒先にどちらが話すかの相対確率 |
| `p_bins` | 4 つの時間帯での話者ごとの発話確率 |
| `p_bins_now` / `p_bins_future` | 直後と少し先について、該当する二つのビンを話者ごとに平均した値 |

[MaAI の VAP 出力仕様](https://maai-kyoto.github.io/MaAI/api/models/vap/)
