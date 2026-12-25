// 計測の最小実装（MVP P0、2026-12-25）。
// 個人を特定する情報は送らない。イベント名と、レベル・結果・手数などの
// 集計用の値だけを /api/event に送る（受け口側でも許可リストで絞る）。
// Vercel Hobby では Web Analytics のカスタムイベントが使えないため自前。
// 集計先は関数ログ（ANALYTICS 検索）と、任意の ANALYTICS_WEBHOOK_URL 転送。
// 詳しくは docs/analytics.md。

export type AnalyticsEvent =
  | 'match_start'
  | 'match_complete'
  | 'review_view'
  | 'feedback_submit'
  | 'assist_candidates'
  | 'assist_look'

export interface AnalyticsProps {
  level?: number
  result?: 'win' | 'loss' | 'resign'
  moves?: number
  type?: string
  screen?: string
}

export function trackEvent(name: AnalyticsEvent, props: AnalyticsProps = {}): void {
  try {
    const body = JSON.stringify({ name, props })
    // 画面遷移を邪魔しないよう sendBeacon を優先し、だめなら fetch(keepalive)
    if (navigator.sendBeacon?.('/api/event', new Blob([body], { type: 'application/json' }))) {
      return
    }
    void fetch('/api/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => { /* 計測失敗で対局を止めない */ })
  } catch {
    /* 計測失敗で対局を止めない */
  }
}
