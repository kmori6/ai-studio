# 音楽生成

## ローカル

ACE-Step 1.5 XL Turbo の公式 Diffusers 版で、曲の説明と任意の歌詞から48 kHzステレオの WAV を生成します。歌詞を空欄にするとインストゥルメンタルになります。AI Studio では曲の長さを10〜60秒に設定でき、シードを指定できます。推論は公式推奨の8ステップで、BF16に対応する NVIDIA GPU と CPU の間で重みを切り替えます。 [公式モデル](https://huggingface.co/ACE-Music/acestep-v15-xl-turbo-diffusers)

リポジトリルートで `docker compose build music-generation` を実行し、モデル管理から約11.1 GBの重みを取得します。重みの保存先は `apps/music/models/` です。

ACE-Step の重みと付属 VAE は MIT、Qwen3-Embedding-0.6B と推論に使う Diffusers・Transformers は Apache-2.0 です。モデルの重みは配布元から取得します。 [固定版のライセンス](https://huggingface.co/ACE-Music/acestep-v15-xl-turbo-diffusers/tree/200ba991ae448051e14b0183157e35c2d27c9fb0#license) · [ACE-Step の MIT ライセンス](https://github.com/ACE-Music/ACE-Step-1.5/blob/main/LICENSE) · [VAE の配布元](https://huggingface.co/ACE-Music/ace-step-v1.5-1d-vae-stable-audio-format) · [Qwen の配布元](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B) · [Diffusers](https://github.com/huggingface/diffusers/blob/v0.43.0/LICENSE) · [Transformers](https://github.com/huggingface/transformers/blob/v5.25.0/LICENSE)

## Gemini

`apps/music/.env.sample` を `apps/music/.env` にコピーし、Gemini Developer API の有料プロジェクトで発行した `GEMINI_API_KEY` を設定します。ルートで `docker compose build music-generation-cloud` を実行し、「音楽生成」で「Gemini」を選びます。 [API キー設定](https://ai.google.dev/gemini-api/docs/api-key) · [料金](https://ai.google.dev/gemini-api/docs/pricing)

曲の説明と任意の歌詞を Google に送信し、Lyria 3.5（`lyria-3.5`）の生成した MP3 を再生・保存できます。テンポ、構成、曲の長さなどは曲の説明で指定します。 [音楽生成の仕様](https://ai.google.dev/gemini-api/docs/music-generation) · [Gemini API の利用条件](https://ai.google.dev/gemini-api/terms)
