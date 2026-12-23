import { useState } from 'react'
import { emptyBoard, tryMove, type BoardState, type Move, type Point } from '../game/go'
import { evaluate, type KataGoResult } from '../game/katago'

const COLS = 'ABCDEFGHJ'
// サンプル局面: 黒が右上、白が左下に地模様
const SAMPLE: Move[] = [
  { x: 6, y: 2, color: 1 }, { x: 2, y: 6, color: 2 },
  { x: 2, y: 2, color: 1 }, { x: 6, y: 6, color: 2 },
  { x: 4, y: 4, color: 1 }, { x: 3, y: 3, color: 2 },
  { x: 5, y: 5, color: 1 }, { x: 5, y: 3, color: 2 },
]

function buildSample(): { board: BoardState; ko: Point | null } {
  let board = emptyBoard()
  let ko: Point | null = null
  for (const m of SAMPLE) {
    if ('pass' in m) continue
    const r = tryMove(board, m.x, m.y, m.color, ko)
    if (r) { board = r.board; ko = r.ko }
  }
  return { board, ko }
}

export default function KataGoExperiment() {
  const [result, setResult] = useState<KataGoResult | null>(null)
  const [status, setStatus] = useState('未実行')
  const [runs, setRuns] = useState<number[]>([])

  const run = async () => {
    setStatus('モデル読み込み・評価中…')
    try {
      const { board, ko } = buildSample()
      const r = await evaluate(board, 1, SAMPLE, ko)
      setResult(r)
      setRuns((prev) => [...prev, r.evalMs])
      setStatus('完了')
    } catch (e) {
      setStatus(`失敗: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  return (
    <main style={{ padding: 24, color: '#fff', background: '#0D1526', minHeight: '100dvh' }}>
      <h1>KataGo ブラウザ実行 実証</h1>
      <p>9路盤サンプル局面（8手進行、黒番）を b10c128 ONNXモデルで評価します。</p>
      <button onClick={run} style={{ padding: '12px 24px', fontSize: 16 }}>評価する</button>
      <p>{status}</p>
      {result && (
        <div>
          <p>バックエンド: {result.backend}</p>
          <p>初回ロード: {result.loadMs.toFixed(0)} ms / 評価: {result.evalMs.toFixed(1)} ms</p>
          <p>評価時間の履歴: {runs.map((t) => t.toFixed(1)).join(', ')} ms</p>
          <p>黒の勝率: {(result.winrate * 100).toFixed(1)}%</p>
          <p>目数差（黒視点）: {result.scoreLead.toFixed(1)} 目</p>
          <h2>候補手</h2>
          <ol>
            {result.candidates.map((c) => (
              <li key={`${c.x}-${c.y}`}>{COLS[c.x]}{9 - c.y}: {(c.prob * 100).toFixed(1)}%</li>
            ))}
          </ol>
          <p>パス: {(result.passProb * 100).toFixed(2)}%</p>
        </div>
      )}
    </main>
  )
}
