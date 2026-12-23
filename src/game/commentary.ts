// 味方キャラの言語化（ルールベース、LLM不要）
// 危ない石の場所を言葉と盤面ハイライトで指し示し、
// 局面フェーズ（序盤/中盤/終盤）と打ち方の助言を吹き出しに出す。
import { N, estimate, groupsOf, type BoardState, type Point } from './go'

export type Phase = 'opening' | 'middle' | 'end'
export type HighlightTone = 'danger' | 'chance' | 'focus'

export interface Commentary {
  text: string
  highlight: Point[]
  tone: HighlightTone
  phase: Phase
}

export interface EvalInfo {
  scoreLead: number // 黒視点の目数差
  winrate?: number // 黒の勝率 0..1
  topProb?: number // 候補手1位の集中度 0..1
  topMove?: Point | null
}

export const PHASE_LABEL: Record<Phase, string> = {
  opening: '序盤',
  middle: '中盤',
  end: '終盤',
}

/** 手数と盤面の埋まり具合から局面フェーズを判定する（9路盤） */
export function phaseOf(board: BoardState, moveCount: number): Phase {
  let stones = 0
  for (const row of board) for (const c of row) if (c !== 0) stones++
  const empty = N * N - stones
  if (moveCount >= 52 || empty <= 26) return 'end'
  if (moveCount >= 18 || stones >= 20) return 'middle'
  return 'opening'
}

/** 盤面上の位置を言葉にする（左上・右辺・中央付近など） */
export function placeName(points: Point[]): string {
  if (!points.length) return '盤面'
  const cx = points.reduce((s, p) => s + p.x, 0) / points.length
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length
  const horiz = cx <= 2.6 ? '左' : cx >= 5.4 ? '右' : ''
  const vert = cy <= 2.6 ? '上' : cy >= 5.4 ? '下' : ''
  if (horiz && vert) return `${horiz}${vert}`
  if (vert) return `${vert}辺`
  if (horiz) return `${horiz}辺`
  return '中央付近'
}

const PHASE_LINES: Record<Phase, string[]> = {
  opening: [
    '序盤だよ。隅や辺を広く打っていこう',
    '序盤は大きなところから。ふんわり広げよう',
  ],
  middle: [
    '中盤に入ったよ。地の境界を意識しよう',
    '中盤だよ。弱い石がないか見てみよう',
  ],
  end: [
    '終盤だよ。寄せで少しずつ得しよう',
    '終盤、1目ずつ大事にいこう',
  ],
}

function adviceLine(phase: Phase, ev: EvalInfo, moveCount: number): string {
  const lead = ev.scoreLead
  if (ev.topProb !== undefined && ev.topProb >= 0.5 && phase !== 'opening') {
    return 'ここが急所みたい。候補手を見てみて'
  }
  // 序盤は形勢の数字が当てにならないので、打ち方の助言を優先する
  if (phase === 'opening') {
    const lines = PHASE_LINES.opening
    return lines[Math.floor(moveCount / 8) % lines.length]
  }
  if (lead >= 6) return 'だいぶリードしてるよ。ふんわり打てば大丈夫'
  if (lead >= 2.5) return '少しリードしてるよ。無理せず打とう'
  if (lead <= -6) return 'ちょっと苦しいけど、勝負どころはまだあるよ'
  if (lead <= -2.5) return '少し押されてるよ。大きなところを狙おう'
  // 互角付近はフェーズ別の助言を手数で回す
  const lines = PHASE_LINES[phase]
  return lines[Math.floor(moveCount / 8) % lines.length]
}

/**
 * 黒番の局面に対するキャラの実況を作る。
 * 優先順位: 自分のアタリ > 相手のアタリ（取れる） > 自分の弱い石（呼吸点2）
 *           > フェーズ切り替わり > 形勢ベースの助言
 */
export function makeCommentary(
  board: BoardState,
  moveCount: number,
  ev?: EvalInfo,
  prevPhase?: Phase | null,
): Commentary {
  const phase = phaseOf(board, moveCount)
  const info: EvalInfo = ev ?? { scoreLead: estimate(board) }

  const own = groupsOf(board, 1)
  const opp = groupsOf(board, 2)

  // 自分のアタリ（あと1手で取られる）— 一番大きい連を指す
  const ownAtari = own
    .filter((g) => g.liberties.length === 1)
    .sort((a, b) => b.stones.length - a.stones.length)[0]
  if (ownAtari) {
    const place = placeName(ownAtari.stones)
    const n = ownAtari.stones.length
    return {
      text:
        n >= 2
          ? `${place}の黒石${n}個、切られそうだよ！助けてあげよう`
          : `${place}の黒石、取られそうだよ！`,
      highlight: ownAtari.stones,
      tone: 'danger',
      phase,
    }
  }

  // 相手のアタリ（取れるチャンス）
  const oppAtari = opp
    .filter((g) => g.liberties.length === 1)
    .sort((a, b) => b.stones.length - a.stones.length)[0]
  if (oppAtari) {
    const place = placeName(oppAtari.stones)
    const n = oppAtari.stones.length
    return {
      text:
        n >= 2
          ? `${place}の白石${n}個、取れるよ！チャンスだね`
          : `${place}の白石、取れるよ！`,
      highlight: oppAtari.stones,
      tone: 'chance',
      phase,
    }
  }

  // 自分の弱い石（呼吸点2つ・3個以上）— 切断の危険を早めに知らせる
  const ownWeak = own
    .filter((g) => g.liberties.length === 2 && g.stones.length >= 3)
    .sort((a, b) => b.stones.length - a.stones.length)[0]
  if (ownWeak && phase !== 'opening') {
    return {
      text: `${placeName(ownWeak.stones)}の黒石、ちょっと弱いかも。守れると安心だよ`,
      highlight: ownWeak.stones,
      tone: 'danger',
      phase,
    }
  }

  // フェーズが切り替わった直後は局面の説明を優先
  if (prevPhase && prevPhase !== phase) {
    return {
      text: PHASE_LINES[phase][0],
      highlight: [],
      tone: 'focus',
      phase,
    }
  }

  // 形勢・候補手集中度ベースの助言。急所ならその手を指す
  const text = adviceLine(phase, info, moveCount)
  const urgent =
    info.topProb !== undefined && info.topProb >= 0.5 && phase !== 'opening'
  return {
    text,
    highlight: urgent && info.topMove ? [info.topMove] : [],
    tone: 'focus',
    phase,
  }
}
