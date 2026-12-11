# LLM

ローカルとクラウドで LLM とチャットできます。Function Calling やファイル入力を利用できます。

## ローカル

- モデル [unsloth/Qwen4-35B-A3B-GGUF (Apache-2.0)](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF)
- 推論実装 [llama.cpp (MIT)](https://github.com/ggml-org/llama.cpp)

リポジトリのルートで次を実行します。

```sh
docker compose build llm
```

## クラウド

- サービス [OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create)

リポジトリのルートで次を実行します。

```sh
docker compose build llm-cloud
cp -n apps/llm/.env.sample apps/llm/.env
chmod 600 apps/llm/.env
```

`apps/llm/.env` に `OPENAI_API_KEY` を設定します。
