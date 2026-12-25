import { useState } from 'react'
import type { Mission } from '../game/missions'

export const LINES = [
  'おかえり！プリン食べたら、一局どう？',
  'どこに打つか迷ったら、私がヒントを出すよ。',
  '今日は小さい盤で打とう。私もそばで見てるね。',
  '負けても大丈夫。あとで一緒に振り返ろう！',
]

function ClubMark({ board = false }: { board?: boolean }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      {board ? (
        <>
          <rect x="4" y="4" width="40" height="40" rx="4" fill="#e9bf76" stroke="#39291c" strokeWidth="2" />
          <path d="M14 9v30m10-30v30M34 9v30M9 14h30M9 24h30M9 34h30" stroke="#835528" />
          <circle cx="14" cy="14" r="4.5" fill="#22293b" />
          <circle cx="24" cy="24" r="4.5" fill="#fff5df" stroke="#956b3f" strokeWidth=".7" />
          <circle cx="34" cy="34" r="4.5" fill="#22293b" />
        </>
      ) : (
        <>
          <path d="M24 3 45 24 24 45 3 24Z" stroke="currentColor" strokeWidth="1.3" />
          <path d="M24 9v30M9 24h30" stroke="currentColor" strokeOpacity=".5" />
          <circle cx="19" cy="20" r="7" fill="currentColor" />
          <circle cx="29" cy="28" r="7" fill="#141c30" stroke="currentColor" strokeWidth="1.4" />
        </>
      )}
    </svg>
  )
}

export default function HomeScreen({ line, onTalk, onPlay, onFeedback, onSettings, missions, resume, onResume, onRecords, recordCount, rewardText, onStory, storyText }: {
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
  rewardText: string
  onStory: () => void
  storyText: string
}) {
  const daily = missions.filter((m) => m.period === 'daily')
  const weekly = missions.filter((m) => m.period === 'weekly')
  const doneCount = missions.filter((m) => m.done).length
  const [portraitMissing, setPortraitMissing] = useState(false)

  return (
    <main className="club-home" aria-labelledby="club-heading">
      <header className="club-header">
        <div className="club-brand">
          <ClubMark />
          <div><b>囲碁部</b><span>GO CLUB</span></div>
        </div>
        <div className="club-header-actions">
        <button className="club-settings" onClick={onSettings} aria-label="設定">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M10.3 3.5h3.4l.5 2.6 2.3 1 2.3-1.3 2.4 2.4-1.3 2.3 1 2.3 2.6.5v3.4l-2.6.5-1 2.3 1.3 2.3-2.4 2.4-2.3-1.3-2.3 1-.5 2.6h-3.4l-.5-2.6-2.3-1-2.3 1.3-2.4-2.4 1.3-2.3-1-2.3-2.6-.5v-3.4l2.6-.5 1-2.3L2.8 8.2l2.4-2.4 2.3 1.3 2.3-1Z" transform="scale(.92) translate(1 1)" /><circle cx="12" cy="12" r="3" /></svg>
        </button>
        <button className="club-feedback" onClick={onFeedback}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 5h16v11H9l-5 4V5Z" strokeLinejoin="round" /><path d="M8 9h8m-8 3h5" /></svg>
          改善ボックス
        </button>
        </div>
      </header>

      <section className="club-scene" aria-labelledby="club-heading">
        <div className="club-room-art" aria-hidden="true"><img src="/clubroom-day.jpg" alt="" /></div>
        <div className="club-room-tag"><span />放課後の部室</div>
        <div className="club-portrait">
          {portraitMissing ? (
            <p className="club-portrait-fallback">立ち絵を表示できませんでした</p>
          ) : (
            <img src="/character.png" alt="プリンを手にしたミント色の髪の部員" onError={() => setPortraitMissing(true)} />
          )}
        </div>
        <div className="club-intro">
          <h1 id="club-heading">放課後、<br />一局どう？</h1>
        </div>
        <div className="club-dialogue">
          <p className="club-line" aria-live="polite">{LINES[line]}</p>
          <button className="club-talk" onClick={onTalk}>
            話す <span aria-hidden="true">▸</span>
          </button>
        </div>
        <div className="club-scene-index" aria-hidden="true">01 <span /> CLUBROOM</div>
      </section>

      {resume && (
        <button className="club-resume" onClick={onResume}>
          <span><strong>続きから</strong><span>{resume.levelName}・{resume.moves}手目まで進んでるよ</span></span>
          <span aria-hidden="true">→</span>
        </button>
      )}
      <div className="club-actions">
        <button className="club-play" onClick={onPlay}>
          <span className="club-play-icon"><ClubMark board /></span>
          <span className="club-play-copy"><strong>対局する</strong><span>CPU戦・9路盤・約5分</span></span>
          <span className="club-play-arrow" aria-hidden="true">→</span>
        </button>
        <section className="club-quest" aria-label="部活ミッション">
          <div className="club-quest-head">
            <div className="club-quest-icon" aria-hidden="true">
              <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5">
                {doneCount === missions.length && missions.length > 0 ? <path d="m8 16 5 5L24 10" strokeWidth="2" /> : <><path d="m16 5 3.1 6.2 6.9 1-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3 1.2-6.9-5-4.9 6.9-1L16 5Z" strokeLinejoin="round" /><path d="M16 2v1m0 24v3" /></>}
              </svg>
            </div>
            <div>
              <p className="club-quest-label">部活ミッション</p>
              <p className="club-quest-reward">{rewardText}</p>
            </div>
            <span className="club-quest-count" aria-label={`${missions.length}件中${doneCount}件達成`}>{doneCount} / {missions.length}</span>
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
      <button className="club-story" onClick={onStory}>
        <span><strong>ストーリー</strong><span>{storyText}</span></span>
        <span aria-hidden="true">→</span>
      </button>
      <button className="club-records" onClick={onRecords}>
        <span><strong>棋譜</strong><span>{recordCount > 0 ? `保存した対局が${recordCount}局あるよ。振り返ってみよう` : '対局を終えると棋譜が残るよ'}</span></span>
        <span aria-hidden="true">→</span>
      </button>
    </main>
  )
}
