import { useMemo, useState } from 'react'
import { deleteRecord, loadRecords, resultLabel, type GameRecord, type RecordResult } from '../game/records'
import { computeStats } from '../game/stats'
import { LEVELS } from './ModeScreen'

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const RESULT_MARK: Record<RecordResult, string> = { win: '勝', loss: '負', resign: '投' }

function pct(rate: number | null): string {
  return rate === null ? '—' : `${Math.round(rate * 100)}%`
}

function StatsCard({ records }: { records: GameRecord[] }) {
  const stats = useMemo(() => computeStats(records), [records])

  if (stats.total === 0) {
    return (
      <section className="card stats-card" aria-label="あなたの記録">
        <b>あなたの記録</b>
        <p>一局打つと、対局数や勝率がここに出るよ。</p>
      </section>
    )
  }

  return (
    <section className="card stats-card" aria-label="あなたの記録">
      <b>あなたの記録</b>
      <div className="stats-grid">
        <div className="stats-cell">
          <span className="stats-value">{stats.total}<small>局</small></span>
          <span className="stats-label">対局数</span>
        </div>
        <div className="stats-cell">
          <span className="stats-value">{pct(stats.winRate)}</span>
          <span className="stats-label">勝率</span>
        </div>
        <div className="stats-cell">
          <span className="stats-value">{stats.streakDays}<small>日</small></span>
          <span className="stats-label">連続対局</span>
        </div>
      </div>
      <p className="stats-summary">
        {stats.wins}勝 {stats.losses}敗 {stats.resigns}投了
        {stats.winStreak >= 2 && <span className="stats-streak">・{stats.winStreak}連勝中！</span>}
        {stats.todayCount > 0 && <>・今日{stats.todayCount}局</>}
      </p>
      <div className="stats-recent">
        <span className="stats-recent-label">直近</span>
        {stats.recent.map((r, i) => (
          <span key={i} className={`stats-mark stats-mark-${r}`} aria-label={r === 'win' ? '勝ち' : r === 'loss' ? '負け' : '投了'}>
            {RESULT_MARK[r]}
          </span>
        ))}
        <span className="stats-recent-note">← 新しい順</span>
      </div>
      <div className="stats-levels">
        {LEVELS.map((name, i) => {
          const lv = stats.byLevel.get(i)
          return (
            <div key={name} className="stats-level-row">
              <span className="stats-level-name">{name}</span>
              <span className="stats-bar" aria-hidden="true">
                <span
                  className="stats-bar-fill"
                  style={{ width: lv?.winRate != null ? `${Math.round(lv.winRate * 100)}%` : '0%' }}
                />
              </span>
              <span className="stats-level-detail">
                {lv ? `${lv.total}局 ${lv.wins}勝${lv.losses + lv.resigns}敗・${pct(lv.winRate)}` : 'まだ対局なし'}
              </span>
            </div>
          )
        })}
      </div>
      <p className="stats-note">保存中の棋譜（直近50局まで）から計算。勝率は投了も負けとして数えているよ。</p>
    </section>
  )
}

export default function RecordsScreen({ onHome, onOpen }: {
  onHome: () => void
  onOpen: (record: GameRecord) => void
}) {
  const [records, setRecords] = useState<GameRecord[]>(loadRecords)

  return (
    <div className="panel">
      <button className="back" onClick={onHome}>← ホーム</button>
      <h1>記録・棋譜</h1>
      <StatsCard records={records} />
      {records.length === 0 ? (
        <div className="card locked records-empty">
          <b>まだ棋譜がないよ</b>
          <p>対局を終えると、ここに棋譜が残るよ。一局打ってみよう！</p>
        </div>
      ) : (
        <>
          <p className="records-note">直近{records.length}局まで保存中。タップすると振り返れるよ。</p>
          {records.map((r) => (
            <div
              key={r.id}
              className="card record-card"
              onClick={() => onOpen(r)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter') onOpen(r) }}
            >
              <div className="record-main">
                <b className={r.result === 'win' ? 'record-win' : undefined}>
                  {r.result === 'win' ? '勝ち' : r.result === 'loss' ? '負け' : '投了'}
                  {r.result !== 'resign' && (
                    <span className="record-result">{resultLabel(r)}</span>
                  )}
                </b>
                <p>
                  {formatDate(r.date)}・CPU {LEVELS[r.level] ?? ''}・{r.moves}手
                </p>
              </div>
              <button
                className="record-delete"
                aria-label="この棋譜を削除"
                onClick={(e) => {
                  e.stopPropagation()
                  setRecords(deleteRecord(r.id))
                }}
              >
                削除
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
