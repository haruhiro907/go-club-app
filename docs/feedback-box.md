# 改善ボックスの運用

アプリ内の「改善ボックス」から送られた意見の受け口と見方。

## 構成

- 入口: ホーム画面左上の「✎ 改善ボックス」ボタン、終局画面の「改善ボックスに意見を送る」
- フォーム: `src/components/FeedbackBox.tsx`（種類＝バグ/要望/感想/その他、本文必須、名前・連絡先は任意）
- 受け口: `api/feedback.js`（Vercelサーバーレス関数、`POST /api/feedback`）

## 意見の見方（現在）

追加設定なしで動くよう、送信内容は Vercel の関数ログに構造化JSONで残る。

1. Vercelダッシュボード → プロジェクト `go-club-app` → **Logs**
2. 検索欄に `FEEDBACK` と入れる
3. `{"kind":"FEEDBACK","type":"バグ","body":"...","contact":null,"screen":"home","receivedAt":"..."}` の行が1件分

注意: ログの保持期間はプラン依存で限られる。連絡先が書かれた意見もログに入るため、公開後は下記の転送先へ移すのが望ましい。

## 保存先をちゃんとした場所へ移すとき

Vercel の環境変数に `FEEDBACK_WEBHOOK_URL` を設定すると、同じJSONをそのURLへPOST転送する。

- 設定場所: Vercelダッシュボード → `go-club-app` → Settings → Environment Variables
- 転送先の例: Discord/SlackのWebhook、保存用に用意したエンドポイントなど
- URLは秘密情報なので、リポジトリには書かず環境変数だけに置く
- 設定後は再デプロイが必要（環境変数はデプロイ時に読み込まれる）

## 制限

- 本文は最大1000文字、名前・連絡先は最大100文字。空送信はフロント・サーバー両方で防止
- bot対策としてハニーポット欄あり。レート制限は未実装（荒らしが出たら追加する）
- ローカル開発（`npm run dev`）では `/api/feedback` が存在しないため送信は失敗する。本番（Vercel）でのみ動く
