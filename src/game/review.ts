// 振り返り（検討）画面のロジック
// 分かれ目の判定、「どこに打てばよかったか」の言語化、
// KataGo未読み込み時の簡易な陣地推定を担当する。
import { placeName } from './commentary'
import {
  N,
  groupIsAlive,
  groupLooksDead,
  groupsOf,
  opponent,
  tryMove,
  type BoardState,
  type Color,
  type Move,
  type Point,
} from './go'

export interface TurningPoint {
  idx: number // 手数（history の何手目まで進んだ局面か）。0 は分かれ目なし
  kind: 'gain' | 'loss' | 'swing' // 得した分かれ目／損した分かれ目／大きく動いた手
  amount: number // 黒視点の変化量（目）
}

/**
 * 分かれ目は、損した手よりも得した手を優先して挙げる（2026-12-25方針）。
 * 勝ったときはもちろん、負けたときも「良かった手」をまず褒めて、
 * 損した手だけを責める振り返りにしないため。
 * 優先順: 黒自身の手で大きく得した場面 > 白の手で黒が大きく得した場面
 *         > 黒が大きく損した場面 > 一番大きく形勢が動いた手
 */
export function turningPointInfo(scoreHist: number[]): TurningPoint {
  let gainTp = 0
  let bestGain = 0
  let oppGainTp = 0
  let bestOppGain = 0
  let lossTp = 0
  let worstLoss = 0
  let bigSwing = 0
  let swingTp = 0
  let swingDelta = 0
  for (let i = 1; i < scoreHist.length; i++) {
    const delta = scoreHist[i] - scoreHist[i - 1] // 黒視点の変化
    if (i % 2 === 1) {
      // 黒（プレイヤー）の手
      if (delta > bestGain) { bestGain = delta; gainTp = i }
      if (-delta > worstLoss) { worstLoss = -delta; lossTp = i }
    } else if (delta > bestOppGain) {
      bestOppGain = delta
      oppGainTp = i
    }
    if (Math.abs(delta) > bigSwing) {
      bigSwing = Math.abs(delta)
      swingTp = i
      swingDelta = delta
    }
  }
  if (bestGain >= 1.5) return { idx: gainTp, kind: 'gain', amount: bestGain }
  if (bestOppGain >= 2.5) return { idx: oppGainTp, kind: 'gain', amount: bestOppGain }
  if (worstLoss >= 1.5) return { idx: lossTp, kind: 'loss', amount: -worstLoss }
  // はっきりした分かれ目がなければ 0（無理に点を付けない）
  return bigSwing >= 2.5
    ? { idx: swingTp, kind: swingDelta > 0 ? 'gain' : 'swing', amount: swingDelta }
    : { idx: 0, kind: 'swing', amount: 0 }
}

export function turningPointOf(scoreHist: number[]): number {
  return turningPointInfo(scoreHist).idx
}

export interface GoodMove {
  idx: number // 手数（その手を打った後の局面）
  gain: number // 黒が得した目数（正）
}

/** 黒が大きく得した手を大きい順に返す（「良かった手」リスト用） */
export function goodMoves(scoreHist: number[], count = 3): GoodMove[] {
  const list: GoodMove[] = []
  for (let i = 1; i < scoreHist.length; i += 2) {
    // 黒の手（奇数手目）だけを対象にする
    const gain = scoreHist[i] - scoreHist[i - 1]
    if (gain >= 1.5) list.push({ idx: i, gain })
  }
  return list.sort((a, b) => b.gain - a.gain).slice(0, count)
}

export interface CostlyMove {
  idx: number // 手数（その手を打った後の局面）
  loss: number // 黒が損した目数（正）
}

/** 黒が大きく損した手を大きい順に返す（「気になる手」リスト用） */
export function costlyMoves(scoreHist: number[], count = 3): CostlyMove[] {
  const list: CostlyMove[] = []
  for (let i = 1; i < scoreHist.length; i += 2) {
    // 黒の手（奇数手目）だけを対象にする
    const loss = scoreHist[i - 1] - scoreHist[i]
    if (loss >= 1.5) list.push({ idx: i, loss })
  }
  return list.sort((a, b) => b.loss - a.loss).slice(0, count)
}

/**
 * 簡易な陣地推定（黒視点 +1..-1）。
 * KataGo未読み込みでも振り返り画面で形勢グラデーションを出すための代替。
 * 石はその色、片側だけに囲まれた空点はその側の地、両側に接する空点は中立。
 */
export function simpleOwnership(board: BoardState): Float32Array {
  const own = new Float32Array(N * N)
  const seen = new Set<string>()
  const neighbors = (x: number, y: number): Point[] =>
    [
      { x: x - 1, y },
      { x: x + 1, y },
      { x, y: y - 1 },
      { x, y: y + 1 },
    ].filter((p) => p.x >= 0 && p.x < N && p.y >= 0 && p.y < N)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const c = board[y][x]
      if (c !== 0) {
        own[y * N + x] = c === 1 ? 1 : -1
        continue
      }
      if (seen.has(`${x},${y}`)) continue
      const region: Point[] = []
      const stack: Point[] = [{ x, y }]
      let touchB = false
      let touchW = false
      while (stack.length) {
        const p = stack.pop()!
        const k = `${p.x},${p.y}`
        if (seen.has(k)) continue
        seen.add(k)
        region.push(p)
        for (const n of neighbors(p.x, p.y)) {
          if (board[n.y][n.x] === 1) touchB = true
          else if (board[n.y][n.x] === 2) touchW = true
          else if (!seen.has(`${n.x},${n.y}`)) stack.push(n)
        }
      }
      const v = touchB && !touchW ? 0.85 : touchW && !touchB ? -0.85 : 0
      for (const p of region) own[p.y * N + p.x] = v
    }
  }
  return own
}

/** 候補手が「なぜ良いか」を短く言う（取る手／助ける手／大きな場所） */
export function reasonForMove(
  board: BoardState,
  move: Point,
  color: Color,
  ownershipBlack?: Float32Array | null,
): string {
  const opp = opponent(color)
  // 相手のアタリ石を取る手
  for (const g of groupsOf(board, opp)) {
    if (g.liberties.length !== 1) continue
    if (groupLooksDead(board, g.stones, opp, ownershipBlack) || groupIsAlive(board, g.stones, opp)) continue
    const lib = g.liberties[0]
    if (lib.x === move.x && lib.y === move.y) {
      return g.stones.length >= 2
        ? `相手の石${g.stones.length}個を取れる手`
        : '相手の石を取れる手'
    }
  }
  // 自分のアタリ石を助ける手
  for (const g of groupsOf(board, color)) {
    if (g.liberties.length !== 1) continue
    if (groupLooksDead(board, g.stones, color, ownershipBlack) || groupIsAlive(board, g.stones, color)) continue
    const lib = g.liberties[0]
    if (lib.x === move.x && lib.y === move.y) {
      return g.stones.length >= 2
        ? `危ない石${g.stones.length}個を助ける手`
        : '危ない石を助ける手'
    }
  }
  // 相手の弱い石（呼吸点2つ）を攻める手
  for (const g of groupsOf(board, opp)) {
    if (g.liberties.length !== 2 || groupIsAlive(board, g.stones, opp)) continue
    if (g.liberties.some((l) => l.x === move.x && l.y === move.y)) {
      return '相手の弱い石を攻める手'
    }
  }
  // 自分の弱い石を守る手
  for (const g of groupsOf(board, color)) {
    if (g.liberties.length !== 2 || groupIsAlive(board, g.stones, color)) continue
    if (g.liberties.some((l) => l.x === move.x && l.y === move.y)) {
      return '自分の石を守る手'
    }
  }
  // 石を取れる手（アタリでなくても）
  const r = tryMove(board, move.x, move.y, color, null)
  if (r && r.captured.length > 0) return `石を${r.captured.length}個取れる手`
  return '一番大きな場所を取る手'
}

export interface MoveExplanation {
  headline: string // 吹き出しの1行目
  detail: string // 補足（損した目数・理由など）
  better: Point | null // 打てばよかった手（候補1位）
  loss: number // 打った側が損した目数（正なら損）
  good: boolean // 良い手だったか
}

/**
 * 「ここじゃなくて、どこに打てばよかったか」を言語化する。
 * boardBefore: その手を打つ前の盤面 / move: 実際に打った手 /
 * candidates: 打つ前の局面での候補手（上位順）/
 * scoreBefore・scoreAfter: 黒視点の目数差（打つ前・打った後）
 */
export function explainMove(args: {
  boardBefore: BoardState
  move: Move
  candidates: Point[]
  scoreBefore: number
  scoreAfter: number
  ownershipBlack?: Float32Array | null
}): MoveExplanation {
  const { boardBefore, move, candidates, scoreBefore, scoreAfter, ownershipBlack } = args
  const color = move.color
  const who = color === 1 ? '黒' : '白'
  // 打った側から見た損（黒なら形勢の下落、白なら上昇が損）
  const loss = color === 1 ? scoreBefore - scoreAfter : scoreAfter - scoreBefore
  const better = candidates[0] ?? null

  if ('pass' in move) {
    if (better && loss >= 2) {
      return {
        headline: `ここはパスじゃなくて、${placeName([better])}に打てばよかったよ`,
        detail: `${reasonForMove(boardBefore, better, color, ownershipBlack)}だったんだ。約${loss.toFixed(1)}目損しちゃったね`,
        better,
        loss,
        good: false,
      }
    }
    return {
      headline: 'ここはパスでよかったよ',
      detail: 'もう大きな場所は残ってなかったね',
      better: null,
      loss,
      good: true,
    }
  }

  const actualPlace = placeName([move])
  const isTop = better !== null && better.x === move.x && better.y === move.y
  const inCandidates = candidates.some((c) => c.x === move.x && c.y === move.y)

  if (isTop || loss < 0.8) {
    // 黒の手で大きく得したら、しっかり褒める
    if (color === 1 && loss <= -1.5) {
      return {
        headline: `すごい！${actualPlace}で形勢がぐっと良くなったよ！`,
        detail: `この手で約${(-loss).toFixed(1)}目得したね。${reasonForMove(boardBefore, move, color, ownershipBlack)}だったんだ`,
        better: null,
        loss,
        good: true,
      }
    }
    return {
      headline:
        color === 1
          ? `${actualPlace}、いい手だったよ！`
          : `白の${actualPlace}、いい手だったね`,
      detail: better
        ? `候補手でも上位の手だよ。${reasonForMove(boardBefore, move, color, ownershipBlack)}だね`
        : '形勢を落とさない手だったよ',
      better: null,
      loss,
      good: true,
    }
  }

  if (better && loss >= 2) {
    // 白の手で黒が大きく得したら、責めるのではなく得した場面として言う
    if (color === 2) {
      return {
        headline: `白の${actualPlace}で、黒がぐっと有利になったよ！`,
        detail: `この手で約${loss.toFixed(1)}目、黒が得したね。チャンスを活かせた場面だよ`,
        better: null,
        loss,
        good: true,
      }
    }
    return {
      headline: `ここは${actualPlace}じゃなくて、${placeName([better])}に打てばよかったよ`,
      detail: `${placeName([better])}は${reasonForMove(boardBefore, better, color, ownershipBlack)}だったんだ。約${loss.toFixed(1)}目差がついたね。次に活かそう！`,
      better,
      loss,
      good: false,
    }
  }

  if (better) {
    return {
      headline: inCandidates
        ? `${who}の${actualPlace}、悪くない手だよ`
        : `${who}の${actualPlace}、少しもったいなかったかも`,
      detail: `一番のおすすめは${placeName([better])}。${reasonForMove(boardBefore, better, color, ownershipBlack)}だったよ（差は約${Math.max(0, loss).toFixed(1)}目）`,
      better,
      loss,
      good: false,
    }
  }

  return {
    headline: `${who}の${actualPlace}だね`,
    detail: '候補手を表示すると、ほかの手と比べられるよ',
    better: null,
    loss,
    good: loss < 0.8,
  }
}
