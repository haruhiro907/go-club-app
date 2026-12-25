import { useState } from 'react'
import { deleteRecord, loadRecords, resultLabel, type GameRecord } from '../game/records'
import { LEVELS } from './ModeScreen'

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function RecordsScreen({ onHome, onOpen }: {
  onHome: () => void
  onOpen: (record: GameRecord) => void
}) {
  const [records, setRecords] = useState<GameRecord[]>(loadRecords)

  return (
    <div className="panel">
      <button className="back" onClick={onHome}>← ホーム</button>
      <h1>棋譜</h1>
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
