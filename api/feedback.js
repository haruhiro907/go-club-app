// 改善ボックスの受け口（Vercelサーバーレス関数）。
//
// 保存方法:
// - 環境変数 GITHUB_FEEDBACK_TOKEN が設定されていれば、
//   haruhiro907/go-club-app に GitHub Issue を作成して保存する（本命）。
//   トークンは Fine-grained PAT（対象リポジトリ go-club-app のみ、
//   Issues: Read and write）。作り方は docs/feedback-box.md を参照。
//   トークンは秘密情報なので、コードやリポジトリには書かず
//   Vercel の環境変数にだけ置くこと。
// - トークン未設定時は Vercel の関数ログに構造化JSONで残すだけ
//   （Logs で "FEEDBACK" を検索）。無料プランではログが直近1時間分しか
//   見られないため、トークン設定を推奨。
// - 環境変数 FEEDBACK_WEBHOOK_URL が設定されていれば、同じ内容を
//   そのURLへJSONでPOST転送もする（任意）。

const TYPES = ['バグ', '要望', '感想', 'その他']
const MAX_BODY = 1000
const MAX_CONTACT = 100
const REPO = 'haruhiro907/go-club-app'

// レート制限（同一IPから10分に5件まで、MVP P0）。
// サーバーレス関数のインスタンス内メモリなので厳密ではないが、
// 連投・荒らしでIssueが大量に立つ事態を抑える。
const RATE_LIMIT = 5
const RATE_WINDOW_MS = 10 * 60_000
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
  if (hits.size > 1000) hits.clear()
  return false
}

function issueTitle(entry) {
  const firstLine = entry.body.split('\n')[0].trim()
  const summary = firstLine.length > 60 ? `${firstLine.slice(0, 60)}…` : firstLine
  return `[${entry.type}] ${summary}`
}

function issueBody(entry) {
  const jst = new Date(entry.receivedAt).toLocaleString('ja-JP', {
    timeZone: 'Asia/Tokyo',
  })
  return [
    'アプリ内の改善ボックスから送信されました。',
    '',
    `- 種類: ${entry.type}`,
    `- 画面: ${entry.screen ?? '不明'}`,
    `- 名前・連絡先: ${entry.contact ?? '（未記入）'}`,
    `- 受信時刻: ${jst} (JST)`,
    '',
    '## 本文',
    '',
    entry.body,
  ].join('\n')
}

async function createGitHubIssue(token, entry) {
  const payload = {
    title: issueTitle(entry),
    body: issueBody(entry),
    labels: ['feedback', entry.type],
  }
  const post = (body) =>
    fetch(`https://api.github.com/repos/${REPO}/issues`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify(body),
    })

  let r = await post(payload)
  // ラベルが未作成などで弾かれたら、ラベルなしで再試行する
  if (r.status === 422) {
    r = await post({ title: payload.title, body: payload.body })
  }
  return r
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ ok: false, error: 'method_not_allowed' })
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

  if (rateLimited(clientIp(req))) {
    return res.status(429).json({ ok: false, error: 'rate_limited' })
  }

  // ハニーポット（人間には見えない欄）。埋まっていたらbotとして黙って成功扱い
  if (typeof data.website === 'string' && data.website.trim() !== '') {
    return res.status(200).json({ ok: true })
  }

  const type = TYPES.includes(data.type) ? data.type : 'その他'
  const body = typeof data.body === 'string' ? data.body.trim() : ''
  const contact = typeof data.contact === 'string' ? data.contact.trim() : ''
  const screen = typeof data.screen === 'string' ? data.screen.slice(0, 32) : ''

  if (!body) {
    return res.status(400).json({ ok: false, error: 'body_required' })
  }
  if (body.length > MAX_BODY || contact.length > MAX_CONTACT) {
    return res.status(400).json({ ok: false, error: 'too_long' })
  }

  const entry = {
    kind: 'FEEDBACK',
    type,
    body,
    contact: contact || null,
    screen: screen || null,
    receivedAt: new Date().toISOString(),
  }

  // 保険としてVercel関数ログにも残す（Logsで "FEEDBACK" 検索）
  console.log(JSON.stringify(entry))

  const token = process.env.GITHUB_FEEDBACK_TOKEN
  if (token) {
    try {
      const r = await createGitHubIssue(token, entry)
      if (!r.ok) {
        console.error('FEEDBACK github issue failed', r.status)
        return res.status(502).json({ ok: false, error: 'github_issue_failed' })
      }
    } catch (e) {
      console.error('FEEDBACK github issue error', String(e))
      return res.status(502).json({ ok: false, error: 'github_issue_failed' })
    }
  }

  const webhook = process.env.FEEDBACK_WEBHOOK_URL
  if (webhook) {
    try {
      const r = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      })
      if (!r.ok) {
        console.error('FEEDBACK webhook failed', r.status)
        return res.status(502).json({ ok: false, error: 'webhook_failed' })
      }
    } catch (e) {
      console.error('FEEDBACK webhook error', String(e))
      return res.status(502).json({ ok: false, error: 'webhook_failed' })
    }
  }

  return res.status(200).json({ ok: true })
}
