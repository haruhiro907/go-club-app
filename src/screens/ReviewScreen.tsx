import { useEffect, useMemo, useRef, useState } from 'react'
import Board, { type CandidateMark } from '../components/Board'
import { placeName, type Highlight } from '../game/commentary'
import {
  KOMI,
  boardAt,
  candidateChoose,
  scoreBreakdownText,
  stateAt,
  tryMove,
  type Color,
  type Move,
  type Point,
} from '../game/go'
import {
  evaluate,
  evaluateCandidates,
  preloadKataGo,
  type KataGoStatus,
} from '../game/katago'
import type { StoneSkin } from '../game/unlocks'
import {
  costlyMoves,
  explainMove,
  goodMoves,
  reasonForMove,
  simpleOwnership,
  turningPointInfo,
  turningPointOf,
} from '../game/review'

interface EvalEntry {
  scoreBlack: number // 黒視点の目数差
  winrateBlack: number // 黒の勝率 0..1
  candidates: CandidateMark[] // その局面で手番側の候補手
  ownershipBlack: Float32Array
}

interface Props {
  history: Move[]
  scoreHist: number[] // 簡易評価の目数差（黒視点、手数+1個）
  kataStatus: KataGoStatus
  onHome: () => void
  onRematch: () => void
  skin: StoneSkin
}

const GRAPH_W = 398

/** KataGo未評価時の形勢代替（石数の差−コミ）。estimateは序盤に暴れるため使わない */
function fallbackScore(board: { [y: number]: readonly number[] }): number {
  let diff = -KOMI
  for (const row of board as unknown as number[][])
    for (const c of row) diff += c === 1 ? 1 : c === 2 ? -1 : 0
  return diff
}
const GRAPH_H = 124
const PAD_X = 16
const PAD_TOP = 18
const PAD_BOTTOM = 24

export default function ReviewScreen({ history, scoreHist, kataStatus, onHome, onRematch, skin }: Props) {
  const total = history.length
  // KataGo未評価の局面用フォールバック形勢。
  // 簡易estimateは序盤に地を数えすぎて暴れるため、石数の差−コミで代用する。
  const fallbackHist = useMemo(
    () =>
      Array.from({ length: total + 1 }, (_, i) => fallbackScore(boardAt(history, i))),
    [history, total],
  )
  void scoreHist
  // 最初は分かれ目（赤い点）の局面を表示する
  const [revIdx, setRevIdx] = useState(() => turningPointOf(fallbackHist) || total)
  const touched = useRef(false) // ユーザーが操作したら分かれ目追随をやめる
  const [kataEvals, setKataEvals] = useState<(EvalEntry | null)[]>(() =>
    Array(total + 1).fill(null),
  )
  const [showCandidates, setShowCandidates] = useState(false)
  const [previewBetter, setPreviewBetter] = useState(false)
  const [studyMoves, setStudyMoves] = useState<Move[] | null>(null) // null=本譜表示中
  const [studyEval, setStudyEval] = useState<EvalEntry | null>(null)
  const [studyMsg, setStudyMsg] = useState('')
  // 候補手ボタン用: 1手先評価で並べ替えた候補（局面シグネチャ付き）
  const [searched, setSearched] = useState<{ sig: string; list: CandidateMark[] } | null>(null)

  const displayHist = useMemo(
    () => fallbackHist.map((v, i) => kataEvals[i]?.scoreBlack ?? v),
    [fallbackHist, kataEvals],
  )
  const turningInfo = useMemo(() => turningPointInfo(displayHist), [displayHist])
  const turning = turningInfo.idx
  // 得した分かれ目は褒める表示（金色）に、損した分かれ目は従来の赤にする
  const turningGain = turningInfo.kind === 'gain'
  const turningLabel = turningGain ? '得した分かれ目' : '分かれ目'
  const good = useMemo(() => goodMoves(displayHist), [displayHist])
  const costly = useMemo(() => costlyMoves(displayHist), [displayHist])
  const evaluatedCount = kataEvals.filter(Boolean).length

  // 評価が進むたびに分かれ目へ追随すると局面が跳んで見えるため、
  // 全局面の評価が終わった時点で一度だけ、未操作なら分かれ目へ移る
  const settled = useRef(false)
  useEffect(() => {
    if (settled.current || touched.current) return
    if (evaluatedCount >= total + 1 && turning > 0) {
      settled.current = true
      setRevIdx(turning)
    }
  }, [evaluatedCount, total, turning])

  // 全局面をKataGo評価する（分かれ目の前後を優先して、説明が早く出るように）
  useEffect(() => {
    if (kataStatus !== 'ready') {
      void preloadKataGo()
      return
    }
    let cancelled = false
    const first = turningPointOf(fallbackHist)
    const order = [
      ...new Set(
        [first - 1, first, revIdx - 1, revIdx, ...Array.from({ length: total + 1 }, (_, i) => i)]
          .filter((i) => i >= 0 && i <= total),
      ),
    ]
    ;(async () => {
      for (const i of order) {
        if (cancelled) return
        const { board, ko } = stateAt(history, i)
        const pla: Color = i % 2 === 0 ? 1 : 2
        try {
          const r = await evaluate(board, pla, history.slice(0, i), ko)
          if (cancelled) return
          const entry: EvalEntry = {
            scoreBlack: pla === 1 ? r.scoreLead : -r.scoreLead,
            winrateBlack: pla === 1 ? r.winrate : 1 - r.winrate,
            candidates: r.candidates.slice(0, 3),
            ownershipBlack: pla === 1 ? r.ownership : r.ownership.map((v) => -v),
          }
          setKataEvals((prev) => {
            if (prev[i]) return prev
            const next = [...prev]
            next[i] = entry
            return next
          })
        } catch {
          return // 失敗したら簡易評価のまま
        }
      }
    })()
    return () => { cancelled = true }
    // revIdx は優先順位の初期値としてだけ使う
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kataStatus, history, fallbackHist, total])

  const goTo = (idx: number) => {
    touched.current = true
    setRevIdx(Math.min(total, Math.max(0, idx)))
    setPreviewBetter(false)
    setStudyMoves(null)
    setStudyEval(null)
    setStudyMsg('')
  }

  // ---- 現在の局面 ----
  const board = useMemo(() => boardAt(history, revIdx), [history, revIdx])
  const lastMove = useMemo<Point | null>(() => {
    if (revIdx === 0) return null
    const h = history[revIdx - 1]
    return 'pass' in h ? null : { x: h.x, y: h.y }
  }, [history, revIdx])
  const sideToMove: Color = revIdx % 2 === 0 ? 1 : 2
  const curEval = kataEvals[revIdx]
  const ownership = curEval?.ownershipBlack ?? simpleOwnership(board)
  const score = displayHist[revIdx] ?? 0

  // ---- 「どこに打てばよかったか」の説明 ----
  const explanation = useMemo(() => {
    if (revIdx === 0) return null
    const move = history[revIdx - 1]
    const { board: boardBefore, ko: koBefore } = stateAt(history, revIdx - 1)
    const beforeEval = kataEvals[revIdx - 1]
    let candidates: Point[] = beforeEval?.candidates ?? []
    if (!candidates.length) {
      const c = candidateChoose(boardBefore, koBefore, move.color)
      candidates = c ? [c] : []
    }
    return {
      move,
      boardBefore,
      candidates,
      ownershipBefore: beforeEval?.ownershipBlack ?? simpleOwnership(boardBefore),
      ...explainMove({
        boardBefore,
        move,
        candidates,
        scoreBefore: displayHist[revIdx - 1] ?? 0,
        scoreAfter: displayHist[revIdx] ?? 0,
        ownershipBlack: beforeEval?.ownershipBlack ?? null,
      }),
    }
  }, [history, revIdx, kataEvals, displayHist])

  // ---- 検討モード（自分で置いて確かめる） ----
  const study = useMemo(() => {
    if (studyMoves === null) return null
    let { board: b, ko } = stateAt(history, revIdx)
    let last: Point | null = null
    for (const m of studyMoves) {
      if ('pass' in m) {
        ko = null
        last = null
        continue
      }
      const r = tryMove(b, m.x, m.y, m.color, ko)
      if (r) {
        b = r.board
        ko = r.ko
        last = { x: m.x, y: m.y }
      }
    }
    const pla: Color = (revIdx + studyMoves.length) % 2 === 0 ? 1 : 2
    return { board: b, ko, last, pla }
  }, [studyMoves, history, revIdx])

  // 検討中の局面を評価する（形勢・候補手用）
  useEffect(() => {
    if (!study || kataStatus !== 'ready') return
    let cancelled = false
    const t = window.setTimeout(async () => {
      try {
        const r = await evaluate(
          study.board,
          study.pla,
          [...history.slice(0, revIdx), ...(studyMoves ?? [])],
          study.ko,
        )
        if (cancelled) return
        setStudyEval({
          scoreBlack: study.pla === 1 ? r.scoreLead : -r.scoreLead,
          winrateBlack: study.pla === 1 ? r.winrate : 1 - r.winrate,
          candidates: r.candidates.slice(0, 3),
          ownershipBlack:
            study.pla === 1 ? r.ownership : r.ownership.map((v) => -v),
        })
      } catch {
        if (!cancelled) setStudyEval(null)
      }
    }, 180)
    return () => { cancelled = true; window.clearTimeout(t) }
  }, [study, studyMoves, kataStatus, history, revIdx])

  const tapStudy = (x: number, y: number) => {
    if (!study || studyMoves === null) return
    const r = tryMove(study.board, x, y, study.pla, study.ko)
    if (!r) {
      setStudyMsg('そこには打てないよ')
      return
    }
    setStudyMsg(
      r.captured.length ? `石を${r.captured.length}個取れたね！` : '',
    )
    setStudyEval(null)
    setStudyMoves([...studyMoves, { x, y, color: study.pla }])
  }

  // ---- 候補手（もしここに打ったら） ----
  const candidateSig = `${revIdx}|${studyMoves ? studyMoves.map((m) => ('pass' in m ? 'p' : `${m.x},${m.y}`)).join(';') : 'honpu'}`
  const candidateList: CandidateMark[] = useMemo(() => {
    if (!showCandidates) return []
    if (searched && searched.sig === candidateSig && !previewBetter) return searched.list
    if (study) {
      if (studyEval) return studyEval.candidates
      const c = candidateChoose(study.board, study.ko, study.pla)
      return c ? [c] : []
    }
    if (previewBetter && explanation) return explanation.candidates.slice(0, 3)
    if (curEval) return curEval.candidates
    const { ko } = stateAt(history, revIdx)
    const c = candidateChoose(board, ko, sideToMove)
    return c ? [c] : []
  }, [showCandidates, searched, candidateSig, study, studyEval, previewBetter, explanation, curEval, history, revIdx, board, sideToMove])

  // 候補手表示中は、現在の局面（本譜/検討）で1手先評価の並べ替えを行う
  useEffect(() => {
    if (!showCandidates || previewBetter || kataStatus !== 'ready') return
    if (searched?.sig === candidateSig) return
    let cancelled = false
    const target = study
      ? {
          board: study.board,
          pla: study.pla,
          hist: [...history.slice(0, revIdx), ...(studyMoves ?? [])],
          ko: study.ko,
        }
      : {
          board,
          pla: sideToMove,
          hist: history.slice(0, revIdx),
          ko: stateAt(history, revIdx).ko,
        }
    ;(async () => {
      try {
        const { candidates } = await evaluateCandidates(
          target.board,
          target.pla,
          target.hist,
          target.ko,
        )
        if (!cancelled) setSearched({ sig: candidateSig, list: candidates })
      } catch {
        // 失敗したらpolicy候補のまま
      }
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCandidates, previewBetter, kataStatus, candidateSig])

  // ---- 盤面表示の切り替え ----
  const inStudy = study !== null
  const displayBoard = inStudy
    ? study.board
    : previewBetter && explanation
      ? explanation.boardBefore
      : board
  const displayOwnership = inStudy
    ? (studyEval?.ownershipBlack ?? simpleOwnership(study.board))
    : previewBetter && explanation
      ? explanation.ownershipBefore
      : ownership
  const displayLast = inStudy ? study.last : previewBetter ? null : lastMove
  const highlights: Highlight[] | null = useMemo(() => {
    if (previewBetter && explanation && !('pass' in explanation.move)) {
      return [{ points: [{ x: explanation.move.x, y: explanation.move.y }], tone: 'danger' }]
    }
    if (!inStudy && revIdx === turning && turning > 0 && lastMove) {
      return [{ points: [lastMove], tone: 'focus' }]
    }
    return null
  }, [previewBetter, explanation, inStudy, revIdx, turning, lastMove])

  // ---- 吹き出し ----
  const say = useMemo(() => {
    if (inStudy) {
      if (studyMsg) return studyMsg
      const s = studyEval?.scoreBlack ?? fallbackScore(study.board)
      return studyMoves?.length
        ? `検討中だよ。今の形勢は${scoreBreakdownText(s)}。${study.pla === 1 ? '黒' : '白'}の番だね`
        : '検討モードだよ。盤面をタップして石を置いてみて'
    }
    if (showCandidates && candidateList.length) {
      const top = candidateList[0]
      const pla = previewBetter && explanation ? explanation.move.color : sideToMove
      const b = previewBetter && explanation ? explanation.boardBefore : board
      return `${pla === 1 ? '黒' : '白'}の候補手、金色の1位は${placeName([top])}。${reasonForMove(b, top, pla, displayOwnership)}だよ`
    }
    if (revIdx === 0) return '対局の初めだよ。グラフをタッチすると、その局面に飛べるよ'
    if (explanation) {
      return revIdx === turning && turning > 0
        ? turningGain
          ? `ここが得した分かれ目だよ！${explanation.headline}`
          : `ここが分かれ目だったよ。${explanation.headline}`
        : explanation.headline
    }
    return '振り返ろう'
  }, [inStudy, studyMsg, studyEval, study, studyMoves, showCandidates, candidateList, previewBetter, explanation, sideToMove, board, displayOwnership, revIdx, turning, turningGain])

  // ---- グラフ ----
  const maxAbs = Math.max(10, ...displayHist.map(Math.abs))
  const gx = (i: number) =>
    total === 0 ? PAD_X : PAD_X + (i / total) * (GRAPH_W - PAD_X * 2)
  const gy = (v: number) => {
    const mid = (PAD_TOP + (GRAPH_H - PAD_BOTTOM)) / 2
    const amp = (GRAPH_H - PAD_TOP - PAD_BOTTOM) / 2 - 4
    return mid - (v / maxAbs) * amp
  }
  const linePoints = displayHist.map((v, i) => `${gx(i)},${gy(v)}`).join(' ')
  const areaPoints = `${gx(0)},${gy(0)} ${linePoints} ${gx(total)},${gy(0)}`

  const graphJump = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * GRAPH_W
    const ratio = (px - PAD_X) / (GRAPH_W - PAD_X * 2)
    goTo(Math.round(ratio * total))
  }


  if (total === 0) {
    return (
      <div className="review-screen">
        <div className="review-head">
          <div className="facewrap"><img src="/character.jpg" alt="" /></div>
          <div className="say">まだ棋譜がないよ。一局打ってから振り返ろう</div>
        </div>
        <div className="review-actions">
          <button className="review-btn gold" onClick={onRematch}>対局する</button>
          <button className="review-btn" onClick={onHome}>ホームへ</button>
        </div>
      </div>
    )
  }

  return (
    <div className="review-screen">
      <div className="review-head">
        <div className="facewrap"><img src="/character.jpg" alt="" /></div>
        <div className="say">{say}</div>
      </div>

      <div className="review-status">
        <span className="review-chip strong">
          {inStudy ? `検討中・${studyMoves?.length ?? 0}手` : `${revIdx}手目 / 全${total}手`}
        </span>
        <span className="review-chip">
          形勢 {scoreBreakdownText(inStudy ? (studyEval?.scoreBlack ?? fallbackScore(study.board)) : score)}
          {!inStudy && curEval ? `・黒の勝率${Math.round(curEval.winrateBlack * 100)}%` : ''}
        </span>
        <span className="review-chip dim">！取られそう　◎取れる　✕死に石</span>
        {!inStudy && revIdx === turning && turning > 0 && (
          <span className={`review-chip turning${turningGain ? ' gain' : ''}`}>● {turningLabel}</span>
        )}
        {kataStatus === 'ready' && evaluatedCount <= total && (
          <span className="review-chip dim">形勢を計算中… {evaluatedCount}/{total + 1}</span>
        )}
        {kataStatus !== 'ready' && <span className="review-chip dim">簡易評価</span>}
      </div>

      <div className={`boardwrap review-board${inStudy ? ' studying' : ''}`}>
        <Board
          board={displayBoard}
          lastMove={displayLast}
          candidates={candidateList}
          ownership={displayOwnership}
          showAtari
          showDead
          highlights={highlights}
          onTap={inStudy ? tapStudy : undefined}
          skin={skin}
        />
        {previewBetter && explanation && (
          <div className="review-board-note">
            打つ前の局面だよ。赤い印が実戦手、金・銀・銅が候補手
          </div>
        )}
        {inStudy && (
          <div className="review-board-note">
            検討モード：タップで{study.pla === 1 ? '黒' : '白'}石を置けるよ
          </div>
        )}
      </div>

      {/* 説明カード: どこに打てばよかったか */}
      {!inStudy && explanation && (
        <div className={`explain-card${explanation.good ? ' good' : ''}`}>
          <div className="explain-title">
            {revIdx}手目・{explanation.move.color === 1 ? '黒' : '白'}
            {'pass' in explanation.move
              ? 'パス'
              : ` ${placeName([explanation.move])}`}
            {revIdx === turning && turning > 0 && <span className={`explain-badge${turningGain ? ' gain' : ''}`}>{turningLabel}</span>}
          </div>
          <p className="explain-headline">{explanation.headline}</p>
          <p className="explain-detail">{explanation.detail}</p>
          {explanation.better && (
            <button
              className={`explain-preview${previewBetter ? ' on' : ''}`}
              onClick={() => {
                touched.current = true
                setPreviewBetter(!previewBetter)
              }}
            >
              {previewBetter ? '実戦の局面に戻る' : '打てばよかった手を見る'}
            </button>
          )}
        </div>
      )}

      {/* 形勢グラフ: タッチでその手数へ */}
      <div className="graph-card">
        <div className="graph-labels">
          <span>黒有利 ↑</span>
          <span className="graph-hint">グラフをタッチで局面移動</span>
          <span>白有利 ↓</span>
        </div>
        <svg
          className="graph review-graph"
          viewBox={`0 0 ${GRAPH_W} ${GRAPH_H}`}
          preserveAspectRatio="none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            graphJump(e)
          }}
          onPointerMove={(e) => {
            if (e.buttons & 1) graphJump(e)
          }}
        >
          <polygon points={areaPoints} fill="rgba(227,185,84,.16)" />
          <line x1={PAD_X} y1={gy(0)} x2={GRAPH_W - PAD_X} y2={gy(0)}
            stroke="rgba(255,255,255,.4)" strokeDasharray="4 4" />
          <polyline points={linePoints} fill="none" stroke="#e3b954" strokeWidth="2.5"
            strokeLinejoin="round" strokeLinecap="round" />
          {turning > 0 && (
            <g>
              <circle cx={gx(turning)} cy={gy(displayHist[turning])} r="11"
                fill={turningGain ? 'rgba(227,185,84,.3)' : 'rgba(229,72,77,.25)'} className="turning-pulse" />
              <circle cx={gx(turning)} cy={gy(displayHist[turning])} r="6"
                fill={turningGain ? '#e3b954' : '#e5484d'} stroke="#fff" strokeWidth="2" />
              <text
                x={Math.min(Math.max(gx(turning), 34), GRAPH_W - 34)}
                y={gy(displayHist[turning]) > GRAPH_H / 2 ? gy(displayHist[turning]) - 14 : gy(displayHist[turning]) + 22}
                textAnchor="middle" fill={turningGain ? '#ffd94d' : '#ff9a9e'} fontSize="12" fontWeight="bold"
              >
                {turningLabel}
              </text>
            </g>
          )}
          <line x1={gx(revIdx)} y1={PAD_TOP - 6} x2={gx(revIdx)} y2={GRAPH_H - PAD_BOTTOM + 4}
            stroke="rgba(255,255,255,.75)" strokeWidth="1.6" />
          <circle cx={gx(revIdx)} cy={gy(score)} r="5.5"
            fill="#fff" stroke="#c9973f" strokeWidth="2.5" />
          <text x={PAD_X} y={GRAPH_H - 6} fill="rgba(207,216,234,.8)" fontSize="11">0手</text>
          <text x={GRAPH_W - PAD_X} y={GRAPH_H - 6} textAnchor="end"
            fill="rgba(207,216,234,.8)" fontSize="11">{total}手</text>
        </svg>
      </div>

      {/* 良かった手（得した手）を先に挙げて褒める */}
      {good.length > 0 && (
        <div className="costly-row">
          <span className="costly-label">良かった手</span>
          {good.map((g) => (
            <button
              key={g.idx}
              className={`good-chip${revIdx === g.idx ? ' on' : ''}`}
              onClick={() => goTo(g.idx)}
            >
              {g.idx}手目 ＋{g.gain.toFixed(1)}目
            </button>
          ))}
        </div>
      )}

      {/* 気になる手 */}
      {costly.length > 0 && (
        <div className="costly-row">
          <span className="costly-label">気になる手</span>
          {costly.map((c) => (
            <button
              key={c.idx}
              className={`costly-chip${revIdx === c.idx ? ' on' : ''}`}
              onClick={() => goTo(c.idx)}
            >
              {c.idx}手目 −{c.loss.toFixed(1)}目
            </button>
          ))}
        </div>
      )}

      {/* 手数ナビ */}
      <div className="review-nav">
        <button onClick={() => goTo(0)} aria-label="最初へ">⏮</button>
        <button onClick={() => goTo(revIdx - 1)} aria-label="1手戻る">◀</button>
        {turning > 0 && (
          <button className={`review-nav-turning${turningGain ? ' gain' : ''}`} onClick={() => goTo(turning)}>
            ● {turningLabel}へ
          </button>
        )}
        <button onClick={() => goTo(revIdx + 1)} aria-label="1手進む">▶</button>
        <button onClick={() => goTo(total)} aria-label="最後へ">⏭</button>
      </div>
      <input
        type="range" className="rev-slider" min={0} max={total} value={revIdx}
        onChange={(e) => goTo(Number(e.target.value))}
      />

      {/* 検討・候補手 */}
      <div className="review-actions">
        <button
          className={`review-btn gold${inStudy ? ' on' : ''}`}
          onClick={() => {
            touched.current = true
            setPreviewBetter(false)
            setStudyMsg('')
            setStudyEval(null)
            setStudyMoves(inStudy ? null : [])
          }}
        >
          {inStudy ? '検討を終える' : '✎ 検討'}
        </button>
        <button
          className={`review-btn${showCandidates ? ' on' : ''}`}
          onClick={() => setShowCandidates(!showCandidates)}
        >
          ✦ 候補手
        </button>
      </div>
      {inStudy && (
        <div className="review-actions sub">
          <button
            className="review-btn"
            disabled={!studyMoves?.length}
            onClick={() => {
              setStudyEval(null)
              setStudyMoves((studyMoves ?? []).slice(0, -1))
            }}
          >
            1手戻す
          </button>
          <button
            className="review-btn"
            disabled={!studyMoves?.length}
            onClick={() => {
              setStudyEval(null)
              setStudyMoves([])
            }}
          >
            本譜に戻る
          </button>
        </div>
      )}

      <div className="review-actions sub">
        <button className="review-btn" onClick={onRematch}>もう一局</button>
        <button className="review-btn" onClick={onHome}>ホームへ</button>
      </div>
    </div>
  )
}
