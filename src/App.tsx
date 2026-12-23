import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import Board from './components/Board'
import {
  atariPoints,
  boardAt,
  candidateChoose,
  cpuChoose,
  emptyBoard,
  estimate,
  tryMove,
  type BoardState,
  type Move,
  type Point,
} from './game/go'

type Screen = 'home' | 'mode' | 'match' | 'end' | 'review'

const LINES = [
  '部室へようこそ！一局どう？',
  '今日の詰碁、もう解いた？',
  '11路盤は卒業先だよ',
  '負けても大丈夫、振り返ろう',
]
const LEVELS = ['入門', '初級', '中級', '上級']

interface Game {
  board: BoardState
  ko: Point | null
  captures: { 1: number; 2: number }
  history: Move[]
  scoreHist: number[]
  passes: number
  lastMove: Point | null
}

const newGame = (): Game => ({
  board: emptyBoard(),
  ko: null,
  captures: { 1: 0, 2: 0 },
  history: [],
  scoreHist: [0],
  passes: 0,
  lastMove: null,
})

export default function App() {
  const [screen, setScreen] = useState<Screen>('home')
  const [line, setLine] = useState(0)
  const [toast, setToast] = useState('')
  const [level, setLevel] = useState(1)
  const [game, setGame] = useState<Game>(newGame)
  const [say, setSay] = useState('よろしくね！黒番からどうぞ')
  const [candidate, setCandidate] = useState<Point | null>(null)
  const [thinking, setThinking] = useState(false)
  const [result, setResult] = useState({ title: '対局終了', text: '' })
  const [revIdx, setRevIdx] = useState(0)
  const timer = useRef<number | undefined>(undefined)

  const show = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(''), 1600)
  }

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const startMatch = () => {
    window.clearTimeout(timer.current)
    setGame(newGame())
    setCandidate(null)
    setThinking(false)
    setSay('よろしくね！黒番からどうぞ')
    setScreen('match')
  }

  const finish = (g: Game) => {
    const diff = estimate(g.board)
    const abs = Math.abs(diff).toFixed(1)
    setResult(
      diff >= 0
        ? { title: `黒の${abs}目勝ち！`, text: 'やったね！いい対局だったよ' }
        : { title: `白の${abs}目勝ち`, text: '惜しかったね。振り返りで分かれ目を見よう' },
    )
    setScreen('end')
  }

  // プレイヤー（黒）の手のあと、CPU（白）が打つ
  const cpuTurn = (g: Game) => {
    setThinking(true)
    timer.current = window.setTimeout(() => {
      const pick = cpuChoose(g.board, g.ko, level)
      let next: Game
      if (!pick) {
        next = {
          ...g,
          passes: g.passes + 1,
          ko: null,
          history: [...g.history, { pass: true, color: 2 }],
          scoreHist: [...g.scoreHist, estimate(g.board)],
        }
        setSay('白はパスしたよ')
      } else {
        const r = tryMove(g.board, pick.x, pick.y, 2, g.ko)!
        next = {
          ...g,
          board: r.board,
          ko: r.ko,
          captures: { ...g.captures, 2: g.captures[2] + r.captured.length },
          passes: 0,
          lastMove: pick,
          history: [...g.history, { x: pick.x, y: pick.y, color: 2 }],
          scoreHist: [...g.scoreHist, estimate(r.board)],
        }
        setSay(atariPoints(r.board, 1).length ? 'ここ、切られそうだよ' : 'あなたの番だよ')
      }
      setGame(next)
      setThinking(false)
      if (next.passes >= 2) finish(next)
    }, 450)
  }

  const tapBoard = (x: number, y: number) => {
    if (thinking) return
    const r = tryMove(game.board, x, y, 1, game.ko)
    if (!r) {
      setSay('そこには打てないよ')
      return
    }
    const next: Game = {
      ...game,
      board: r.board,
      ko: r.ko,
      captures: { ...game.captures, 1: game.captures[1] + r.captured.length },
      passes: 0,
      lastMove: { x, y },
      history: [...game.history, { x, y, color: 1 }],
      scoreHist: [...game.scoreHist, estimate(r.board)],
    }
    setGame(next)
    setCandidate(null)
    setSay(atariPoints(r.board, 1).length ? 'ここ、切られそうだよ' : 'いい手だね。次は白の番')
    cpuTurn(next)
  }

  const pass = () => {
    if (thinking) return
    const next: Game = {
      ...game,
      passes: game.passes + 1,
      ko: null,
      history: [...game.history, { pass: true, color: 1 }],
      scoreHist: [...game.scoreHist, estimate(game.board)],
    }
    setGame(next)
    setCandidate(null)
    setSay('パスしたね')
    if (next.passes >= 2) finish(next)
    else cpuTurn(next)
  }

  const resign = () => {
    window.clearTimeout(timer.current)
    setThinking(false)
    setResult({ title: '投了', text: 'おつかれさま。振り返りで次に活かそう！' })
    setScreen('end')
  }

  const think = () => {
    const c = candidateChoose(game.board, game.ko)
    setCandidate(c)
    setSay(c ? 'おすすめは光ってるところだよ' : '打てるところがないみたい')
  }

  const look = () => {
    const e = estimate(game.board)
    setSay(
      e >= 0
        ? `形勢は黒が約${e.toFixed(1)}目リードだよ`
        : `形勢は白が約${Math.abs(e).toFixed(1)}目リードだよ`,
    )
  }

  // ---- 振り返り ----
  const turningPoint = useMemo(() => {
    let tp = 0
    let big = 0
    for (let i = 1; i < game.scoreHist.length; i++) {
      const d = Math.abs(game.scoreHist[i] - game.scoreHist[i - 1])
      if (d > big) { big = d; tp = i }
    }
    return tp
  }, [game.scoreHist])

  const reviewBoard = useMemo(() => boardAt(game.history, revIdx), [game.history, revIdx])
  const reviewLast = useMemo<Point | null>(() => {
    if (revIdx === 0) return null
    const h = game.history[revIdx - 1]
    return 'pass' in h ? null : { x: h.x, y: h.y }
  }, [game.history, revIdx])

  const graphPoints = useMemo(() => {
    const max = Math.max(10, ...game.scoreHist.map(Math.abs))
    return game.scoreHist
      .map((v, i) => {
        const px = game.scoreHist.length < 2 ? 4 : (i / (game.scoreHist.length - 1)) * 390 + 4
        const py = 45 - (v / max) * 38
        return `${px},${py}`
      })
      .join(' ')
  }, [game.scoreHist])

  const openReview = () => {
    setRevIdx(game.history.length)
    setScreen('review')
  }

  return (
    <div className="phone">
      {screen === 'home' && (
        <>
          <div className="bg" />
          <div className="shade" />
          <header className="topbar">
            <div className="rankbadge"><b>5級</b><small>段級</small></div>
            <div className="coinbar">● 1,250</div>
            <div className="clubname">囲碁部<small>GO CLUB</small></div>
          </header>
          <div className="bubble">{LINES[line]}</div>
          <img className="char" src="/character.jpg" alt="キャラクター"
            onClick={() => setLine((line + 1) % LINES.length)} />
          <div className="side left">
            <button className="icon" onClick={() => show('本日の詰碁：1問解けるよ')}>詰碁</button>
            <button className="icon" onClick={() => show('記録：対局履歴')}>記録</button>
          </div>
          <div className="side right">
            <button className="icon" onClick={() => show('衣装：あと1局で解放')}>衣装</button>
            <button className="icon" onClick={() => show('設定')}>設定</button>
          </div>
          <div className="unlock">
            <b>あと1局</b>で新しい表情が解放
            <div className="bar"><i /></div>
          </div>
          <button className="play" onClick={() => setScreen('mode')}>
            対局する<small>9路盤・約5分</small>
          </button>
          <nav className="tabs">
            <button className="tab on"><span>⌂</span>ホーム</button>
            <button className="tab" onClick={() => show('キャラ一覧へ')}><span>✿</span>キャラ</button>
            <button className="tab" onClick={() => show('記録へ')}><span>☰</span>記録</button>
            <button className="tab" onClick={() => show('設定へ')}><span>⚙</span>設定</button>
          </nav>
        </>
      )}

      {screen === 'mode' && (
        <div className="panel">
          <button className="back" onClick={() => setScreen('home')}>← ホーム</button>
          <h1>対局モード</h1>
          <div className="card recommended" onClick={startMatch}>
            <b>CPU戦 ・ 9路盤</b>
            <p>約5分。アシスト付きで打てるよ。</p>
          </div>
          <div className="card locked">
            <b>🔒 CPU戦 ・ 11路盤</b>
            <p>卒業先。9路に慣れたら解放されるよ。</p>
          </div>
          <div className="card locked">
            <b>オンライン対局</b>
            <p>近日公開</p>
          </div>
          <h1 className="subhead">CPUの強さ</h1>
          <div className="strength">
            {LEVELS.map((name, i) => (
              <button key={name} className={level === i ? 'on' : ''} onClick={() => setLevel(i)}>
                {name}
              </button>
            ))}
          </div>
        </div>
      )}

      {screen === 'match' && (
        <div className="match-screen">
          <div className="cpucard">
            <div className="info">
              <b>CPU</b> <span className="cpu-level">{LEVELS[level]}</span>
              <div className="turn-info">{thinking ? '相手の手番' : 'あなたの番'}</div>
            </div>
            <div className="say">{say}</div>
            <img className="face" src="/character.jpg" alt="" />
          </div>
          <div className="boardwrap">
            <Board board={game.board} lastMove={game.lastMove} candidate={candidate}
              showAtari onTap={tapBoard} />
          </div>
          <div className="score">
            黒 アゲハマ {game.captures[1]} ・ 白 アゲハマ {game.captures[2]}
          </div>
          <div className="legend">
            <div>✦ 候補手<br /><span>おすすめの手</span></div>
            <div className="legend-danger">◎ 切られそう<br /><span>取られる危険</span></div>
            <div>▦ 陣地<br /><span>形勢の目安</span></div>
          </div>
          <div className="assistbtns">
            <button className="think" onClick={think}>💡 考える</button>
            <button className="look" onClick={look}>盤面を見る</button>
          </div>
          <div className="matchbtns">
            <button onClick={pass}>パス</button>
            <button onClick={resign}>投了</button>
          </div>
        </div>
      )}

      {screen === 'end' && (
        <div className="panel end-panel">
          <img className="endchar" src="/character.jpg" alt="" />
          <h1>{result.title}</h1>
          <p className="end-text">{result.text}</p>
          <div className="unlock static">
            <b>新しい表情が解放された！</b>
            <div className="bar"><i className="full" /></div>
          </div>
          <button className="bigbtn" onClick={openReview}>振り返る</button>
          <button className="subbtn" onClick={startMatch}>もう一局</button>
          <button className="subbtn" onClick={() => setScreen('home')}>ホームへ</button>
        </div>
      )}

      {screen === 'review' && (
        <div className="match-screen">
          <div className="matchtop">
            <img className="face" src="/character.jpg" alt="" />
            <div className="say">
              {revIdx === turningPoint && turningPoint
                ? 'ここが分かれ目だったよ'
                : '振り返ろう。分かれ目は赤い点だよ'}
            </div>
          </div>
          <div className="boardwrap">
            <Board board={reviewBoard} lastMove={reviewLast} />
          </div>
          <svg className="graph" viewBox="0 0 398 90" preserveAspectRatio="none">
            <line x1="0" y1="45" x2="398" y2="45" stroke="rgba(255,255,255,.35)" />
            <polyline points={graphPoints} fill="none" stroke="#c9a45c" strokeWidth="2.5" />
            {turningPoint > 0 && (
              <circle
                cx={(turningPoint / Math.max(1, game.scoreHist.length - 1)) * 390 + 4}
                cy={45 - (game.scoreHist[turningPoint] /
                  Math.max(10, ...game.scoreHist.map(Math.abs))) * 38}
                r="5" fill="#e5484d"
              />
            )}
          </svg>
          <div className="score">
            {revIdx}手目 / 全{game.history.length}手　目数差{' '}
            {game.scoreHist[revIdx] >= 0 ? '黒+' : '白+'}
            {Math.abs(game.scoreHist[revIdx] ?? 0).toFixed(1)}
          </div>
          <div className="matchbtns">
            <button onClick={() => setRevIdx(Math.max(0, revIdx - 1))}>◀ 戻る</button>
            <button onClick={() => setRevIdx(Math.min(game.history.length, revIdx + 1))}>進む ▶</button>
            <button onClick={() => setScreen('home')}>ホームへ</button>
          </div>
          <input
            type="range" className="rev-slider" min={0} max={game.history.length} value={revIdx}
            onChange={(e) => setRevIdx(Number(e.target.value))}
          />
        </div>
      )}

      {toast && <div className="toast show">{toast}</div>}
    </div>
  )
}
