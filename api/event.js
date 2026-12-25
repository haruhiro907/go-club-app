// 計測イベントの受け口（Vercelサーバーレス関数、MVP P0）。
//
// 個人を特定する情報は受け取らない。イベント名は許可リスト、
// プロパティも集計用の値だけに絞ってから記録する。
// 記録先:
// - Vercel関数ログに構造化JSON（Logsで "ANALYTICS" 検索）。
//   無料プランでは直近1時間分しか見られない点に注意（docs/analytics.md）。
// - 環境変数 ANALYTICS_WEBHOOK_URL があれば、同じJSONをPOST転送する
//   （スプレッドシート等に集計したいとき用）。

const EVENTS = new Set([
  'match_start',
  'match_complete',
  'review_view',
  'feedback_submit',
  'assist_candidates',
  'assist_look',
])
const RESULTS = new Set(['win', 'loss', 'resign'])
const TYPES = new Set(['バグ', '要望', '感想', 'その他'])
const SCREENS = new Set(['home', 'mode', 'match', 'end', 'review'])

// 簡易レート制限（同一IPから1分に60件まで）。
// サーバーレス関数のインスタンス内メモリなので厳密ではないが、
// 荒らし・誤送信の暴走を抑えるには足りる。
const RATE_LIMIT = 60
const RATE_WINDOW_MS = 60_000
const hits = new Map()

function clientIp(req) {
  const fwd = req.headers?.['x-forwarded-for']
  if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim()
  return req.socket?.remoteAddress ?? 'unknown'
}

function rateLimited(ip) {
  const now = Date.now()
  const list = (hits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS)
  if (list.length >= RATE_LIMIT) {
    hits.set(ip, list)
    return true
  }
  list.push(now)
  hits.set(ip, list)
  if (hits.size > 1000) hits.clear() // メモリが膨らまないように
  return false
}

function sanitizeProps(props) {
  const p = props && typeof props === 'object' ? props : {}
  const out = {}
  if (Number.isInteger(p.level) && p.level >= 0 && p.level <= 9) out.level = p.level
  if (RESULTS.has(p.result)) out.result = p.result
  if (Number.isInteger(p.moves) && p.moves >= 0 && p.moves <= 999) out.moves = p.moves
  if (TYPES.has(p.type)) out.type = p.type
  if (SCREENS.has(p.screen)) out.screen = p.screen
  return out
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ ok: false, error: 'method_not_allowed' })
  }
  if (rateLimited(clientIp(req))) {
    return res.status(429).json({ ok: false, error: 'rate_limited' })
  }

  let data = req.body
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data)
    } catch {
      return res.status(400).json({ ok: false, error: 'invalid_json' })
    }
  }
  data = data ?? {}

  if (!EVENTS.has(data.name)) {
    return res.status(400).json({ ok: false, error: 'unknown_event' })
  }

  const entry = {
    kind: 'ANALYTICS',
    name: data.name,
    props: sanitizeProps(data.props),
    receivedAt: new Date().toISOString(),
  }
  console.log(JSON.stringify(entry))

  const webhook = process.env.ANALYTICS_WEBHOOK_URL
  if (webhook) {
    try {
      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      })
    } catch {
      // 転送失敗でも計測自体は成功扱い（ログには残っている）
    }
  }

  return res.status(200).json({ ok: true })
}
