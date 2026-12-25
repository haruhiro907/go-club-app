# 改善ボックスの運用

アプリ内の「改善ボックス」から送られた意見の受け口と見方。

## 構成

- 入口: ホーム画面左上の「✎ 改善ボックス」ボタン、終局画面の「改善ボックスに意見を送る」
- フォーム: `src/components/FeedbackBox.tsx`（種類＝バグ/要望/感想/その他、本文必須、名前・連絡先は任意）
- 受け口: `api/feedback.js`（Vercelサーバーレス関数、`POST /api/feedback`）
- 保存先: GitHub Issue（`haruhiro907/go-club-app`）。タイトルは `[種類] 本文冒頭`、ラベルは `feedback` と種類

## 意見の見方

GitHubリポジトリの **Issues** タブを開く。`feedback` ラベルで絞り込むと改善ボックス分だけ見られる。

## 初期設定（トークンの用意）

Issue作成にはGitHubのトークンが要る。権限を最小限にした Fine-grained PAT を作る。

### 1. トークンを作る

1. GitHub → 右上アイコン → **Settings** → 左下 **Developer settings**
2. **Personal access tokens** → **Fine-grained tokens** → **Generate new token**
3. 設定:
   - Token name: `go-club-app-feedback` など分かりやすい名前
   - Expiration: 有効期限（例: 90日。切れたら作り直す）
   - Repository access: **Only select repositories** → `haruhiro907/go-club-app` だけ選ぶ
   - Permissions → Repository permissions → **Issues: Read and write**（他は不要）
4. **Generate token** を押して、表示されたトークンをコピーする（この画面でしか見られない）

### 2. Vercelに設定する

1. Vercelダッシュボード → `go-club-app` → **Settings** → **Environment Variables**
2. Name: `GITHUB_FEEDBACK_TOKEN`、Value: コピーしたトークン、環境は **Production**（Previewでも試すなら両方）
3. 保存したら **再デプロイ**する（環境変数はデプロイ時に読み込まれる。Deployments → 最新のデプロイ → ⋯ → Redeploy）

トークンは秘密情報なので、コード・リポジトリ・チャット等には書かない。Vercelの環境変数だけに置く。

### 3. 動作確認

アプリの改善ボックスからテスト送信して、GitHub Issuesに `[感想] テスト…` のようなIssueが立てば成功。テストIssueは閉じてよい。

## トークン未設定・期限切れのとき

- 未設定: 送信内容は Vercel の関数ログに残るだけ（Logsで `FEEDBACK` 検索）。無料プランでは直近1時間分しか見られないので、早めに設定すること
- 期限切れ・権限不足: Issue作成に失敗し、送信者にはエラーが表示される（ログには残る）。トークンを作り直して環境変数を更新し、再デプロイする

## その他

- 環境変数 `FEEDBACK_WEBHOOK_URL` を設定すると、同じJSONを指定URLへPOST転送もする（任意）
- 本文は最大1000文字、名前・連絡先は最大100文字。空送信はフロント・サーバー両方で防止
- bot対策としてハニーポット欄あり。レート制限あり（同一IPから10分に5件まで、超過は429。サーバーレス関数のインスタンス内メモリのため厳密ではない）
- フォームに「送信内容は公開される場合があります。個人情報は書かないでね」の注意書きあり（2026-12-25）
- ローカル開発（`npm run dev`）では `/api/feedback` が存在しないため送信は失敗する。本番（Vercel）でのみ動く
