// 味方キャラの言語化（ルールベース、LLM不要）
// 危ない石・取れる石の場所を言葉と盤面ハイライトで指し示し、
// 現在の状況（どこが主戦場か・次にどこを狙うか）を吹き出しに出す。
// 「序盤/中盤/終盤」のフェーズ名は繰り返さず、状況の説明で伝える。
//
// 候補手（ヒント）と実況が矛盾しないよう、どちらも同じ評価結果
// （EvalInfo / classifyAssist）から文言を作る。自動実況の指し示しも
// 2026-12-25方針に従う: 急所のときだけ1手、二択ならランクなし2手、
// 候補が割れていれば場所を示さず形勢の概況だけ言う。
import {
  N,
  estimate,
  groupIsAlive,
  groupLooksDead,
  groupsOf,
  tryMove,
  type BoardState,
  type Point,
} from './go'

export type Phase = 'opening' | 'middle' | 'end'
export type HighlightTone = 'danger' | 'chance' | 'focus'

export interface Highlight {
  points: Point[]
  tone: HighlightTone
}

export interface Commentary {
  text: string
  // 指し示しは複数出せる（自分の危ない石＋相手の取れる石など）
  highlights: Highlight[]
  // 自動表示のアシスト判定（急所1手／二択2手）。候補なし・警告時は未設定
  assist?: AssistHint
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

/**
 * 文言バリエーションの選択。手数から決定的に選ぶので、
 * 同じ局面で再生成しても文言がころころ変わらない。
 */
function pick(lines: string[], moveCount: number): string {
  const i = Math.abs(Math.floor(moveCount / 2)) % lines.length
  return lines[i]
}

/**
 * 状況説明。候補が割れている局面では場所を特定せず、
 * 形勢の概況だけを言う（2026-12-25方針: 自分で考えさせる）。
 * 急所・二択の指し示しは makeCommentary 側で判定して出す。
 */
function situationLine(
  phase: Phase,
  ev: EvalInfo,
  moveCount: number,
): { text: string; highlights: Highlight[] } {
  const lead = ev.scoreLead
  if (phase === 'opening') {
    return {
      text: pick(
        [
          '隅や辺を広く打っていこう',
          '大きなところから、ふんわり広げよう',
          'のびのびと地の土台を作ろう',
          '広いところを打って、ゆったり進めよう',
        ],
        moveCount,
      ),
      highlights: [],
    }
  }
  if (phase === 'end') {
    if (lead >= 2.5)
      return {
        text: pick(
          [
            '少しリードしてるよ。無理せず寄せよう',
            'リードしてるね。このまま丁寧に打とう',
            'このまま丁寧に。境界を固めよう',
          ],
          moveCount,
        ),
        highlights: [],
      }
    if (lead <= -2.5)
      return {
        text: pick(
          [
            '少し押されてるよ。寄せで取り返そう',
            'まだ取り返せるよ。1目ずつ得しよう',
            '境界は相手より先に打とう',
          ],
          moveCount,
        ),
        highlights: [],
      }
    return {
      text: pick(
        [
          '寄せが大事だよ。1目ずつ得しよう',
          '境界を丁寧に打とう',
          '僅差だね。大きな寄せを狙おう',
        ],
        moveCount,
      ),
      highlights: [],
    }
  }
  // 中盤: 形勢の概況だけ言う（場所は示さない）
  if (lead >= 6)
    return {
      text: pick(
        [
          'だいぶリードしてるよ。ふんわり打てば大丈夫',
          'かなり優勢だね。無理に攻めず地を固めよう',
          'リードは十分。相手に合わせるくらいでいいよ',
          '優勢だよ。守りながら進めよう',
        ],
        moveCount,
      ),
      highlights: [],
    }
  if (lead >= 2.5)
    return {
      text: pick(
        [
          '少しリードしてるよ。無理せず打とう',
          'いい流れだね。堅く進めよう',
          'リードを守りつつ広げよう',
        ],
        moveCount,
      ),
      highlights: [],
    }
  if (lead <= -6)
    return {
      text: pick(
        [
          'ちょっと苦しいけど、まだ勝負はこれからだよ',
          '劣勢だけど、大きな手を狙おう',
          'ここからだよ。相手の地を荒らそう',
        ],
        moveCount,
      ),
      highlights: [],
    }
  if (lead <= -2.5)
    return {
      text: pick(
        [
          '少し押されてるよ。大きなところを狙おう',
          'まだまだこれから。取り返そう',
          '攻めの手を打とう',
        ],
        moveCount,
      ),
      highlights: [],
    }
  return {
    text: pick(
      [
        '互角だね。地の境界を意識しよう',
        '今は互角だよ。大きな一手を打とう',
        '境界が大事だよ。主導権を取ろう',
      ],
      moveCount,
    ),
    highlights: [],
  }
}

/**
 * 候補手1位の説明文。実況と同じ盤面判定から作るので、
 * 「取れる」「危ない」と実況が言っている内容と食い違わない。
 */
export function describeCandidate(
  board: BoardState,
  top: Point,
  ownership?: Float32Array | null,
): string {
  const place = placeName([top])
  // 候補手が相手のアタリ石を取る手なら、◎の石と結びつけて言う
  for (const g of groupsOf(board, 2)) {
    if (g.liberties.length !== 1) continue
    if (groupLooksDead(board, g.stones, 2, ownership) || groupIsAlive(board, g.stones, 2)) continue
    const lib = g.liberties[0]
    if (lib.x === top.x && lib.y === top.y) {
      const n = g.stones.length
      return n >= 2
        ? `ここが急所！${place}で◎の白石${n}個を取れるよ！`
        : `ここが急所！${place}で◎の白石を取れるよ！`
    }
  }
  // 候補手が自分のアタリ石を助ける手なら、その旨を言う
  for (const g of groupsOf(board, 1)) {
    if (g.liberties.length !== 1) continue
    if (groupLooksDead(board, g.stones, 1, ownership) || groupIsAlive(board, g.stones, 1)) continue
    const lib = g.liberties[0]
    if (lib.x === top.x && lib.y === top.y) {
      return `ここが急所！${place}で危ない黒石を助けられるよ`
    }
  }
  return `ここが急所！${place}が分かれ目だよ`
}

/**
 * アシスト候補手の判定（2026-12-25方針）。
 * ニューラルネット1回分の policy 確率だけで決め、ランダム性は入れない。
 * - 急所: 1位が40%以上かつ2位の2倍以上 → その1手だけ示す
 * - 二択: 1位と2位の比が2倍未満で合計40%以上 → ランク付けせず2手を示す
 *   （急所の「2倍以上」と補完関係にして、判定の隙間を作らない）
 * - 候補なし: どれも似た確率 → 示さず自分で考えさせる
 * 危ない石・取れる石のマークはこの判定と無関係に常時表示する。
 */
export type AssistKind = 'kyusho' | 'choice' | 'none'
export interface AssistHint {
  kind: AssistKind
  points: { x: number; y: number; prob: number }[]
}
export function classifyAssist(
  candidates: { x: number; y: number; prob: number }[],
): AssistHint {
  const [top, second] = candidates
  if (!top) return { kind: 'none', points: [] }
  if (top.prob >= 0.4 && (!second || top.prob >= second.prob * 2)) {
    return { kind: 'kyusho', points: [top] }
  }
  if (second && top.prob < second.prob * 2 && top.prob + second.prob >= 0.4) {
    return { kind: 'choice', points: [top, second] }
  }
  return { kind: 'none', points: [] }
}

/** アシスト判定に合わせたキャラの言葉（急所／二択／自分で考えよう） */
export function describeAssist(
  board: BoardState,
  hint: AssistHint,
  ownership?: Float32Array | null,
): string {
  if (hint.kind === 'kyusho') return describeCandidate(board, hint.points[0], ownership)
  if (hint.kind === 'choice') {
    const a = placeName([hint.points[0]])
    const b = placeName([hint.points[1]])
    return a === b
      ? `この二択だね！${a}の2つの手、どっちがいいと思う？`
      : `この二択だね！${a}と${b}、どっちがいいと思う？`
  }
  return 'ここは候補が割れてるよ。自分で考えてみよう！'
}

/**
 * 黒番の局面に対するキャラの実況を作る。
 * 優先順位: 自分のアタリと相手のアタリ（両方あれば両方言う）
 *           > 相手の弱い石（狙える）/ 自分の弱い石
 *           > 終局提案 > 急所／二択（アシスト判定）> 状況説明（形勢の概況）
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
        !groupLooksDead(board, g.stones, 1, ownership) &&
        !groupIsAlive(board, g.stones, 1),
    )
    .sort((a, b) => b.stones.length - a.stones.length)[0]
  // 相手のアタリ（取れるチャンス）— 既に死んでいる石は取る必要がない
  const oppAtari = opp
    .filter(
      (g) =>
        g.liberties.length === 1 &&
        !groupLooksDead(board, g.stones, 2, ownership) &&
        !groupIsAlive(board, g.stones, 2),
    )
    .sort((a, b) => b.stones.length - a.stones.length)[0]

  if (ownAtari && oppAtari) {
    // 両方あるときは両方言う。取る手で自分の石も助かるならそれを最優先に、
    // そうでなければ大きいほうを先に言って、もう一方も必ず伝える。
    const ownPlace = placeName(ownAtari.stones)
    const oppPlace = placeName(oppAtari.stones)
    const ownN = ownAtari.stones.length
    const oppN = oppAtari.stones.length
    const cap = oppAtari.liberties[0]
    const r = tryMove(board, cap.x, cap.y, 1, null)
    const captureSaves =
      !!r &&
      r.captured.length > 0 &&
      !groupsOf(r.board, 1).some(
        (g) =>
          g.liberties.length === 1 &&
          g.stones.some((s) =>
            ownAtari.stones.some((o) => o.x === s.x && o.y === s.y),
          ),
      )
    const highlights: Highlight[] = [
      { points: oppAtari.stones, tone: 'chance' },
      { points: ownAtari.stones, tone: 'danger' },
    ]
    if (captureSaves) {
      return {
        text: `${oppPlace}の白石${oppN >= 2 ? `${oppN}個` : ''}、◎を取れば${ownPlace}の黒石も助かるよ！一石二鳥だね`,
        highlights,
        phase,
      }
    }
    if (oppN >= ownN) {
      return {
        text: pick(
          [
            `${oppPlace}の白石${oppN >= 2 ? `${oppN}個` : ''}、◎で取れるよ！でも${ownPlace}の黒石も危ないから気をつけて`,
            `チャンス！${oppPlace}の◎を取れるよ。${ownPlace}の黒石の守りも忘れずにね`,
          ],
          moveCount,
        ),
        highlights,
        phase,
      }
    }
    return {
      text: `${ownPlace}の黒石${ownN >= 2 ? `${ownN}個` : ''}が危ないよ！でも${oppPlace}の◎の白石も取れるから、守ってから狙おう`,
      highlights,
      phase,
    }
  }

  if (oppAtari) {
    const place = placeName(oppAtari.stones)
    const n = oppAtari.stones.length
    return {
      text: pick(
        n >= 2
          ? [
              `${place}の白石${n}個、◎で取れるよ！チャンスだね`,
              `◎の白石${n}個、取っちゃおう！`,
              `${place}の白石${n}個がアタリだよ。◎を狙って！`,
            ]
          : [
              `${place}の白石、◎で取れるよ！`,
              `◎の白石、取れるよ！`,
              `${place}の白石がアタリだよ。◎を狙って！`,
            ],
        moveCount,
      ),
      highlights: [{ points: oppAtari.stones, tone: 'chance' }],
      phase,
    }
  }

  if (ownAtari) {
    const place = placeName(ownAtari.stones)
    const n = ownAtari.stones.length
    return {
      text: pick(
        n >= 2
          ? [
              `${place}の黒石${n}個、切られそうだよ！助けてあげよう`,
              `${place}の黒石${n}個がアタリだよ！守ろう`,
            ]
          : [
              `${place}の黒石、取られそうだよ！`,
              `${place}の黒石がアタリだよ！助けよう`,
            ],
        moveCount,
      ),
      highlights: [{ points: ownAtari.stones, tone: 'danger' }],
      phase,
    }
  }

  // 弱い石（呼吸点2つ）。相手の弱い石は「狙える」、自分の弱い石は早めの警告。
  // 両方あれば両方言う。
  const ownWeak =
    phase !== 'opening'
      ? own
          .filter(
            (g) =>
              g.liberties.length === 2 &&
              g.stones.length >= 3 &&
              !groupLooksDead(board, g.stones, 1, ownership) &&
        !groupIsAlive(board, g.stones, 1),
          )
          .sort((a, b) => b.stones.length - a.stones.length)[0]
      : undefined
  const oppWeak =
    phase !== 'opening'
      ? opp
          .filter(
            (g) =>
              g.liberties.length === 2 &&
              g.stones.length >= 2 &&
              !groupLooksDead(board, g.stones, 2, ownership) &&
        !groupIsAlive(board, g.stones, 2),
          )
          .sort((a, b) => b.stones.length - a.stones.length)[0]
      : undefined
  if (ownWeak && oppWeak) {
    return {
      text: `${placeName(oppWeak.stones)}の白石、弱ってるよ。狙えるね。${placeName(ownWeak.stones)}の黒石も少し弱いから気をつけて`,
      highlights: [
        { points: oppWeak.stones, tone: 'chance' },
        { points: ownWeak.stones, tone: 'danger' },
      ],
      phase,
    }
  }
  if (oppWeak) {
    return {
      text: pick(
        [
          `${placeName(oppWeak.stones)}の白石、弱ってるよ。攻めると取れそうだね`,
          `${placeName(oppWeak.stones)}の白石が苦しそう。狙い目だよ`,
        ],
        moveCount,
      ),
      highlights: [{ points: oppWeak.stones, tone: 'chance' }],
      phase,
    }
  }
  if (ownWeak) {
    return {
      text: pick(
        [
          `${placeName(ownWeak.stones)}の黒石、ちょっと弱いかも。守れると安心だよ`,
          `${placeName(ownWeak.stones)}の黒石、呼吸が苦しそう。つないでおこう`,
        ],
        moveCount,
      ),
      highlights: [{ points: ownWeak.stones, tone: 'danger' }],
      phase,
    }
  }

  // 盤面がほぼ決まっていたら終局を提案する（候補手の指し示しより優先）
  if (ownership && moveCount >= 36) {
    let settled = 0
    for (const v of ownership) if (Math.abs(v) > 0.9) settled++
    if (settled / ownership.length > 0.88) {
      return {
        text: pick(
          [
            'もう大きなところはなさそう。パスで終局できるよ',
            '盤面が決まってきたね。パスで終局しよう',
          ],
          moveCount,
        ),
        highlights: [],
        phase,
      }
    }
  }

  // 自動表示にもアシスト新方針を適用する（2026-12-25）。
  // 急所ならその1手だけ、二択ならランクなし2手を示して考えさせ、
  // 候補が割れていれば場所を示さず下の状況説明（形勢の概況）に落とす。
  if (info.candidates?.length) {
    const hint = classifyAssist(info.candidates)
    if (hint.kind === 'kyusho') {
      const place = placeName([hint.points[0]])
      return {
        text: pick(
          [
            `ここが急所みたい。${place}を見てみて`,
            `${place}が急所だよ。ここを打てるかが分かれ目だね`,
            `勝負どころは${place}だよ。ここを打てるかが分かれ目だね`,
          ],
          moveCount,
        ),
        highlights: [],
        assist: hint,
        phase,
      }
    }
    if (hint.kind === 'choice') {
      return {
        text: describeAssist(board, hint, ownership),
        highlights: [],
        assist: hint,
        phase,
      }
    }
  }

  // 状況説明（場所は示さず形勢の概況だけ）
  const { text, highlights } = situationLine(phase, info, moveCount)
  return { text, highlights, phase }
}
