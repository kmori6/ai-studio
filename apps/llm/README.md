# LLM

AI Studio の「LLM」で実行先を選び、テキストで会話します。応答は逐次表示され、途中で停止できます。ローカルと OpenAI の会話履歴は画面内で別々に保持します。

## Qwen4-35B-A3B（ローカル）

リポジトリのルートで `docker compose build llm` を実行します。NVIDIA GPU と NVIDIA Container Toolkit が必要です。「モデル管理」からダウンロードするか、最初のメッセージを送ると、2分割の UD-IQ4_XS GGUF（約32 GB）が `apps/llm/models/` に保存されます。

「モデル管理」でダウンロードをキャンセルできます。取得済みの区間をディスクに残すため、「ダウンロードを再開」で続きから取得できます。

llama.cpp が空き VRAM に合わせて GPU と CPU に配置し、大きな埋め込みテーブルは必要な部分をディスクから読み込みます。ローカルのコンテキストは初期値 8,192 トークンです。変更する場合は管理 API を起動する環境で `STUDIO_LLM_CONTEXT` を設定します。モデルの起動・停止・削除は「モデル管理」から操作できます。[量子化モデル](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF/tree/main/UD-IQ4_XS)

初期値は Qwen 公式の Thinking 推奨値で、推論の深さは High、前ターンの推論の引き継ぎは有効です。Non-thinking の推奨値にも切り替えられます。最大出力トークンは任意で指定でき、入力と出力はローカルのコンテキスト容量に収まる必要があります。[Qwen 公式の推奨設定](https://huggingface.co/Qwen/Qwen4-35B-A3B#best-practices)

## OpenAI（クラウド）

リポジトリのルートで次を実行します。

```sh
docker compose build llm-cloud
cp -n apps/llm/.env.sample apps/llm/.env
chmod 600 apps/llm/.env
```

`apps/llm/.env` の `OPENAI_API_KEY` に OpenAI プロジェクトのキーを設定します。初期モデルは `gpt-6-luna` で、画面から Responses API 対応のモデル ID に変更できます。会話は OpenAI に送信され、API 利用料が発生します。[GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna)
