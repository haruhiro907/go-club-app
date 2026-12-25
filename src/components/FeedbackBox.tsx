import { useState } from 'react'
import { trackEvent } from '../game/analytics'

const TYPES = ['バグ', '要望', '感想', 'その他'] as const
type FeedbackType = (typeof TYPES)[number]

const SCREEN_LABELS: Record<string, string> = {
  home: 'ホーム',
  mode: 'モード選択',
  match: '対局',
  end: '終局',
  review: '振り返り',
}

interface Props {
  /** 開いた画面名（文脈として一緒に送る） */
  screen: string
  onClose: () => void
}

/**
 * 改善ボックス: アプリの中で書いて送信するだけのフィードバックフォーム。
 * 送信先は /api/feedback（Vercelサーバーレス関数）。
 */
export default function FeedbackBox({ screen, onClose }: Props) {
  const [type, setType] = useState<FeedbackType>('感想')
  const [body, setBody] = useState('')
  const [contact, setContact] = useState('')
  const [website, setWebsite] = useState('') // ハニーポット（人間には非表示）
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const canSend = body.trim().length > 0 && !sending

  const submit = async () => {
    if (!canSend) return
    setSending(true)
    setError('')
    try {
      const r = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          body: body.trim(),
          contact: contact.trim(),
          screen,
          website,
        }),
      })
      const data = (await r.json().catch(() => null)) as { ok?: boolean; error?: string } | null
      if (r.status === 429 || data?.error === 'rate_limited') {
        setError('短い時間にたくさん送ってくれたみたい。少し待ってから、もう一度試してね')
        return
      }
      if (!r.ok || !data?.ok) throw new Error('send_failed')
      trackEvent('feedback_submit', { type, screen })
      setDone(true)
    } catch {
      setError('送信できなかったみたい。通信を確認して、もう一度試してね')
    } finally {
      setSending(false)
    }
  }

  const reset = () => {
    setBody('')
    setContact('')
    setError('')
    setDone(false)
  }

  return (
    <div className="feedback-overlay" onClick={onClose}>
      <div
        className="feedback-box"
        role="dialog"
        aria-modal="true"
        aria-label="改善ボックス"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="feedback-head">
          <span className="feedback-title">✎ 改善ボックス</span>
          <button className="feedback-close" onClick={onClose} aria-label="閉じる">✕</button>
        </div>

        {done ? (
          <div className="feedback-done">
            <div className="feedback-done-icon">✦</div>
            <p className="feedback-done-title">ありがとう！受け取ったよ</p>
            <p className="feedback-done-text">
              みんなの意見で、この囲碁部を育てていくね。
            </p>
            <button className="feedback-submit" onClick={onClose}>閉じる</button>
            <button className="feedback-again" onClick={reset}>もう一件送る</button>
          </div>
        ) : (
          <>
            <p className="feedback-lead">
              バグ・ほしい機能・感想、なんでもどうぞ。
              書いて送信するだけだよ。
            </p>

            <div className="feedback-types" role="radiogroup" aria-label="種類">
              {TYPES.map((t) => (
                <button
                  key={t}
                  role="radio"
                  aria-checked={type === t}
                  className={type === t ? 'on' : ''}
                  onClick={() => setType(t)}
                >
                  {t}
                </button>
              ))}
            </div>

            <label className="feedback-label" htmlFor="feedback-body">内容</label>
            <textarea
              id="feedback-body"
              className="feedback-textarea"
              value={body}
              maxLength={1000}
              rows={5}
              placeholder="例：候補手の説明が分かりやすかった！／終盤でCPUがパスしなかった"
              onChange={(e) => setBody(e.target.value)}
            />
            <div className="feedback-count">{body.length} / 1000</div>

            <label className="feedback-label" htmlFor="feedback-contact">
              名前・連絡先（任意）
            </label>
            <input
              id="feedback-contact"
              className="feedback-input"
              value={contact}
              maxLength={100}
              placeholder="書かなくても大丈夫。公開される場合があるよ"
              onChange={(e) => setContact(e.target.value)}
            />

            {/* ハニーポット: 人間には見えない欄 */}
            <input
              className="feedback-honeypot"
              value={website}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              onChange={(e) => setWebsite(e.target.value)}
            />

            {error && <p className="feedback-error">{error}</p>}

            <button className="feedback-submit" disabled={!canSend} onClick={submit}>
              {sending ? '送信中…' : '送信する'}
            </button>
            <p className="feedback-note">
              開いている画面名（{SCREEN_LABELS[screen] ?? screen}）も一緒に送られます。
              送信内容は開発の記録として公開される場合があります。
              メールアドレスや電話番号などの個人情報は書かないでね。
            </p>
          </>
        )}
      </div>
    </div>
  )
}
