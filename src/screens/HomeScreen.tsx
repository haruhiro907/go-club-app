import { useEffect, useRef, useState } from 'react'
import type { Mission } from '../game/missions'
import type { UnlockStatus } from '../game/unlocks'

export const LINES = [
  '部室へようこそ！一局どう？',
  'おかえり！プリン食べたら、一局どう？',
  'どこに打つか迷ったら、私がヒントを出すよ。',
  '今日は小さい盤で打とう。私もそばで見てるね。',
  '負けても大丈夫。あとで一緒に振り返ろう！',
]

// 理想画像（2026-12-25共有）をもとに再構成したホーム。
// 上部バー（対局数・勝利数・ミッション・改善ボックス・囲碁部ロゴ）、
// 中央キャラ＋吹き出し、左右の札型アイコン、解放バー、大きな対局ボタン、下部タブ。
// 級位・コインは実データがないため、記録から出せる対局数・勝利数に置き換えた。
function TagEntry({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button type="button" className="tagicon" onClick={onClick}>
      <img src={icon} alt="" width={192} height={247} />
      <span>{label}</span>
    </button>
  )
}

function TabEntry({ icon, iconClass, label, current, onClick }: {
  icon: string; iconClass: string; label: string; current?: boolean; onClick?: () => void
}) {
  return (
    <button type="button" className={current ? 'tab on' : 'tab'} aria-current={current ? 'page' : undefined} onClick={onClick}>
      <img className={iconClass} src={icon} alt="" width={320} height={172} />
      <span>{label}</span>
    </button>
  )
}

export default function HomeScreen({ line, onTalk, onPlay, onFeedback, onSettings, missions, resume, onResume, onRecords, recordCount, winCount, unlocks, onStory, storyText }: {
  line: number
  onTalk: () => void
  onPlay: () => void
  onFeedback: () => void
  onSettings: () => void
  missions: Mission[]
  resume: { moves: number; levelName: string } | null
  onResume: () => void
  onRecords: () => void
  recordCount: number
  winCount: number
  unlocks: UnlockStatus[]
  onStory: () => void
  storyText: string
}) {
  const daily = missions.filter((m) => m.period === 'daily')
  const weekly = missions.filter((m) => m.period === 'weekly')
  const doneCount = missions.filter((m) => m.done).length
  const [missionsOpen, setMissionsOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  const showToast = (text: string) => {
    setToast(text)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }

  // 解放バー: 次の未解放スキンまでの実進捗と連動
  const nextUnlock = unlocks.find((s) => !s.unlocked)
  const unlockPct = nextUnlock && nextUnlock.target > 0
    ? Math.round((nextUnlock.current / nextUnlock.target) * 100)
    : 100
  const unlockUnit = nextUnlock?.item.id === 'gold' ? '勝' : '局'

  return (
    <main className="home2" aria-label="囲碁部の部室">
      <div className="bg" aria-hidden="true" />
      <div className="shade" aria-hidden="true" />

      <header className="topbar">
        <div className="rankbadge" aria-label={`対局数 ${recordCount}局`}>
          <span className="rankboard" aria-hidden="true"><i /></span>
          <span className="ranktext"><b>{recordCount}局</b><small>対局数</small></span>
        </div>
        <div className="coinbar" aria-label={`勝利数 ${winCount}勝`}>
          <span className="coin" aria-hidden="true">★</span>{winCount}勝
        </div>
        <button type="button" className="topimg" onClick={() => setMissionsOpen(true)} aria-label="部活ミッション">
          <img src="/icons/gift.png" alt="" width={111} height={114} />
          {doneCount < missions.length && <span className="dot" aria-hidden="true" />}
        </button>
        <button type="button" className="topimg" onClick={onFeedback} aria-label="改善ボックス">
          <img src="/icons/menu.png" alt="" width={111} height={113} />
        </button>
        <div className="clubname">囲碁部<small>— GO CLUB —</small></div>
      </header>

      <button type="button" className="bubble" onClick={onTalk} aria-live="polite">
        {LINES[line]}
      </button>

      <button type="button" className="charwrap" onClick={onTalk} aria-label="話しかける">
        <img className="char" src="/character.png" alt="プリンを手にしたミント色の髪の部員" width={463} height={1100} />
        <span className="spark s1" aria-hidden="true">✦</span>
        <span className="spark s2" aria-hidden="true">✦</span>
      </button>

      <nav className="side left" aria-label="左メニュー">
        <TagEntry icon="/icons/tsumego.png" label="詰碁"
          onClick={() => showToast('詰碁は準備中だよ。まずはストーリーで練習しよう！')} />
        <TagEntry icon="/icons/record.png" label={recordCount > 0 ? `記録 ${recordCount}` : '記録'} onClick={onRecords} />
      </nav>
      <nav className="side right" aria-label="右メニュー">
        <TagEntry icon="/icons/costume.png" label="衣装" onClick={onSettings} />
        <TagEntry icon="/icons/settings.png" label="設定" onClick={onSettings} />
      </nav>

      {resume && (
        <button type="button" className="home2-resume" onClick={onResume}>
          <span><strong>続きから</strong><span>{resume.levelName}・{resume.moves}手目まで進んでるよ</span></span>
          <span aria-hidden="true">→</span>
        </button>
      )}

      <div className="home2-pills">
        <button type="button" className="home2-pill story" onClick={onStory}>
          <strong>ストーリー</strong><span>{storyText}</span>
        </button>
        <button type="button" className="home2-pill" onClick={() => setMissionsOpen(true)}>
          <strong>部活ミッション</strong><span>{doneCount} / {missions.length} 達成</span>
        </button>
      </div>

      <button type="button" className="unlock" onClick={onSettings}
        aria-label={nextUnlock ? `解放まであと${nextUnlock.target - nextUnlock.current}${unlockUnit}。設定で石スキンを見る` : '石スキンは全部解放済み。設定で着せ替え'}>
        <span className="unlockface" aria-hidden="true">
          <img src="/character.png" alt="" width={463} height={1100} /><i>✦</i>
        </span>
        <span className="unlockbody">
          <span className="unlocktext">
            {nextUnlock
              ? <>あと<b>{nextUnlock.target - nextUnlock.current}{unlockUnit}</b>で「{nextUnlock.item.name}」が解放</>
              : <>石スキンは<b>全部解放済み</b>！着せ替えできるよ</>}
          </span>
          <span className="bar" aria-hidden="true"><i style={{ width: `${unlockPct}%` }} /></span>
        </span>
        <span className="unlockgift" aria-hidden="true"><img src="/icons/gift.png" alt="" width={111} height={114} /></span>
      </button>

      <button type="button" className="playimg" onClick={onPlay} aria-label="対局する。9路盤・約5分">
        <img src="/icons/play.png" alt="" width={630} height={246} />
        <span className="playcaption">9路盤・約5分</span>
      </button>

      <nav className="tabs" aria-label="下部タブ">
        <TabEntry icon="/icons/home-oval.png" iconClass="taboval" label="ホーム" current />
        <TabEntry icon="/icons/costume-oval.png" iconClass="taboval" label="ストーリー" onClick={onStory} />
        <TabEntry icon="/icons/record.png" iconClass="tabtag" label="記録" onClick={onRecords} />
        <TabEntry icon="/icons/gear.png" iconClass="tabround" label="設定" onClick={onSettings} />
      </nav>

      {toast && <div className="toast" role="status">{toast}</div>}

      {missionsOpen && (
        <div className="home2-sheet-backdrop" onClick={() => setMissionsOpen(false)}>
          <section className="home2-sheet" aria-label="部活ミッション" onClick={(e) => e.stopPropagation()}>
            <div className="club-quest-head">
              <div>
                <p className="club-quest-label">部活ミッション</p>
                <p className="club-quest-reward">
                  {nextUnlock
                    ? `報酬：${nextUnlock.item.name}（${nextUnlock.item.condition.replace('と解放', '')}・あと${nextUnlock.target - nextUnlock.current}）`
                    : '石スキンは全部解放済み！設定で着せ替えできるよ'}
                </p>
              </div>
              <span className="club-quest-count">{doneCount} / {missions.length}</span>
              <button type="button" className="home2-sheet-close" onClick={() => setMissionsOpen(false)} aria-label="閉じる">✕</button>
            </div>
            {([
              ['今日', daily],
              ['今週', weekly],
            ] as const).map(([label, list]) => (
              <div className="club-quest-group" key={label}>
                <p className="club-quest-group-label">{label}</p>
                <ul className="club-quest-list">
                  {list.map((m) => (
                    <li key={m.id} className={m.done ? 'club-quest-item is-done' : 'club-quest-item'}>
                      <span className="club-quest-check" aria-hidden="true">{m.done ? '✓' : ''}</span>
                      <span className="club-quest-item-name">{m.name}</span>
                      <span className="club-quest-item-count">{m.progress} / {m.target}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        </div>
      )}
    </main>
  )
}
