import { useEffect, useRef, useState } from 'react'
import './App.css'
import { type CandidateMark } from './components/Board'
import FeedbackBox from './components/FeedbackBox'
import Settings, { cpuWaitMs, loadCpuSpeed, saveCpuSpeed, type CpuSpeed } from './components/Settings'
import Onboarding, { shouldShowOnboarding } from './components/Onboarding'
import HomeScreen, { LINES } from './screens/HomeScreen'
import ModeScreen, { LEVELS } from './screens/ModeScreen'
import MatchScreen from './screens/MatchScreen'
import EndScreen from './screens/EndScreen'
import ReviewScreen from './screens/ReviewScreen'
import RecordsScreen from './screens/RecordsScreen'
import StoryScreen from './screens/StoryScreen'
import { loadStoryProgress, storyHomeText, type StoryProgress } from './game/story'
import { addRecord, loadRecords, type GameRecord } from './game/records'
import { computeMissions, recordMissionEvent, type Mission } from './game/missions'
import {
  computeUnlocks,
  selectStoneSkin,
  type StoneSkin,
  type UnlockStatus,
} from './game/unlocks'
import {
  candidateChoose,
  cpuChoose,
  emptyBoard,
  estimate,
  scoreBreakdownText,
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
import { trackEvent } from './game/analytics'
import {
  describeCandidate,
  makeCommentary,
  placeName,
  type Highlight,
  type Phase,
} from './game/commentary'

type Screen = 'home' | 'mode' | 'match' | 'end' | 'review' | 'records' | 'story'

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

// 対局状態の保存（Safariのタブ再読み込み・誤リロード対策）。
// 棋譜とレベルだけ保存し、復帰時に盤面を再現する。
const SAVE_KEY = 'go-club-save-v1'
interface SavedGame { level: number; history: Move[]; scoreHist: number[] }
function loadSave(): SavedGame | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as SavedGame
    if (!Array.isArray(v.history) || !v.history.length) return null
    return v
  } catch { return null }
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY) } catch { /* 無視 */ } }
// 棋譜を再生して対局状態を復元する。打てない手が混ざっていたら null
function replayGame(history: Move[], scoreHist: number[]): Game | null {
  let g = newGame()
  for (const h of history) {
    if ('pass' in h) {
      g = { ...g, passes: g.passes + 1, ko: null, history: [...g.history, h] }
      continue
    }
    const r = tryMove(g.board, h.x, h.y, h.color, g.ko)
    if (!r) return null
    g = {
      ...g, board: r.board, ko: r.ko, passes: 0, lastMove: { x: h.x, y: h.y },
      captures: { ...g.captures, [h.color]: g.captures[h.color] + r.captured.length },
      history: [...g.history, h],
    }
  }
  g.scoreHist = Array.isArray(scoreHist) && scoreHist.length === history.length + 1
    ? scoreHist : [0, ...history.map(() => estimate(g.board))]
  return g
}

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
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [cpuSpeed, setCpuSpeed] = useState<CpuSpeed>(loadCpuSpeed)
  const cpuSpeedRef = useRef(cpuSpeed)
  cpuSpeedRef.current = cpuSpeed
  // 初回だけ表示する案内（localStorageに表示済みフラグ）
  const [onboardingOpen, setOnboardingOpen] = useState(shouldShowOnboarding)
  const [result, setResult] = useState({ title: '対局終了', text: '' })
  const [saved, setSaved] = useState<SavedGame | null>(loadSave)
  const [recordCount, setRecordCount] = useState(() => loadRecords().length)
  const [winCount, setWinCount] = useState(() => loadRecords().filter((r) => r.result === 'win').length)
  const refreshRecordCounts = () => {
    const records = loadRecords()
    setRecordCount(records.length)
    setWinCount(records.filter((r) => r.result === 'win').length)
  }
  const [storyProgress, setStoryProgress] = useState<StoryProgress>(loadStoryProgress)
  // 部活ミッション。初回計算で既に達成している分は褒め表示を出さない
  const [missions, setMissions] = useState<Mission[]>(() => computeMissions(loadRecords()).missions)
  const [missionPraise, setMissionPraise] = useState<string | null>(null)
  const praiseTimer = useRef<number | undefined>(undefined)
  // 解放要素（石スキン）。初回計算で既に解放している分はお祝いを出さない
  const [unlocks, setUnlocks] = useState<UnlockStatus[]>(() => computeUnlocks(loadRecords()).statuses)
  const [skin, setSkin] = useState<StoneSkin>(() => computeUnlocks(loadRecords()).selected)
  const [unlockPraise, setUnlockPraise] = useState<string | null>(null)
  const unlockTimer = useRef<number | undefined>(undefined)
  const refreshUnlocks = () => {
    const { statuses, newlyUnlocked, selected } = computeUnlocks(loadRecords())
    setUnlocks(statuses)
    setSkin(selected)
    if (newlyUnlocked.length) {
      const names = newlyUnlocked.map((i) => `「${i.name}」`).join('と')
      setUnlockPraise(`${names}が解放されたよ！設定から着せ替えできるよ`)
      window.clearTimeout(unlockTimer.current)
      unlockTimer.current = window.setTimeout(() => setUnlockPraise(null), 6000)
    }
  }
  const refreshMissions = () => {
    const { missions: next, newlyDone } = computeMissions(loadRecords())
    setMissions(next)
    if (newlyDone.length) {
      const names = newlyDone.map((m) => `「${m.name}」`).join('と')
      setMissionPraise(`${names}、すごいね！よく頑張ったね！`)
      window.clearTimeout(praiseTimer.current)
      praiseTimer.current = window.setTimeout(() => setMissionPraise(null), 5000)
    }
    refreshUnlocks()
  }
  // 振り返りの戻り先（終局画面からか、棋譜一覧からか）と再マウント用キー
  const [reviewFrom, setReviewFrom] = useState<'end' | 'records'>('end')
  const [reviewKey, setReviewKey] = useState(0)
  const recordedRef = useRef(false) // 同じ対局を二重に棋譜保存しない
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

  useEffect(() => () => { window.clearTimeout(timer.current); window.clearTimeout(praiseTimer.current); window.clearTimeout(unlockTimer.current) }, [])

  // KataGoの読み込み状態を購読し、モード選択・対局画面で先読みする
  useEffect(() => subscribeKataGoStatus(setKataStatus), [])
  useEffect(() => {
    if (screen === 'mode' || screen === 'match') void preloadKataGo()
  }, [screen])

  // ホームに戻るたびにミッション進捗を再計算する（日付変更・棋譜削除に追随）
  useEffect(() => {
    if (screen === 'home') refreshMissions()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen])

  // 対局中は棋譜を保存する。終局（両者パス）したら消す
  useEffect(() => {
    if (screen !== 'match' || !game.history.length) return
    if (game.passes >= 2) { clearSave(); setSaved(null); return }
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ level, history: game.history, scoreHist: game.scoreHist }))
    } catch { /* 保存できなくても対局は続ける */ }
  }, [screen, game, level])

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
        // 自動表示のアシスト判定（急所1手／二択2手）を候補手リングで出す。
        // 候補なし・警告時はリングを出さない（！・◎マークは常時表示のまま）。
        setCandidates(
          refined.assist
            ? refined.assist.points.map((pt) => ({
                ...pt,
                style:
                  refined.assist!.kind === 'kyusho'
                    ? ('kyusho' as const)
                    : ('choice' as const),
              }))
            : [],
        )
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
    recordedRef.current = false
    clearSave(); setSaved(null)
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
    trackEvent('match_start', { level })
    setScreen('match')
  }

  // 保存された対局へ戻る
  const resumeMatch = () => {
    recordedRef.current = false
    if (!saved) return
    const g = replayGame(saved.history, saved.scoreHist)
    if (!g) { clearSave(); setSaved(null); return }
    window.clearTimeout(timer.current)
    cpuSeq.current++
    setLevel(saved.level)
    setGame(g)
    clearAssist(); setLiveOwnership(null); evalCache.current = null
    setHighlights(null); lastPhase.current = null
    setScreen('match')
    const last = g.history[g.history.length - 1]
    if (last && last.color === 1) {
      // 黒の手で止まっていたらCPUの番から再開
      setSay('おかえり！続きからだね')
      cpuTurn(g)
    } else {
      setThinking(false)
      setSay('おかえり！続きからだね。黒番どうぞ')
    }
  }

  // 終局判定。KataGoが使えれば ownership で数え、だめなら簡易計算
  const finish = async (g: Game) => {
    clearSave(); setSaved(null)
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
    if (!recordedRef.current) {
      recordedRef.current = true
      addRecord({
        level,
        result: diff >= 0 ? 'win' : 'loss',
        diff,
        history: g.history,
        scoreHist: g.scoreHist,
      })
      refreshRecordCounts()
      refreshMissions()
    }
    trackEvent('match_complete', {
      level,
      result: diff >= 0 ? 'win' : 'loss',
      moves: g.history.length,
    })
    const abs = Math.abs(diff).toFixed(1)
    const note = judgedByKata ? '（KataGo判定）' : ''
    setResult(
      diff >= 0
        ? {
            title: `黒の${abs}目勝ち！`,
            text:
              diff >= 10
                ? `すごい！完勝だね！本当によく打ったよ。振り返りで、得した分かれ目を見てみよう${note}`
                : `やったね！おめでとう！いい対局だったよ。振り返りで、得した分かれ目を見てみよう${note}`,
          }
        : {
            title: `白の${abs}目勝ち`,
            text: `惜しかったね。でも良かった手もたくさんあったよ。振り返りで見てみよう${note}`,
          },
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
      // 考えてる感のための最小待ち（評価と並行）。設定で速さを選べる。
      const wait = new Promise((res) => { timer.current = window.setTimeout(res, cpuWaitMs(cpuSpeedRef.current)) })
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
      // 打てない点（コウ・占有・自殺手等）を選んでいたら簡易CPUに差し替え、
      // それでも打てなければパスにして対局を止めない
      if (pick && !tryMove(g.board, pick.x, pick.y, 2, g.ko)) {
        const last = g.history[g.history.length - 1]
        pick = cpuChoose(g.board, g.ko, level, !!last && 'pass' in last)
        if (pick && !tryMove(g.board, pick.x, pick.y, 2, g.ko)) pick = null
      }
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
        const r = tryMove(g.board, pick.x, pick.y, 2, g.ko)
        if (!r) { setThinking(false); return } // 念のための最終防衛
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

  // 「1手戻る」: 直前のCPUの手と自分の手を戻して、自分の手番に戻る
  const canUndo = !thinking && game.history.length >= 2
  const undo = () => {
    if (!canUndo) return
    const hist = game.history
    // 自分の手番（最後が白）なら2手、そうでなければ1手だけ戻す
    const remove = hist[hist.length - 1].color === 2 ? 2 : 1
    const newHistory = hist.slice(0, hist.length - remove)
    const next = replayGame(newHistory, game.scoreHist.slice(0, newHistory.length + 1))
    if (!next) return
    cpuSeq.current++
    setGame(next)
    clearAssist()
    setLiveOwnership(null)
    evalCache.current = null
    setHighlights(null)
    lastPhase.current = null
    if (!newHistory.length) { clearSave(); setSaved(null) }
    setSay('1手戻したよ。もう一度考えてみよう')
  }

  const resign = () => {
    if (!recordedRef.current) {
      recordedRef.current = true
      addRecord({
        level,
        result: 'resign',
        diff: null,
        history: game.history,
        scoreHist: game.scoreHist,
      })
      refreshRecordCounts()
      refreshMissions()
    }
    clearSave(); setSaved(null)
    window.clearTimeout(timer.current)
    cpuSeq.current++
    setThinking(false)
    trackEvent('match_complete', { level, result: 'resign', moves: game.history.length })
    setResult({ title: '投了', text: 'おつかれさま。良かった手も振り返って、次に活かそう！' })
    setScreen('end')
  }

  // 「候補手」ボタン: 押したときは従来どおり、1手先読みで順位付けした
  // 金・銀・銅の候補手を表示する（2026-12-25方針）。
  // 自動実況のほうは急所だけ／二択／候補なしの判定のまま。
  // 危ない石・取れる石のマークは常時表示のまま。
  const think = async () => {
    if (thinking || evaluating) return
    trackEvent('assist_candidates', { level })
    recordMissionEvent('assist'); refreshMissions()
    if (kataStatus !== 'ready') {
      void preloadKataGo()
      const c = candidateChoose(game.board, game.ko)
      setCandidates(c ? [{ ...c, style: 'rank' }] : [])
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
      const { base, candidates: ranked } = await evaluateCandidates(
        game.board,
        1,
        game.history,
        game.ko,
      )
      if (histLen !== game.history.length) return
      setLiveOwnership(base.ownership)
      if (base.passProb > 0.35) {
        setCandidates([])
        setHighlights(null)
        setSay('もう大きなところはなさそう。パスで終局してもいいよ')
        return
      }
      setCandidates(ranked.map((c) => ({ ...c, style: 'rank' as const })))
      // 候補手リングと重なるので focus ハイライトは出さない。
      // 危ない石・取れる石の指し示し（danger/chance）は残す。
      setHighlights((prev) => {
        const kept = (prev ?? []).filter((h) => h.tone !== 'focus')
        return kept.length ? kept : null
      })
      setSay(
        ranked.length
          ? `候補手だよ。金色の1位は${placeName([ranked[0]])}だね`
          : '打てるところがないみたい',
      )
    } catch {
      const c = candidateChoose(game.board, game.ko)
      setCandidates(c ? [{ ...c, style: 'rank' }] : [])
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
    trackEvent('assist_look', { level })
    recordMissionEvent('assist'); refreshMissions()
    if (kataStatus !== 'ready') {
      void preloadKataGo()
      const e = estimate(game.board)
      setSay(`${scoreBreakdownText(e)}（簡易評価）`)
      return
    }
    const histLen = game.history.length
    setEvaluating(true)
    try {
      const r = await evaluateBlack(game)
      if (histLen !== game.history.length) return
      setOwnership(r.ownership) // 黒番評価なので黒視点のまま
      setLiveOwnership(r.ownership)
      setSay(
        `勝率${Math.round(r.winrate * 100)}%・${scoreBreakdownText(r.scoreLead)}`,
      )
    } catch {
      const e = estimate(game.board)
      setSay(`${scoreBreakdownText(e)}（簡易評価）`)
    } finally {
      setEvaluating(false)
    }
  }

  // 棋譜一覧から選んだ対局を振り返り画面で再生する
  const openRecord = (record: GameRecord) => {
    const g = replayGame(record.history, record.scoreHist)
    if (!g) return
    window.clearTimeout(timer.current)
    cpuSeq.current++
    recordedRef.current = true // 再生中の対局を再保存しない
    setLevel(record.level)
    setGame(g)
    clearAssist(); setLiveOwnership(null); evalCache.current = null
    setHighlights(null); setThinking(false)
    setReviewFrom('records')
    setReviewKey((k) => k + 1)
    trackEvent('review_view', { level: record.level, moves: record.history.length })
    recordMissionEvent('review'); refreshMissions()
    setScreen('review')
  }

  return (
    <div className={screen === 'home' ? 'phone phone--club' : 'phone'}>
      {screen === 'home' && (
        <HomeScreen
          line={line}
          onTalk={() => setLine((current) => (current + 1) % LINES.length)}
          onPlay={() => setScreen('mode')}
          onFeedback={() => setFeedbackOpen(true)}
          onSettings={() => setSettingsOpen(true)}
          missions={missions}
          resume={saved ? { moves: saved.history.length, levelName: LEVELS[saved.level] ?? '' } : null}
          onResume={resumeMatch}
          onRecords={() => { refreshRecordCounts(); setScreen('records') }}
          recordCount={recordCount}
          winCount={winCount}
          unlocks={unlocks}
          onStory={() => { setStoryProgress(loadStoryProgress()); setScreen('story') }}
          storyText={storyHomeText(storyProgress)}
        />
      )}

      {screen === 'mode' && (
        <ModeScreen
          level={level}
          onLevel={setLevel}
          onStart={startMatch}
          onHome={() => setScreen('home')}
        />
      )}

      {screen === 'match' && (
        <MatchScreen
          levelName={LEVELS[level]}
          thinking={thinking}
          say={say}
          board={game.board}
          lastMove={game.lastMove}
          candidates={candidates}
          ownership={ownership}
          liveOwnership={liveOwnership}
          highlights={highlights}
          onTap={tapBoard}
          captures={game.captures}
          evaluating={evaluating}
          kataStatus={kataStatus}
          onThink={think}
          onLook={look}
          confirm={confirm}
          setConfirm={setConfirm}
          onPass={pass}
          onResign={resign}
          canUndo={canUndo}
          onUndo={undo}
          skin={skin}
        />
      )}

      {screen === 'end' && (
        <EndScreen
          result={result}
          onReview={() => { trackEvent('review_view', { level, moves: game.history.length }); recordMissionEvent('review'); refreshMissions(); setReviewFrom('end'); setReviewKey((k) => k + 1); setScreen('review') }}
          onRematch={startMatch}
          onFeedback={() => setFeedbackOpen(true)}
          onHome={() => setScreen('home')}
        />
      )}

      {screen === 'story' && (
        <StoryScreen
          progress={storyProgress}
          onProgress={setStoryProgress}
          onHome={() => setScreen('home')}
          onPlayCpu={() => { setLevel(0); setScreen('mode') }}
          skin={skin}
        />
      )}

      {screen === 'records' && (
        <RecordsScreen
          onHome={() => { refreshRecordCounts(); setScreen('home') }}
          onOpen={openRecord}
        />
      )}

      {screen === 'review' && (
        <ReviewScreen
          key={reviewKey}
          history={game.history}
          scoreHist={game.scoreHist}
          kataStatus={kataStatus}
          onHome={() => setScreen(reviewFrom === 'records' ? 'records' : 'home')}
          onRematch={startMatch}
          skin={skin}
        />
      )}

      {settingsOpen && (
        <Settings
          speed={cpuSpeed}
          onChange={(v) => { setCpuSpeed(v); saveCpuSpeed(v) }}
          onClose={() => setSettingsOpen(false)}
          skin={skin}
          unlocks={unlocks}
          onSkinChange={(v) => { selectStoneSkin(v); setSkin(v) }}
        />
      )}
      {feedbackOpen && (
        <FeedbackBox screen={screen} onClose={() => setFeedbackOpen(false)} />
      )}

      {unlockPraise && (
        <div className="mission-praise" role="status" aria-live="polite">
          <span className="mission-praise-star" aria-hidden="true">✦</span>
          <div><b>新しい石スキン解放！</b><span>{unlockPraise}</span></div>
        </div>
      )}

      {missionPraise && !unlockPraise && (
        <div className="mission-praise" role="status" aria-live="polite">
          <span className="mission-praise-star" aria-hidden="true">✦</span>
          <div><b>部活ミッション達成！</b><span>{missionPraise}</span></div>
        </div>
      )}

      {onboardingOpen && screen === 'home' && (
        <Onboarding onClose={() => setOnboardingOpen(false)} />
      )}
    </div>
  )
}
