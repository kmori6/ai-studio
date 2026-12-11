# AI Studio

ローカルやクラウドの AI モデルを試す Web アプリです。ローカル向けには、商用利用できる標準的なライセンスで公開された AI モデルを採用します。Rust の管理 API が推論コンテナの起動・停止とモデルの保存を担当します。

## 起動

1. `apps/` にある試したい機能をセットアップします。

2. `apps/api` から管理 API を起動します。

   ```sh
   rustup update stable
   cargo run --locked
   ```

3. 別のターミナルで `apps/web` から Web を起動します。

   ```sh
   bun install --frozen-lockfile
   bun run dev
   ```

4. [AI Studio](http://127.0.0.1:5189/) を開きます。

## Tailscale 経由で開く

サーバーで `tailscale serve --bg --https=5190 http://127.0.0.1:5189` を実行します。API と Web を起動する両方のターミナルで、表示された HTTPS URL をポート番号付き、末尾の `/` なしで `STUDIO_TAILSCALE_ORIGIN` に設定します。スマホで同じ tailnet に接続し、その URL をブラウザで開きます。HTTPS でマイクとカメラを使えます。

アクセスできる利用者は tailnet のポリシーで管理します。利用者はモデル管理や設定済みのクラウド API も操作できるため、信頼できる利用者にアクセスを限ってください。
