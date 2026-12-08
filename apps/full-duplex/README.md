# フルデュプレックス

AI Studio の「フルデュプレックス」でモデルを選び、「通話を開始」を押してマイクを許可します。通話中はマイク入力とモデルの音声出力が同時に流れます。

## Haru-4B（ローカル）

リポジトリのルートで `docker compose build full-duplex` を実行します。NVIDIA GPU と NVIDIA Container Toolkit が必要です。VRAM は約 12 GB が目安です。

モデルは「モデル管理」からダウンロードできます。約 10.6 GB が `apps/full-duplex/models/` に保存されます。通話を始めると AI Studio が Haru を起動します。通話終了後は「モデル管理」で GPU を解放でき、別のローカル機能を使うときにも自動で切り替わります。

話し方、先に誰が話すか、モデルが使う参照音声を設定できます。参照音声を設定する場合は使用権のある一人分の音声（3 秒〜3 分、12 MB 以下）を選ぶか、画面で録音します。通話ではモデルの発話をテキストで表示します。[Haru-4B](https://huggingface.co/higurashi-ai/Haru-4B)

## GPT-Live-1.1（クラウド）

リポジトリのルートで次を実行します。

```sh
docker compose build full-duplex-cloud
cp -n apps/full-duplex/.env.sample apps/full-duplex/.env
chmod 600 apps/full-duplex/.env
```

`apps/full-duplex/.env` の `OPENAI_API_KEY` に、GPT-Live を利用できる OpenAI プロジェクトのキーを設定します。キーを読むのはクラウド接続用コンテナです。通話音声はブラウザから WebRTC で OpenAI に送信され、通話時間に応じて利用料が発生します。会話の指示と声を設定でき、通話では双方の発話をテキストで表示します。[GPT-Live-1.1](https://developers.openai.com/api/docs/models/gpt-live-1.1)
