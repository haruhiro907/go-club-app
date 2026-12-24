import { useState } from 'react'

/** 初回案内の表示済みフラグ */
export const ONBOARDING_KEY = 'go-club-onboarding-v1'

export function shouldShowOnboarding(): boolean {
  try {
    return !localStorage.getItem(ONBOARDING_KEY)
  } catch {
    return false
  }
}

function markShown() {
  try {
    localStorage.setItem(ONBOARDING_KEY, '1')
  } catch {
    /* 保存できなくても閉じる */
  }
}

const SLIDES = [
  {
    title: '囲碁部へようこそ！',
    body: 'ここは囲碁部の部室。キャラと一緒に、9路盤から気軽に遊べる囲碁ゲームだよ。1局約5分、初心者でも大丈夫！',
  },
  {
    title: '相棒がそばで教えてくれる',
    body: '対局中、キャラが候補手や形勢を教えてくれるよ。ズルじゃなくて、一緒に考えながら打つ相棒だね。迷ったら「候補手」「形勢」を押してみて。',
  },
  {
    title: '振り返って、次に活かそう',
    body: '対局のあとは、分かれ目を一緒に振り返れるよ。気づいたことや要望は「改善ボックス」から送ってね。みんなの意見で育てていくよ！',
  },
] as const

/**
 * 初回だけ表示する簡単な案内（オンボーディング）。
 * コンセプト・アシストの意味・振り返りを3枚で伝える。
 */
export default function Onboarding({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState(0)
  const last = page === SLIDES.length - 1
  const slide = SLIDES[page]

  const finish = () => {
    markShown()
    onClose()
  }

  return (
    <div className="onboarding-overlay">
      <div
        className="onboarding-card"
        role="dialog"
        aria-modal="true"
        aria-label="はじめの案内"
      >
        <button className="onboarding-skip" onClick={finish}>
          スキップ
        </button>

        <div className="onboarding-art" aria-hidden="true">
          <img src="/clubroom-day.jpg" alt="" className="onboarding-bg" />
          <img src="/character.png" alt="" className="onboarding-char" />
        </div>

        <div className="onboarding-body" key={page}>
          <h2 className="onboarding-title">{slide.title}</h2>
          <p className="onboarding-text">{slide.body}</p>
        </div>

        <div className="onboarding-dots" aria-hidden="true">
          {SLIDES.map((_, i) => (
            <span key={i} className={i === page ? 'on' : ''} />
          ))}
        </div>

        <div className="onboarding-actions">
          {page > 0 && (
            <button
              className="onboarding-back"
              onClick={() => setPage(page - 1)}
            >
              戻る
            </button>
          )}
          <button
            className="onboarding-next"
            onClick={() => (last ? finish() : setPage(page + 1))}
          >
            {last ? 'はじめる' : '次へ'}
          </button>
        </div>
      </div>
    </div>
  )
}
