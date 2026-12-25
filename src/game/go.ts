// 9路盤の囲碁ロジック（プロトタイプから移植）
// 石取り・コウ・自殺手禁止・地の計算・簡易CPU・アタリ検出

export const N = 9
export const KOMI = 6.5

export type Color = 1 | 2 // 1=黒, 2=白
export type Cell = 0 | Color
export type BoardState = Cell[][]
export type Point = { x: number; y: number }
export type Move = { x: number; y: number; color: Color } | { pass: true; color: Color }

export const opponent = (c: Color): Color => (c === 1 ? 2 : 1)

export function emptyBoard(): BoardState {
  return Array.from({ length: N }, () => Array<Cell>(N).fill(0))
}

function neighbors(x: number, y: number): Point[] {
  return [
    { x: x - 1, y },
    { x: x + 1, y },
    { x, y: y - 1 },
    { x, y: y + 1 },
  ].filter((p) => p.x >= 0 && p.x < N && p.y >= 0 && p.y < N)
}

function group(board: BoardState, x: number, y: number): { stones: Point[]; libs: number } {
  const color = board[y][x]
  const seen = new Set<string>()
  const stack: Point[] = [{ x, y }]
  const stones: Point[] = []
  let libs = 0
  while (stack.length) {
    const p = stack.pop()!
    const key = `${p.x},${p.y}`
    if (seen.has(key)) continue
    seen.add(key)
    stones.push(p)
    for (const n of neighbors(p.x, p.y)) {
      if (board[n.y][n.x] === 0) libs++
      else if (board[n.y][n.x] === color && !seen.has(`${n.x},${n.y}`)) stack.push(n)
    }
  }
  return { stones, libs }
}

export interface MoveResult {
  board: BoardState
  captured: Point[]
  ko: Point | null
}

/** 着手を試す。打てなければ null（占有・コウ・自殺手）。元の盤は変更しない。 */
export function tryMove(
  board: BoardState,
  x: number,
  y: number,
  color: Color,
  ko: Point | null,
): MoveResult | null {
  if (x < 0 || x >= N || y < 0 || y >= N) return null
  if (board[y][x] !== 0) return null
  if (ko && ko.x === x && ko.y === y) return null
  const next = board.map((row) => [...row]) as BoardState
  next[y][x] = color
  const captured: Point[] = []
  for (const n of neighbors(x, y)) {
    if (next[n.y][n.x] === opponent(color)) {
      const g = group(next, n.x, n.y)
      if (g.libs === 0) captured.push(...g.stones)
    }
  }
  for (const c of captured) next[c.y][c.x] = 0
  const self = group(next, x, y)
  if (self.libs === 0) return null
  const nextKo =
    captured.length === 1 && self.stones.length === 1 && self.libs === 1 ? captured[0] : null
  return { board: next, captured, ko: nextKo }
}

/** 指定色のアタリ（あと1手で取られる）石の位置一覧 */
export function atariPoints(board: BoardState, color: Color): Point[] {
  const pts: Point[] = []
  const seen = new Set<string>()
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (board[y][x] !== color || seen.has(`${x},${y}`)) continue
      const g = group(board, x, y)
      g.stones.forEach((s) => seen.add(`${s.x},${s.y}`))
      if (g.libs === 1) pts.push(...g.stones)
    }
  }
  return pts
}

/** 地の簡易計算。黒地−白地（コミ込み）。正なら黒リード。 */
/**
 * 目数差（黒視点、コミ込み）から黒・白それぞれの目数を出す。
 * 盤面81点 = 黒地＋白地、白の合計 = 白地＋コミ6.5目。
 * 例: 黒32.0目・白25.5目＋コミ6.5目（互角）
 */
export function scoreBreakdownText(leadBlack: number): string {
  const black = (N * N + leadBlack + KOMI) / 2
  const white = (N * N - leadBlack - KOMI) / 2
  const lead =
    leadBlack >= 0
      ? `黒${leadBlack.toFixed(1)}目リード`
      : `白${Math.abs(leadBlack).toFixed(1)}目リード`
  return `黒${black.toFixed(1)}目・白${white.toFixed(1)}目＋コミ${KOMI}目（${lead}）`
}

export function estimate(board: BoardState): number {
  let black = 0
  let white = KOMI
  const seen = new Set<string>()
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const c = board[y][x]
      if (c === 1) black++
      else if (c === 2) white++
      else if (!seen.has(`${x},${y}`)) {
        const stack: Point[] = [{ x, y }]
        let region = 0
        let touchB = false
        let touchW = false
        while (stack.length) {
          const p = stack.pop()!
          const key = `${p.x},${p.y}`
          if (seen.has(key)) continue
          seen.add(key)
          region++
          for (const n of neighbors(p.x, p.y)) {
            if (board[n.y][n.x] === 1) touchB = true
            else if (board[n.y][n.x] === 2) touchW = true
            else if (!seen.has(`${n.x},${n.y}`)) stack.push(n)
          }
        }
        if (touchB && !touchW) black += region
        else if (touchW && !touchB) white += region
      }
    }
  }
  return black - white
}

export interface ScoredMove extends Point {
  score: number
}

function scoreMoves(board: BoardState, color: Color, ko: Point | null, level: number): ScoredMove[] {
  const moves: ScoredMove[] = []
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const r = tryMove(board, x, y, color, ko)
      if (!r) continue
      let near = 0
      for (const n of neighbors(x, y)) if (board[n.y][n.x] !== 0) near++
      let score: number
      if (level === 0) {
        score = Math.random() * 10 + (r.captured.length ? 5 : 0)
      } else {
        score = Math.random() * 2 + r.captured.length * 10 + near * 1.5
        score -= Math.abs(x - 4) * 0.1 + Math.abs(y - 4) * 0.1
        if (atariPoints(r.board, color).length === 0) score += 3
        if (level >= 2) score += r.captured.length * 5 + near
      }
      moves.push({ x, y, score })
    }
  }
  return moves.sort((a, b) => b.score - a.score)
}

/**
 * 連が「死に石・助けても意味がない石」に見えるかの簡易判定。
 * ownership（黒視点 +1..-1）があればそれを優先する:
 * 自分の石なのに相手の地として確定している（平均が強く相手寄り）なら死に石。
 * なければ、呼吸点に打って助けても呼吸点がほとんど増えず、
 * 周りの相手の連に余裕がある小さい連を死に石とみなす（保守的に）。
 */
export function groupLooksDead(
  board: BoardState,
  stones: Point[],
  color: Color,
  ownershipBlack?: Float32Array | null,
): boolean {
  if (groupIsAlive(board, stones, color)) return false
  if (ownershipBlack && stones.length) {
    const avg =
      stones.reduce((s, p) => s + ownershipBlack[p.y * N + p.x], 0) / stones.length
    // 黒石なのに白地として確定 / 白石なのに黒地として確定
    if (color === 1 && avg < -0.55) return true
    if (color === 2 && avg > 0.55) return true
    return false
  }
  if (stones.length > 3) return false
  const g = groupsOf(board, color).find((gr) =>
    gr.stones.some((s) => s.x === stones[0].x && s.y === stones[0].y),
  )
  if (!g || g.liberties.length !== 1) return false
  // 唯一の呼吸点に打って助けてみる
  const lib = g.liberties[0]
  const r = tryMove(board, lib.x, lib.y, color, null)
  if (!r) return true // 助ける手自体が打てない
  if (r.captured.length > 0) return false // 取れるなら生きる道がある
  const saved = group(r.board, lib.x, lib.y)
  if (saved.libs > 2) return false
  // 周囲の相手の連に余裕があるか
  const oppSeen = new Set<string>()
  for (const s of saved.stones) {
    for (const n of neighbors(s.x, s.y)) {
      if (r.board[n.y][n.x] !== opponent(color)) continue
      const k = `${n.x},${n.y}`
      if (oppSeen.has(k)) continue
      const og = group(r.board, n.x, n.y)
      og.stones.forEach((p) => oppSeen.add(`${p.x},${p.y}`))
      if (og.libs <= 3) return false // 相手も苦しいなら戦える
    }
  }
  return true
}

/** 簡易CPU（白）の着手。打てる手がなければ null（パス）。level: 0入門〜3上級 */
export function cpuChoose(
  board: BoardState,
  ko: Point | null,
  level: number,
  opponentPassed = false,
): Point | null {
  const moves = scoreMoves(board, 2, ko, level)
  if (!moves.length) return null
  // 相手がパスした終盤は、大きく負けていない限りパスして終局させる
  {
    let stones = 0
    for (const row of board) for (const c of row) if (c !== 0) stones++
    if (opponentPassed && stones >= 44 && estimate(board) < 10) return null
  }
  // 終局判断（簡易）: 盤面がほぼ埋まり、どの手を打っても白の形勢が
  // 良くならない（自分の地を埋めるだけ）ならパスする。
  // 相手がパスした直後なら、もう少し早めにパスして終局させる。
  let stones = 0
  for (const row of board) for (const c of row) if (c !== 0) stones++
  const settledAt = opponentPassed ? 36 : 56
  if (stones >= settledAt) {
    const before = estimate(board) // 黒視点。正なら白が負けている
    let bestGain = -Infinity
    for (const m of moves.slice(0, 12)) {
      const r = tryMove(board, m.x, m.y, 2, ko)
      if (!r) continue
      bestGain = Math.max(bestGain, before - estimate(r.board))
    }
    // ダメ埋め（1目）しか残っていなければパスして終局へ進む。
    // 相手がパスした直後は、寄せで少し得する程度（2目以下）でも
    // パスして終局させる（大きく負けている場合を除く）。
    if (bestGain <= 1.01) return null
    if (opponentPassed && bestGain <= 2.01 && before < 10) return null
  }
  // 弱い側は上位手から広くランダムに選んで、初心者でも勝てる余地を作る
  if (level === 0)
    return moves[Math.floor(Math.random() * Math.min(20, moves.length))]
  if (level === 1)
    return moves[Math.floor(Math.random() * Math.min(6, moves.length))]
  return moves[0]
}

/** アシスト候補手（指定色のおすすめ、既定は黒） */
export function candidateChoose(
  board: BoardState,
  ko: Point | null,
  color: Color = 1,
): Point | null {
  let best: ScoredMove | null = null
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const r = tryMove(board, x, y, color, ko)
      if (!r) continue
      let score = r.captured.length * 10 + Math.random()
      for (const n of neighbors(x, y)) if (board[n.y][n.x] !== 0) score += 1.5
      if (!best || score > best.score) best = { x, y, score }
    }
  }
  return best
}

/** 棋譜の idx 手目までの盤面とコウを再現する（振り返り・KataGo評価用） */
export function stateAt(history: Move[], idx: number): { board: BoardState; ko: Point | null } {
  let board = emptyBoard()
  let ko: Point | null = null
  for (let i = 0; i < idx; i++) {
    const h = history[i]
    if ('pass' in h) {
      ko = null
      continue
    }
    const r = tryMove(board, h.x, h.y, h.color, ko)
    if (r) {
      board = r.board
      ko = r.ko
    }
  }
  return { board, ko }
}

/** 棋譜の idx 手目までの盤面を再現する（振り返り用） */
export function boardAt(history: Move[], idx: number): BoardState {
  return stateAt(history, idx).board
}

export interface GroupInfo {
  stones: Point[]
  liberties: Point[] // 呼吸点（重複なし）
}

/** 指定色の全ての石のまとまり（連）と呼吸点を返す */
export function groupsOf(board: BoardState, color: Color): GroupInfo[] {
  const result: GroupInfo[] = []
  const seen = new Set<string>()
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (board[y][x] !== color || seen.has(`${x},${y}`)) continue
      const stones: Point[] = []
      const libSet = new Set<string>()
      const liberties: Point[] = []
      const stack: Point[] = [{ x, y }]
      while (stack.length) {
        const p = stack.pop()!
        const key = `${p.x},${p.y}`
        if (seen.has(key)) continue
        seen.add(key)
        stones.push(p)
        for (const n of neighbors(p.x, p.y)) {
          if (board[n.y][n.x] === 0) {
            const lk = `${n.x},${n.y}`
            if (!libSet.has(lk)) {
              libSet.add(lk)
              liberties.push(n)
            }
          } else if (board[n.y][n.x] === color && !seen.has(`${n.x},${n.y}`)) {
            stack.push(n)
          }
        }
      }
      result.push({ stones, liberties })
    }
  }
  return result
}

/**
 * 空点が指定色の「眼」かどうかの判定。
 * 上下左右がすべて自色の石（盤外は可）で、斜めの相手石が少なければ眼とみなす。
 * 斜め判定は保守的にする（辺・隅の眼は斜めに相手石が1つでもあれば眼としない）。
 */
export function isEye(board: BoardState, x: number, y: number, color: Color): boolean {
  if (board[y][x] !== 0) return false
  for (const n of neighbors(x, y)) {
    if (board[n.y][n.x] !== color) return false
  }
  let diagOpp = 0
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const nx = x + dx
    const ny = y + dy
    if (nx < 0 || nx >= N || ny < 0 || ny >= N) continue
    if (board[ny][nx] === opponent(color)) diagOpp++
  }
  const onEdge = x === 0 || y === 0 || x === N - 1 || y === N - 1
  return onEdge ? diagOpp === 0 : diagOpp <= 1
}

/**
 * 連が2眼で完全に生きているか。
 * 生きている連には「取れるよ」「危ない」の主張を出さないための判定。
 * 呼吸点が2つでも、それが両方とも眼なら生きている（弱い石ではない）。
 */
export function groupIsAlive(board: BoardState, stones: Point[], color: Color): boolean {
  if (!stones.length) return false
  const g = groupsOf(board, color).find((gr) =>
    gr.stones.some((s) => s.x === stones[0].x && s.y === stones[0].y),
  )
  if (!g) return false
  const eyes = g.liberties.filter((l) => isEye(board, l.x, l.y, color))
  return eyes.length >= 2
}
