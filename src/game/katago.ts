// KataGo ブラウザ実行の実証（ONNX Runtime Web + b10c128 ONNXモデル）
// 入力エンコードは KataGo fillRowV7（22空間プレーン + 19グローバル）準拠。
// 簡略化: シチョウ（ラダー）プレーン 14-17 は未実装（0埋め）、
// 陣地プレーン 18/19 は簡易計算。核の検証（候補手・形勢が実用速度で出るか）用。
import type { BoardState, Color, Move, Point } from './go'
import { N, KOMI, opponent, tryMove } from './go'

export const MODEL_URL =
  new URLSearchParams(location.search).get('model') ??
  'https://huggingface.co/dlwj/gobanlens-v3/resolve/main/katago_b10c128_fp16.onnx'

export interface KataGoResult {
  winrate: number // 手番側の勝率 0..1
  scoreLead: number // 手番側から見た目数差
  candidates: { x: number; y: number; prob: number }[] // 上位5手
  policyMoves: { x: number; y: number; prob: number }[] // 全合法手（確率降順、CPU着手サンプリング用）
  passProb: number
  ownership: Float32Array // N*N, 手番側視点 +1..-1
  backend: string
  loadMs: number
  evalMs: number
}

function neighbors(x: number, y: number): Point[] {
  return [
    { x: x - 1, y },
    { x: x + 1, y },
    { x, y: y - 1 },
    { x, y: y + 1 },
  ].filter((p) => p.x >= 0 && p.x < N && p.y >= 0 && p.y < N)
}

function liberties(board: BoardState, x: number, y: number): number {
  const color = board[y][x]
  const seen = new Set<string>()
  const stack = [{ x, y }]
  let libs = 0
  while (stack.length) {
    const p = stack.pop()!
    const k = `${p.x},${p.y}`
    if (seen.has(k)) continue
    seen.add(k)
    for (const n of neighbors(p.x, p.y)) {
      if (board[n.y][n.x] === 0) libs++
      else if (board[n.y][n.x] === color) stack.push(n)
    }
  }
  return libs
}

/** 簡易な「現在の陣地」: 石 + 片側だけに囲まれた空点 */
function areaMap(board: BoardState): Int8Array {
  const area = new Int8Array(N * N)
  const seen = new Set<string>()
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const c = board[y][x]
      if (c !== 0) {
        area[y * N + x] = c
        continue
      }
      if (seen.has(`${x},${y}`)) continue
      const region: Point[] = []
      const stack = [{ x, y }]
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
          else stack.push(n)
        }
      }
      const owner = touchB && !touchW ? 1 : touchW && !touchB ? 2 : 0
      for (const p of region) area[p.y * N + p.x] = owner
    }
  return area
}

export function encodeInputs(
  board: BoardState,
  pla: Color,
  history: Move[],
  ko: Point | null,
): { bin: Float32Array; global: Float32Array } {
  const bin = new Float32Array(22 * N * N)
  const set = (plane: number, x: number, y: number) => {
    bin[plane * N * N + y * N + x] = 1
  }
  const opp = opponent(pla)
  const area = areaMap(board)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      set(0, x, y) // on board
      const c = board[y][x]
      if (c === pla) set(1, x, y)
      else if (c === opp) set(2, x, y)
      if (c !== 0) {
        const libs = liberties(board, x, y)
        if (libs >= 1 && libs <= 3) set(2 + libs, x, y) // 3,4,5
      }
      if (area[y * N + x] === pla) set(18, x, y)
      else if (area[y * N + x] === opp) set(19, x, y)
    }
  if (ko) set(6, ko.x, ko.y)

  const global = new Float32Array(19)
  // 直近5手の履歴（プレーン9-13、パスはglobal 0-4）
  for (let i = 0; i < 5; i++) {
    const m = history[history.length - 1 - i]
    if (!m) break
    if ('pass' in m) global[i] = 1
    else set(9 + i, m.x, m.y)
  }
  // selfKomi: 黒番なら -KOMI、白番なら +KOMI（中国ルール想定）
  const selfKomi = pla === 2 ? KOMI : -KOMI
  global[5] = selfKomi / 20
  // ルール: 簡易コウ(0,0) / 自殺手不可(0) / 中国ルール=area(0) / tax none(0)
  // コミ偶奇の三角波（9路=81奇数、drawableKomisAreEven=false）
  const komiFloor = Math.floor((selfKomi - 1) / 2) * 2 + 1
  const delta = Math.min(2, Math.max(0, selfKomi - komiFloor))
  global[18] = delta < 0.5 ? delta : delta < 1.5 ? 1 - delta : delta - 2
  return { bin, global }
}

export type KataGoStatus = 'idle' | 'loading' | 'ready' | 'error'

let kataStatus: KataGoStatus = 'idle'
const statusListeners = new Set<(s: KataGoStatus) => void>()

function setKataStatus(s: KataGoStatus) {
  kataStatus = s
  statusListeners.forEach((cb) => cb(s))
}

export function getKataGoStatus(): KataGoStatus {
  return kataStatus
}

export function subscribeKataGoStatus(cb: (s: KataGoStatus) => void): () => void {
  statusListeners.add(cb)
  return () => statusListeners.delete(cb)
}

/** モデルを先読みする。失敗しても例外は投げず、状態を error にする（再試行可）。 */
export async function preloadKataGo(): Promise<boolean> {
  try {
    await loadSession()
    return true
  } catch {
    return false
  }
}

let sessionPromise: Promise<{ session: unknown; backend: string; loadMs: number }> | null = null

async function loadSession() {
  if (!sessionPromise) {
    setKataStatus('loading')
    sessionPromise = (async () => {
      const t0 = performance.now()
      const ort = await import('onnxruntime-web')
      let backend = 'wasm'
      let session
      try {
        session = await ort.InferenceSession.create(MODEL_URL, {
          executionProviders: ['webgpu'],
        })
        backend = 'webgpu'
      } catch {
        session = await ort.InferenceSession.create(MODEL_URL, {
          executionProviders: ['wasm'],
        })
      }
      setKataStatus('ready')
      return { session, backend, loadMs: performance.now() - t0 }
    })().catch((e) => {
      // 失敗時は次回再試行できるように戻す
      sessionPromise = null
      setKataStatus('error')
      throw e
    })
  }
  return sessionPromise
}

export async function evaluate(
  board: BoardState,
  pla: Color,
  history: Move[],
  ko: Point | null,
): Promise<KataGoResult> {
  const ort = await import('onnxruntime-web')
  const { session, backend, loadMs } = (await loadSession()) as {
    session: Awaited<ReturnType<typeof ort.InferenceSession.create>>
    backend: string
    loadMs: number
  }
  const { bin, global } = encodeInputs(board, pla, history, ko)
  const t0 = performance.now()
  const out = await session.run({
    bin_inputs: new ort.Tensor('float32', bin, [1, 22, N, N]),
    global_inputs: new ort.Tensor('float32', global, [1, 19]),
  })
  const evalMs = performance.now() - t0

  const policy = out.policy_board.data as Float32Array
  const passLogit = (out.policy_pass.data as Float32Array)[0]
  const value = out.value_logits.data as Float32Array
  const score = out.score_raw.data as Float32Array
  const ownership = out.ownership.data as Float32Array

  // 合法手だけに softmax
  const logits: { x: number; y: number; logit: number }[] = []
  let maxLogit = passLogit
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      if (board[y][x] !== 0) continue
      if (ko && ko.x === x && ko.y === y) continue
      if (!tryMove(board, x, y, pla, ko)) continue // 自殺手など非合法手を除く
      const logit = policy[y * N + x]
      logits.push({ x, y, logit })
      if (logit > maxLogit) maxLogit = logit
    }
  let sum = Math.exp(passLogit - maxLogit)
  for (const l of logits) sum += Math.exp(l.logit - maxLogit)
  const policyMoves = logits
    .map((l) => ({ x: l.x, y: l.y, prob: Math.exp(l.logit - maxLogit) / sum }))
    .sort((a, b) => b.prob - a.prob)
  const candidates = policyMoves.slice(0, 5)

  const vmax = Math.max(...value)
  const vexp = [...value].map((v) => Math.exp(v - vmax))
  const winrate = vexp[0] / (vexp[0] + vexp[1] + vexp[2])

  return {
    winrate,
    scoreLead: 20 * score[2],
    candidates,
    policyMoves,
    passProb: Math.exp(passLogit - maxLogit) / sum,
    ownership,
    backend,
    loadMs,
    evalMs,
  }
}

/**
 * CPUの強さ設定。policy分布から温度サンプリングで着手を選ぶ。
 * 弱いほど温度が高く（分布が平らになり、次善手・悪手も拾う）、
 * 上位何手までを候補にするか（topK）も広げる。
 * blunderRate は「見落とし」の再現で、全合法手から一様に選ぶ確率。
 * 入門は石の取り・守りを見落とすことがあり、上級はほぼ最善手寄りになる。
 */
export const CPU_LEVELS = [
  // 入門・初級は初心者でも勝てるよう、温度・候補範囲・見落とし率を大きめに
  { name: '入門', temperature: 5.0, topK: 40, blunderRate: 0.35 },
  { name: '初級', temperature: 2.0, topK: 20, blunderRate: 0.12 },
  { name: '中級', temperature: 0.55, topK: 8, blunderRate: 0 },
  { name: '上級', temperature: 0.18, topK: 5, blunderRate: 0 },
] as const

/**
 * KataGo評価（CPU=白番視点）からCPUの着手を選ぶ。
 * 戻り値 null はパス。合法手がなければパス。
 * opponentPassed: 直前に相手がパスしたか（終局判断に使う）。
 */
export function chooseCpuMove(
  result: KataGoResult,
  level: number,
  opponentPassed = false,
  rng: () => number = Math.random,
): Point | null {
  const cfg = CPU_LEVELS[Math.min(Math.max(level, 0), CPU_LEVELS.length - 1)]
  const moves = result.policyMoves
  if (!moves.length) return null

  // 終局判断: 良い手が残っていない／打つと自分を損なうだけならパスして終局へ。
  // - passProb が最善手の確率以上 = KataGo自身がパスを最善と見ている
  // - ownership の確定割合が高い = 盤面がほぼ決まっていて、残りは地の埋め合い
  const topProb = moves[0].prob
  let settled = 0
  for (const v of result.ownership) if (Math.abs(v) > 0.9) settled++
  const settledRatio = settled / result.ownership.length
  if (result.passProb > 0.5) return null
  if (result.passProb >= topProb && result.passProb > 0.08) return null
  if (settledRatio > 0.85 && result.passProb > 0.04) return null
  if (settledRatio > 0.92 && topProb < 0.05) return null
  if (opponentPassed) {
    // 相手がパスしたら、大きく負けていて逆転の手が濃い場合を除き、
    // パスして終局させる（両者パスで終局）
    if (result.scoreLead > -1) return null
    if (settledRatio > 0.7 && result.passProb > 0.02) return null
    if (result.passProb >= topProb * 0.5) return null
  }

  // 見落とし（弱いCPUのみ）: 全合法手から一様に選ぶ
  if (cfg.blunderRate > 0 && rng() < cfg.blunderRate) {
    const m = moves[Math.floor(rng() * moves.length)]
    return { x: m.x, y: m.y }
  }

  // 温度サンプリング: 重み = prob^(1/T)
  const pool = moves.slice(0, cfg.topK)
  const weights = pool.map((m) => Math.pow(Math.max(m.prob, 1e-12), 1 / cfg.temperature))
  const total = weights.reduce((a, b) => a + b, 0)
  let r = rng() * total
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i]
    if (r <= 0) return { x: pool[i].x, y: pool[i].y }
  }
  const last = pool[pool.length - 1]
  return { x: last.x, y: last.y }
}

/**
 * 終局時の目数差（黒−白、コミ込み）を ownership から数える。
 * ownership は手番視点なので、黒視点に直して合計しコミを引く。
 * 死に石は相手の地として数えられるため、簡易計算より正確。
 */
export function scoreFromOwnership(result: KataGoResult, pla: Color): number {
  let sum = 0
  for (const v of result.ownership) sum += pla === 1 ? v : -v
  return sum - KOMI
}
