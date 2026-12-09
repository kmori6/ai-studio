# 動画生成

## ローカル

Wan2.2-TI2V-5B で、文章と任意の参照画像から無音の MP4 を生成します。横長・縦長、288p・480p、1〜5 秒、推論ステップ数とシードを選べます。CUDA と BF16 に対応した NVIDIA GPU を使い、推論時はコンポーネントを CPU と GPU の間で切り替えます。 [Wan の Diffusers 実装](https://huggingface.co/docs/diffusers/en/api/pipelines/wan)

リポジトリルートで `docker compose build video-generation` を実行し、AI Studio のモデル管理で Wan2.2-TI2V-5B を取得します。約 34.2 GB の重みは `apps/video/models/` に保存されます。

公式の Diffusers 版は Apache-2.0 です。バンドル内の VAE には Wan2.2 の、テキストエンコーダーには Google umT5-XXL の Apache-2.0 が適用されます。公開リポジトリにはモデルの取得先とハッシュを記録し、重みは利用時に取得します。 [モデルの固定版](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B-Diffusers/tree/b8fff7315c768468a5333511427288870b2e9635) · [Wan2.2](https://github.com/Wan-Video/Wan2.2/blob/main/LICENSE.txt) · [umT5-XXL](https://huggingface.co/google/umt5-xxl)

PyAV 本体のソースは BSD-3-Clause です。ローカルビルド時に取得する Linux wheel には FFmpeg と GPL の x264・x265 のバイナリが含まれ、MP4 の生成には x264 を使用します。この Docker イメージを再配布する場合には、同梱するライブラリのライセンス通知や、対応するソースの提供などの配布条件が適用されます。 [PyAV のライセンス](https://github.com/PyAV-Org/PyAV/blob/v19.0.2/LICENSE.txt) · [PyAV の FFmpeg ビルド](https://github.com/PyAV-Org/pyav-ffmpeg) · [FFmpeg の配布条件](https://ffmpeg.org/legal.html)

## クラウド

Gemini Omni 1.2 Flash で、文章と任意の参照画像から音声付き MP4 を生成します。長さは 3〜15 秒で、横長・縦長と解像度を選べます。 [Gemini Omni の仕様](https://ai.google.dev/gemini-api/docs/omni)

### Google Cloud の後払いで使う

1. Google Cloud の通常プロジェクトに後払いの請求先アカウントをリンクし、[Agent Platform API](https://console.cloud.google.com/apis/library/aiplatform.googleapis.com) を有効にします。 [Cloud Billing の支払いサイクル](https://docs.cloud.google.com/billing/docs/how-to/billing-cycle)
2. 同じプロジェクトでサービスアカウントに紐づいた Google Cloud API キーを作ります。 [Google Cloud のキー作成手順](https://docs.cloud.google.com/gemini/platform/models/start/api-keys?usertype=standard)
3. `apps/video/.env` に以下を設定します。`GOOGLE_CLOUD_PROJECT` には Google Cloud コンソールに表示されるプロジェクト ID を入れます。

```dotenv
GEMINI_VIDEO_PROVIDER=vertex
GOOGLE_CLOUD_PROJECT=
GOOGLE_CLOUD_API_KEY=
```

Gemini Omni 1.2 Flash の Standard PayGo に接続します。入力は Google に送られ、生成した動画は API 応答から取得します。 [Google Cloud のモデル仕様](https://docs.cloud.google.com/gemini/platform/models/gemini/omni-1-2-flash)

### Gemini Developer API で使う

1. [Google AI Studio の Projects](https://aistudio.google.com/projects) で使いたい Google Cloud プロジェクトを選びます。表示されない場合は **Import projects** から取り込みます。
2. 同じプロジェクトで Gemini Developer API の課金を有効にし、[API Keys](https://aistudio.google.com/apikey) で Gemini API キーを発行します。「クレジットなし」と表示される場合は、動画生成の前に前払いクレジットを追加します。 [キーの設定](https://ai.google.dev/gemini-api/docs/api-key) · [課金の設定](https://ai.google.dev/gemini-api/docs/billing#prepay)
3. `apps/video/.env.sample` を `apps/video/.env` にコピーし、`GEMINI_VIDEO_PROVIDER=developer` と `GEMINI_API_KEY` を設定します。

プロンプトと参照画像は Google に送信されます。この接続では Gemini 側でのインタラクションの保存を有効にし、生成した動画を Files API 経由で取得します。API の利用には料金がかかります。 [Interactions API](https://ai.google.dev/gemini-api/docs/interactions) · [料金表](https://ai.google.dev/gemini-api/docs/pricing#gemini-omni-1.2-flash) · [Gemini API の利用条件](https://ai.google.dev/gemini-api/terms)

### 起動

リポジトリルートで `docker compose build video-generation-cloud` を実行し、AI Studio の「動画生成」で「Gemini」を選びます。
