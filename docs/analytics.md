# 計測の最小実装（MVP P0）

価値検証（ステップ5）の成功基準を測るための、個人を特定しないイベント計測。

## なぜ自前か

- Vercel Web Analytics は Hobby プランではページビューのみで、
  カスタムイベント（対局開始・完了など）は Pro 以上が必要。
- 外部サービス（GA4 / Umami / Plausible 等）はアカウント作成と
  プライバシー表記の検討が要るため、MVP P0 では自前の最小構成にした。

## 構成

- 送信: `src/game/analytics.ts` の `trackEvent()`（sendBeacon 優先）
- 受け口: `api/event.js`（`POST /api/event`）
  - イベント名は許可リストのみ、プロパティも集計用の値だけに絞る
  - 簡易レート制限（同一IPから1分60件まで）
- 記録先:
  - Vercel関数ログに構造化JSON（Logsで `ANALYTICS` 検索）。
    **無料プランでは直近1時間分しか見られない**ため、長期集計には下の転送を使う
  - 環境変数 `ANALYTICS_WEBHOOK_URL` を設定すると、同じJSONをPOST転送する
    （例: Google Apps Script 経由でスプレッドシートに1行ずつ追記）

## イベント一覧

| イベント | タイミング | プロパティ |
|---|---|---|
| `match_start` | 対局開始 | level |
| `match_complete` | 終局・投了 | level, result（win/loss/resign）, moves |
| `review_view` | 終局画面から振り返りへ | level, moves |
| `feedback_submit` | 改善ボックス送信成功 | type, screen |
| `assist_candidates` | 候補手ボタン | level |
| `assist_look` | 形勢ボタン | level |

## プライバシー

- 個人を特定する情報（名前・連絡先・IPアドレス・端末ID等）は記録しない。
  IPアドレスはレート制限の判定にだけ使い、ログには残さない。
- アプリ内では設定画面に「個人を特定しない形で数えています」と表記。

## 次の選択肢（母数が増えたら）

1. `ANALYTICS_WEBHOOK_URL` でスプレッドシートに集計（アカウント追加なし、無料）
2. Vercel Web Analytics を有効化してページビュー・流入元を見る（Hobby可）。
   カスタムイベントまで見たくなったら Pro 検討
3. Umami Cloud 等の軽量分析を導入（アカウント作成が必要）
