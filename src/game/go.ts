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

/** 簡易CPU（白）の着手。打てる手がなければ null（パス）。level: 0入門〜3上級 */
export function cpuChoose(board: BoardState, ko: Point | null, level: number): Point | null {
  const moves = scoreMoves(board, 2, ko, level)
  if (!moves.length) return null
  if (level === 0) return moves[Math.floor(Math.random() * Math.min(8, moves.length))]
  return moves[0]
}

/** アシスト候補手（黒のおすすめ） */
export function candidateChoose(board: BoardState, ko: Point | null): Point | null {
  let best: ScoredMove | null = null
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const r = tryMove(board, x, y, 1, ko)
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
