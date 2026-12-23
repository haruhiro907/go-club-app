// 改善ボックスの受け口（Vercelサーバーレス関数）。
//
// 保存方法:
// - まずは Vercel の関数ログに構造化JSONで残す（追加設定・秘密情報なしで動く）。
//   見方: Vercelダッシュボード → go-club-app → Logs で "FEEDBACK" を検索。
//   ※ログの保持期間はプラン依存で限られるため、公開後は下記Webhookへの移行を推奨。
// - 環境変数 FEEDBACK_WEBHOOK_URL を Vercel 側に設定すると、同じ内容を
//   そのURLへJSONでPOST転送する（Discord/Slack等のWebhook、保存用エンドポイントなど）。
//   URL自体は秘密情報なので、リポジトリには書かず Vercel の環境変数に置くこと。

const TYPES = ['バグ', '要望', '感想', 'その他']
const MAX_BODY = 1000
const MAX_CONTACT = 100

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

  // Vercel関数ログへ保存（Logsで "FEEDBACK" 検索）
  console.log(JSON.stringify(entry))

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
