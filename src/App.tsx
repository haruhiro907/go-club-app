import { useEffect, useRef, useState } from 'react'
import './App.css'
import Board, { type CandidateMark } from './components/Board'
import FeedbackBox from './components/FeedbackBox'
import ReviewScreen from './screens/ReviewScreen'
import {
  candidateChoose,
  cpuChoose,
  emptyBoard,
  estimate,
  tryMove,
  type BoardState,
  type Move,
  type Point,
} from './game/go'
import {
  chooseCpuMove,
  evaluate,
  evaluateCandidates,
  getKataGoStatus,
  preloadKataGo,
  scoreFromOwnership,
  subscribeKataGoStatus,
  type KataGoStatus,
} from './game/katago'
import {
  describeCandidate,
  makeCommentary,
  type Highlight,
  type Phase,
} from './game/commentary'

type Screen = 'home' | 'mode' | 'match' | 'end' | 'review'

const LINES = [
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

function ClubHome({ line, onTalk, onPlay, onFeedback, finished }: {
  line: number
  onTalk: () => void
  onPlay: () => void
  onFeedback: () => void
  finished: boolean
}) {
  const [portraitMissing, setPortraitMissing] = useState(false)

  return (
    <main className="club-home" aria-labelledby="club-heading">
      <header className="club-header">
        <div className="club-brand">
          <ClubMark />
          <div><b>囲碁部</b><span>GO CLUB</span></div>
        </div>
        <button className="club-feedback" onClick={onFeedback}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 5h16v11H9l-5 4V5Z" strokeLinejoin="round" /><path d="M8 9h8m-8 3h5" /></svg>
          改善ボックス
        </button>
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
          <p>はじめての囲碁も、ひとりじゃない。</p>
        </div>
        <div className="club-dialogue">
          <p className="club-speaker">囲碁部の仲間</p>
          <p className="club-line" aria-live="polite">{LINES[line]}</p>
          <button className="club-talk" onClick={onTalk}>
            話す <span aria-hidden="true">▸</span>
          </button>
        </div>
        <div className="club-scene-index" aria-hidden="true">01 <span /> CLUBROOM</div>
      </section>

      <div className="club-actions">
        <button className="club-play" onClick={onPlay}>
          <span className="club-play-icon"><ClubMark board /></span>
          <span className="club-play-copy"><strong>対局する</strong><span>CPU戦・9路盤・約5分</span></span>
          <span className="club-play-arrow" aria-hidden="true">→</span>
        </button>
        <section className="club-quest" aria-label="部活ミッション">
          <div className="club-quest-icon" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5">
              {finished ? <path d="m8 16 5 5L24 10" strokeWidth="2" /> : <><path d="m16 5 3.1 6.2 6.9 1-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3 1.2-6.9-5-4.9 6.9-1L16 5Z" strokeLinejoin="round" /><path d="M16 2v1m0 24v3" /></>}
            </svg>
          </div>
          <div><p className="club-quest-label">部活ミッション</p><p className="club-quest-name">一局打つ</p><p className="club-quest-reward">報酬：新しい表情</p></div>
          <span className="club-quest-count" aria-label={finished ? '1局達成' : '0局、目標1局'}>{finished ? '1 / 1' : '0 / 1'}</span>
        </section>
      </div>
    </main>
  )
}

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
  const [level, setLevel] = useState(1)
  const [game, setGame] = useState<Game>(newGame)
  const [say, setSay] = useState('よろしくね！黒番からどうぞ')
  const [highlights, setHighlights] = useState<Highlight[] | null>(null)
  const lastPhase = useRef<Phase | null>(null)
  const [candidates, setCandidates] = useState<CandidateMark[]>([])
  const [ownership, setOwnership] = useState<Float32Array | null>(null)
  // 警告マークの死に石判定・実況用に常時保持する ownership（黒視点、非表示）
  const [liveOwnership, setLiveOwnership] = useState<Float32Array | null>(null)
  const [kataStatus, setKataStatus] = useState<KataGoStatus>(getKataGoStatus)
  const [evaluating, setEvaluating] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [confirm, setConfirm] = useState<'pass' | 'resign' | null>(null)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [result, setResult] = useState({ title: '対局終了', text: '' })
  const gameRef = useRef(game)
  gameRef.current = game
  const sayRef = useRef(say)
  sayRef.current = say
  const timer = useRef<number | undefined>(undefined)
  const cpuSeq = useRef(0) // 投了・再開で古いCPU思考を無効化する
  // 実況・候補手・形勢で同じ評価結果を使い回す（言っていることが食い違わないように）。
  // 黒番評価を手数でキャッシュする。
  const evalCache = useRef<{ histLen: number; promise: Promise<Awaited<ReturnType<typeof evaluate>>> } | null>(null)
  const evaluateBlack = (g: Game) => {
    const histLen = g.history.length
    if (evalCache.current?.histLen === histLen) return evalCache.current.promise
    const promise = evaluate(g.board, 1, g.history, g.ko)
    evalCache.current = { histLen, promise }
    promise.catch(() => {
      if (evalCache.current?.histLen === histLen) evalCache.current = null
    })
    return promise
  }

  useEffect(() => () => window.clearTimeout(timer.current), [])

  // KataGoの読み込み状態を購読し、モード選択・対局画面で先読みする
  useEffect(() => subscribeKataGoStatus(setKataStatus), [])
  useEffect(() => {
    if (screen === 'mode' || screen === 'match') void preloadKataGo()
  }, [screen])

  const clearAssist = () => {
    setCandidates([])
    setOwnership(null)
  }

  // キャラの実況を更新する（着手ごと・状況変化時のみ）。
  // まず簡易評価で即出し、KataGoが使えれば形勢ベースの助言に差し替える。
  const updateCommentary = (g: Game) => {
    const c = makeCommentary(g.board, g.history.length, undefined, lastPhase.current)
    lastPhase.current = c.phase
    const kataReady = getKataGoStatus() === 'ready' && g.passes < 2
    // KataGoが使える局面では、状況説明系（focus）の文言は評価結果から作る
    // 精密版だけを出す。簡易版を先に出すと候補手と食い違って見えるため。
    // 危ない/取れるの警告は盤面判定で確定しているので即出す。
    const urgent = c.highlights.some((h) => h.tone !== 'focus')
    if (!kataReady || urgent) {
      setSay(c.text)
      setHighlights(c.highlights.length ? c.highlights : null)
    } else {
      setHighlights(null)
    }
    if (!kataReady) return
    const histLen = g.history.length
    const shownText = c.text
    void (async () => {
      try {
        const r = await evaluateBlack(g)
        // 局面が進んだら捨てる。吹き出しが変わっていたら実況だけ上書きしない
        if (histLen !== gameRef.current.history.length) return
        setLiveOwnership(r.ownership)
        if (urgent && sayRef.current !== shownText) return
        const top = r.candidates[0]
        const refined = makeCommentary(
          g.board,
          g.history.length,
          {
            scoreLead: r.scoreLead,
            winrate: r.winrate,
            topProb: top?.prob,
            topMove: top ? { x: top.x, y: top.y } : null,
            candidates: r.candidates,
            ownership: r.ownership,
          },
          lastPhase.current,
        )
        setSay(refined.text)
        setHighlights(refined.highlights.length ? refined.highlights : null)
      } catch {
        // 評価に失敗したら簡易評価の実況を出す
        if (histLen === gameRef.current.history.length && !urgent) {
          setSay(c.text)
          setHighlights(c.highlights.length ? c.highlights : null)
        }
      }
    })()
  }

  const startMatch = () => {
    window.clearTimeout(timer.current)
    cpuSeq.current++
    setGame(newGame())
    clearAssist()
    setLiveOwnership(null)
    evalCache.current = null
    setThinking(false)
    setHighlights(null)
    lastPhase.current = 'opening'
    setSay('よろしくね！隅や辺を広く打っていこう')
    setScreen('match')
  }

  // 終局判定。KataGoが使えれば ownership で数え、だめなら簡易計算
  const finish = async (g: Game) => {
    const seq = cpuSeq.current
    let diff = estimate(g.board)
    let judgedByKata = false
    if (getKataGoStatus() === 'ready') {
      try {
        const r = await evaluate(g.board, 1, g.history, g.ko)
        diff = scoreFromOwnership(r, 1)
        judgedByKata = true
      } catch {
        // 簡易計算のまま
      }
    }
    if (seq !== cpuSeq.current) return
    const abs = Math.abs(diff).toFixed(1)
    const note = judgedByKata ? '（KataGo判定）' : ''
    setResult(
      diff >= 0
        ? { title: `黒の${abs}目勝ち！`, text: `やったね！いい対局だったよ${note}` }
        : { title: `白の${abs}目勝ち`, text: `惜しかったね。振り返りで分かれ目を見よう${note}` },
    )
    setScreen('end')
  }

  // プレイヤー（黒）の手のあと、CPU（白）が打つ。
  // KataGo準備OKなら policy サンプリング（強さで温度が変わる）、
  // 未読み込み・失敗時は簡易CPUにフォールバックして対局を止めない。
  const cpuTurn = (g: Game) => {
    setThinking(true)
    const seq = ++cpuSeq.current
    void (async () => {
      // 考えてる感のための最小待ち（評価と並行）
      const wait = new Promise((res) => { timer.current = window.setTimeout(res, 450) })
      let pick: Point | null = null
      let decided = false
      if (getKataGoStatus() === 'ready') {
        try {
          const last = g.history[g.history.length - 1]
          const r = await evaluate(g.board, 2, g.history, g.ko)
          pick = chooseCpuMove(r, level, !!last && 'pass' in last)
          decided = true
        } catch {
          decided = false
        }
      } else {
        void preloadKataGo()
      }
      if (!decided) {
        const last = g.history[g.history.length - 1]
        pick = cpuChoose(g.board, g.ko, level, !!last && 'pass' in last)
      }
      await wait
      if (seq !== cpuSeq.current) return
      let next: Game
      if (!pick) {
        next = {
          ...g,
          passes: g.passes + 1,
          ko: null,
          history: [...g.history, { pass: true, color: 2 }],
          scoreHist: [...g.scoreHist, estimate(g.board)],
        }
        // 実況は下の updateCommentary で出す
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
        // 実況は下の updateCommentary で出す
      }
      setGame(next)
      setThinking(false)
      if (next.passes >= 2) {
        // 両者パスで終局
        setHighlights(null)
        void finish(next)
      } else if (!pick) {
        // CPUがパスした。プレイヤーもパスすれば終局することを伝える
        setHighlights(null)
        setSay('CPUがパスしたよ。もう打つところがなければ、パスで終局だよ')
      } else {
        updateCommentary(next)
      }
    })()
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
    clearAssist()
    setLiveOwnership(null)
    setHighlights(null)
    setSay(
      r.captured.length
        ? `やった、白石${r.captured.length}個取れたね！`
        : 'いい手だね。次は白の番',
    )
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
    clearAssist()
    setHighlights(null)
    setSay('パスしたね')
    if (next.passes >= 2) void finish(next)
    else cpuTurn(next)
  }

  const resign = () => {
    window.clearTimeout(timer.current)
    cpuSeq.current++
    setThinking(false)
    setResult({ title: '投了', text: 'おつかれさま。振り返りで次に活かそう！' })
    setScreen('end')
  }

  // 「候補手」: KataGo候補手（上位3手）。未読み込み・失敗時は簡易評価にフォールバック
  const think = async () => {
    if (thinking || evaluating) return
    if (kataStatus !== 'ready') {
      void preloadKataGo()
      const c = candidateChoose(game.board, game.ko)
      setCandidates(c ? [c] : [])
      if (c) setHighlights([{ points: [c], tone: 'focus' }])
      setSay(
        c
          ? `${describeCandidate(game.board, c, liveOwnership)}（簡易評価）`
          : '打てるところがないみたい',
      )
      return
    }
    const histLen = game.history.length
    setEvaluating(true)
    try {
      // 候補手は1手先まで評価して並べ替える（寄せの精度対策）
      const { base, candidates: top, passRecommended } =
        await evaluateCandidates(game.board, 1, game.history, game.ko)
      if (histLen !== game.history.length) return
      setCandidates(top)
      setLiveOwnership(base.ownership)
      setSay(
        passRecommended
          ? 'もう大きなところはなさそう。パスで終局してもいいよ'
          : top.length
            ? describeCandidate(game.board, top[0], base.ownership)
            : '打てるところがないみたい',
      )
      if (top.length) setHighlights([{ points: [top[0]], tone: 'focus' }])
    } catch {
      const c = candidateChoose(game.board, game.ko)
      setCandidates(c ? [c] : [])
      if (c) setHighlights([{ points: [c], tone: 'focus' }])
      setSay(
        c
          ? `${describeCandidate(game.board, c, liveOwnership)}（簡易評価）`
          : '打てるところがないみたい',
      )
    } finally {
      setEvaluating(false)
    }
  }

  // 「形勢」: KataGoの勝率・目数差＋ownershipで陣地を色付け。フォールバックあり
  const look = async () => {
    if (thinking || evaluating) return
    if (kataStatus !== 'ready') {
      void preloadKataGo()
      const e = estimate(game.board)
      setSay(
        (e >= 0
          ? `形勢は黒が約${e.toFixed(1)}目リードだよ`
          : `形勢は白が約${Math.abs(e).toFixed(1)}目リードだよ`) +
          '（簡易評価）',
      )
      return
    }
    const histLen = game.history.length
    setEvaluating(true)
    try {
      const r = await evaluateBlack(game)
      if (histLen !== game.history.length) return
      setOwnership(r.ownership) // 黒番評価なので黒視点のまま
      setLiveOwnership(r.ownership)
      const lead =
        r.scoreLead >= 0
          ? `黒が${r.scoreLead.toFixed(1)}目リード`
          : `白が${Math.abs(r.scoreLead).toFixed(1)}目リード`
      setSay(`黒の勝率${Math.round(r.winrate * 100)}%・${lead}だよ`)
    } catch {
      const e = estimate(game.board)
      setSay(
        (e >= 0
          ? `形勢は黒が約${e.toFixed(1)}目リードだよ`
          : `形勢は白が約${Math.abs(e).toFixed(1)}目リードだよ`) +
          '（簡易評価）',
      )
    } finally {
      setEvaluating(false)
    }
  }

  return (
    <div className={screen === 'home' ? 'phone phone--club' : 'phone'}>
      {screen === 'home' && (
        <ClubHome
          line={line}
          onTalk={() => setLine((current) => (current + 1) % LINES.length)}
          onPlay={() => setScreen('mode')}
          onFeedback={() => setFeedbackOpen(true)}
          finished={result.text !== ''}
        />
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
              <div className="turn-info">
                {thinking ? (
                  <span className="thinking">思考中<span className="dots"><i>.</i><i>.</i><i>.</i></span></span>
                ) : 'あなたの番'}
              </div>
            </div>
            <div className="say">{say}</div>
            <div className="facewrap"><img src="/character.jpg" alt="" /></div>
          </div>
          <div className="boardwrap">
            <Board board={game.board} lastMove={game.lastMove} candidates={candidates}
              ownership={ownership} atariOwnership={liveOwnership}
              showAtari highlights={highlights} onTap={tapBoard} />
          </div>
          <div className="score">
            ● 黒の取石 {game.captures[1]}　・　○ 白の取石 {game.captures[2]}
          </div>
          {(evaluating || kataStatus === 'loading' || kataStatus === 'error') && (
            <div className="kata-status">
              {evaluating ? '評価中…' : kataStatus === 'loading' ? '読み込み中…' : '簡易評価で対局中'}
            </div>
          )}
          <div className="assistbtns">
            <button className="think" onClick={think} disabled={evaluating}>✦ 候補手</button>
            <button className="look" onClick={look} disabled={evaluating}>▦ 形勢</button>
          </div>
          {confirm && (
            <div className="confirm-overlay" onClick={() => setConfirm(null)}>
              <div className="confirm-box" onClick={(e) => e.stopPropagation()}>
                <p>{confirm === 'pass' ? '本当にパスしますか？' : '本当に投了しますか？'}</p>
                <div className="confirm-btns">
                  <button className="confirm-yes" onClick={() => {
                    const a = confirm
                    setConfirm(null)
                    if (a === 'pass') pass()
                    else resign()
                  }}>はい</button>
                  <button className="confirm-no" onClick={() => setConfirm(null)}>やめる</button>
                </div>
              </div>
            </div>
          )}
          <div className="smallbtns">
            <button onClick={() => !thinking && setConfirm('pass')} aria-label="パス" title="パス"><span>⤼</span>パス</button>
            <button onClick={() => setConfirm('resign')} aria-label="投了" title="投了"><span>⚑</span>投了</button>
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
          <button className="bigbtn" onClick={() => setScreen('review')}>振り返る</button>
          <button className="subbtn" onClick={startMatch}>もう一局</button>
          <button className="subbtn" onClick={() => setFeedbackOpen(true)}>✎ 改善ボックスに意見を送る</button>
          <button className="subbtn" onClick={() => setScreen('home')}>ホームへ</button>
        </div>
      )}

      {screen === 'review' && (
        <ReviewScreen
          history={game.history}
          scoreHist={game.scoreHist}
          kataStatus={kataStatus}
          onHome={() => setScreen('home')}
          onRematch={startMatch}
        />
      )}

      {feedbackOpen && (
        <FeedbackBox screen={screen} onClose={() => setFeedbackOpen(false)} />
      )}
    </div>
  )
}
