// 味方キャラの言語化（ルールベース、LLM不要）
// 危ない石の場所を言葉と盤面ハイライトで指し示し、
// 現在の状況（どこが主戦場か・次にどこを狙うか）を吹き出しに出す。
// 「序盤/中盤/終盤」のフェーズ名は繰り返さず、状況の説明で伝える。
import {
  N,
  estimate,
  groupLooksDead,
  groupsOf,
  type BoardState,
  type Point,
} from './go'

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
  candidates?: { x: number; y: number; prob: number }[]
  ownership?: Float32Array | null // 黒視点 +1(黒地)..-1(白地)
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

// ---- 主戦場の判定 ----
// 盤面を 上/下/左/右/中央 の5領域に分け、「まだ決まっていない場所」
// （ownershipが中間の空点、両色に接する境界、候補手の集中、弱い石）が
// 多い領域を主戦場として言語化する。

type Region = '上' | '下' | '左' | '右' | '中央'

function regionOf(x: number, y: number): Region {
  const dx = x - 4
  const dy = y - 4
  if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) return '中央'
  if (Math.abs(dy) >= Math.abs(dx)) return dy < 0 ? '上' : '下'
  return dx < 0 ? '左' : '右'
}

const REGION_LABEL: Record<Region, string> = {
  上: '上側',
  下: '下側',
  左: '左側',
  右: '右側',
  中央: '中央',
}

interface RegionScore {
  region: Region
  contested: number // まだ決まっていない度合い
  emptiness: number // 石の少なさ（広い場所）
  center: Point // 領域の代表点（指し示し用）
}

function regionScores(board: BoardState, ev: EvalInfo): RegionScore[] {
  const regions: Region[] = ['上', '下', '左', '右', '中央']
  const acc = new Map<Region, { contested: number; stones: number; sx: number; sy: number; w: number }>()
  for (const r of regions) acc.set(r, { contested: 0, stones: 0, sx: 0, sy: 0, w: 0 })

  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const a = acc.get(regionOf(x, y))!
      const c = board[y][x]
      if (c !== 0) {
        a.stones++
        continue
      }
      // 空点の「決まってなさ」: ownershipが中間ほど高い。
      // ownershipがなければ、両色の石に接する境界の空点を熱い場所とみなす。
      let heat: number
      if (ev.ownership) {
        heat = 1 - Math.abs(ev.ownership[y * N + x])
      } else {
        let touchB = false
        let touchW = false
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
          if (nx < 0 || nx >= N || ny < 0 || ny >= N) continue
          if (board[ny][nx] === 1) touchB = true
          else if (board[ny][nx] === 2) touchW = true
        }
        heat = touchB && touchW ? 1 : touchB || touchW ? 0.35 : 0.1
      }
      a.contested += heat
      a.sx += x * heat
      a.sy += y * heat
      a.w += heat
    }
  }
  // 候補手が集中している領域は「次に打つべき場所」として重みを足す
  for (const cand of ev.candidates ?? []) {
    const a = acc.get(regionOf(cand.x, cand.y))!
    a.contested += cand.prob * 6
  }
  // 弱い石（呼吸点2以下）のある領域も主戦場になりやすい
  for (const color of [1, 2] as const) {
    for (const g of groupsOf(board, color)) {
      if (g.liberties.length > 2) continue
      if (groupLooksDead(board, g.stones, color, ev.ownership)) continue
      const cx = g.stones.reduce((s, p) => s + p.x, 0) / g.stones.length
      const cy = g.stones.reduce((s, p) => s + p.y, 0) / g.stones.length
      acc.get(regionOf(Math.round(cx), Math.round(cy)))!.contested += 1.5
    }
  }

  return regions.map((region) => {
    const a = acc.get(region)!
    return {
      region,
      contested: a.contested,
      emptiness: -a.stones,
      center:
        a.w > 0
          ? { x: Math.round(a.sx / a.w), y: Math.round(a.sy / a.w) }
          : { x: 4, y: 4 },
    }
  })
}

/** 状況を説明して次に狙う場所を提案する一文を作る */
function situationLine(
  board: BoardState,
  phase: Phase,
  ev: EvalInfo,
  moveCount: number,
): { text: string; highlight: Point[] } {
  const scores = regionScores(board, ev)
  const lead = ev.scoreLead
  const variant = Math.floor(moveCount / 6) % 2

  if (phase === 'opening') {
    // 石の少ない側＝まだ広い場所を勧める。同じ側ばかり繰り返さないよう、
    // 広い上位3領域を手数で回す
    const openList = [...scores].sort((a, b) => b.emptiness - a.emptiness)
    const open = openList[Math.floor(moveCount / 2) % Math.min(3, openList.length)]
    const label = REGION_LABEL[open.region]
    const text =
      open.region === '中央'
        ? variant
          ? '隅や辺を広く打っていこう'
          : '大きなところから、ふんわり広げよう'
        : variant
          ? `${label}はまだ広いよ。大きなところを打とう`
          : `${label}が空いてるね。広く構えよう`
    return { text, highlight: [] }
  }

  const hot = [...scores].sort((a, b) => b.contested - a.contested)[0]
  const label = REGION_LABEL[hot.region]
  const point = ev.topMove ? [ev.topMove] : []

  if (phase === 'end') {
    if (lead >= 2.5)
      return { text: `少しリードしてるよ。${label}をふんわり守ろう`, highlight: point }
    if (lead <= -2.5)
      return { text: `少し押されてるよ。${label}の寄せで取り返そう`, highlight: point }
    return {
      text: variant
        ? `${label}の寄せが大事だよ。1目ずつ得しよう`
        : `残りは${label}あたりだね。境界を丁寧に打とう`,
      highlight: point,
    }
  }

  // 中盤: 主戦場を名指しして、形勢に応じた打ち方を添える
  if (lead >= 6)
    return { text: `だいぶリードしてるよ。${label}をふんわり打てば大丈夫`, highlight: point }
  if (lead >= 2.5)
    return { text: `少しリードしてるよ。${label}で無理せず打とう`, highlight: point }
  if (lead <= -6)
    return { text: `ちょっと苦しいけど、${label}が勝負どころだよ`, highlight: point }
  if (lead <= -2.5)
    return { text: `少し押されてるよ。${label}の大きなところを狙おう`, highlight: point }
  const evenLines = [
    `${label}が主戦場だよ。そこを狙おう`,
    `今は${label}が熱いね。地の境界を意識しよう`,
    `${label}の境界が大事だよ。大きな一手を打とう`,
  ]
  return {
    text: evenLines[Math.floor(moveCount / 2) % evenLines.length],
    highlight: point,
  }
}

/**
 * 黒番の局面に対するキャラの実況を作る。
 * 優先順位: 自分のアタリ > 相手のアタリ（取れる） > 自分の弱い石（呼吸点2）
 *           > 急所 > 終局提案 > 状況説明＋次に狙う場所
 * 死に石・助けても意味がない石には警告を出さない。
 */
export function makeCommentary(
  board: BoardState,
  moveCount: number,
  ev?: EvalInfo,
  prevPhase?: Phase | null,
): Commentary {
  void prevPhase // フェーズ名は繰り返さない方針のため未使用（互換のため残す）
  const phase = phaseOf(board, moveCount)
  const info: EvalInfo = ev ?? { scoreLead: estimate(board) }
  const ownership = info.ownership ?? null

  const own = groupsOf(board, 1)
  const opp = groupsOf(board, 2)

  // 自分のアタリ（あと1手で取られる）— 死に石は除く。一番大きい連を指す
  const ownAtari = own
    .filter(
      (g) =>
        g.liberties.length === 1 &&
        !groupLooksDead(board, g.stones, 1, ownership),
    )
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

  // 相手のアタリ（取れるチャンス）— 既に死んでいる石は取る必要がない
  const oppAtari = opp
    .filter(
      (g) =>
        g.liberties.length === 1 &&
        !groupLooksDead(board, g.stones, 2, ownership),
    )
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
    .filter(
      (g) =>
        g.liberties.length === 2 &&
        g.stones.length >= 3 &&
        !groupLooksDead(board, g.stones, 1, ownership),
    )
    .sort((a, b) => b.stones.length - a.stones.length)[0]
  if (ownWeak && phase !== 'opening') {
    return {
      text: `${placeName(ownWeak.stones)}の黒石、ちょっと弱いかも。守れると安心だよ`,
      highlight: ownWeak.stones,
      tone: 'danger',
      phase,
    }
  }

  // 急所（候補手1位への集中）— 良い機能なので維持
  if (
    info.topProb !== undefined &&
    info.topProb >= 0.5 &&
    phase !== 'opening'
  ) {
    return {
      text: 'ここが急所みたい。候補手を見てみて',
      highlight: info.topMove ? [info.topMove] : [],
      tone: 'focus',
      phase,
    }
  }

  // 盤面がほぼ決まっていたら終局を提案する
  if (ownership && moveCount >= 36) {
    let settled = 0
    for (const v of ownership) if (Math.abs(v) > 0.9) settled++
    if (settled / ownership.length > 0.88) {
      return {
        text: 'もう大きなところはなさそう。パスで終局できるよ',
        highlight: [],
        tone: 'focus',
        phase,
      }
    }
  }

  // 状況説明＋次に狙う場所の提案
  const { text, highlight } = situationLine(board, phase, info, moveCount)
  return { text, highlight, tone: 'focus', phase }
}
