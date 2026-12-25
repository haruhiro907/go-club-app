import { useEffect, useRef } from 'react'
import type { StoneSkin } from '../game/unlocks'
import {
  N,
  groupIsAlive,
  groupLooksDead,
  groupsOf,
  type BoardState,
  type Point,
} from '../game/go'

/** アタリ石の目印（死に石・取る必要のない石は除く）。
 * 自分の黒石は警告の「！」、相手の白石は狙撃マーク「◎」で区別する。 */
function atariMarks(
  board: BoardState,
  ownershipBlack?: Float32Array | null,
): { danger: Point[]; chance: Point[] } {
  const danger: Point[] = []
  const chance: Point[] = []
  for (const color of [1, 2] as const) {
    for (const g of groupsOf(board, color)) {
      if (g.liberties.length !== 1) continue
      if (groupLooksDead(board, g.stones, color, ownershipBlack)) continue
      if (groupIsAlive(board, g.stones, color)) continue
      ;(color === 1 ? danger : chance).push(...g.stones)
    }
  }
  return { danger, chance }
}

/** 死に石（取られている石）の目印。ownershipで相手地と確定した連。 */
function deadMarks(
  board: BoardState,
  ownershipBlack?: Float32Array | null,
): Point[] {
  const dead: Point[] = []
  for (const color of [1, 2] as const) {
    for (const g of groupsOf(board, color)) {
      if (groupLooksDead(board, g.stones, color, ownershipBlack)) {
        dead.push(...g.stones)
      }
    }
  }
  return dead
}

export interface CandidateMark extends Point {
  prob?: number // 候補確率 0..1（KataGo policy）
  // rank=金銀銅（振り返り用）/ kyusho=急所1手 / choice=二択（同格・ランクなし）
  style?: 'rank' | 'kyusho' | 'choice'
}

interface Props {
  board: BoardState
  lastMove?: Point | null
  candidates?: CandidateMark[]
  ownership?: Float32Array | null // 黒視点 +1(黒地)..-1(白地)。陣地ティント表示
  // 警告マークの死に石判定用 ownership（黒視点）。表示用とは別に常時渡せる
  atariOwnership?: Float32Array | null
  showAtari?: boolean
  // 死に石（取られている石）に✕マークを付ける（形勢・検討表示用）
  showDead?: boolean
  // キャラが指し示す場所（危ない石・取れる石・急所）。パルスリングで強調する。
  // 複数同時に出せる（自分の危ない石＋相手の取れる石など）
  highlights?: { points: Point[]; tone: 'danger' | 'chance' | 'focus' }[] | null
  onTap?: (x: number, y: number) => void
  // 解放要素の石スキン（未指定は定番）
  skin?: StoneSkin
}

const SIZE = 398
const PAD = 28
const STEP = (SIZE - PAD * 2) / (N - 1)

export default function Board({ board, lastMove, candidates, ownership, atariOwnership, showAtari, showDead, highlights, onTap, skin = 'classic' }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    let raf = 0
    const draw = () => {
    const wg = ctx.createLinearGradient(0, 0, SIZE, SIZE)
    wg.addColorStop(0, '#e8c877')
    wg.addColorStop(0.5, '#dcb35c')
    wg.addColorStop(1, '#cfa44e')
    ctx.fillStyle = wg
    ctx.fillRect(0, 0, SIZE, SIZE)
    if (ownership) {
      // 陣地はマスごとの色付けではなく、交点の値を補間した
      // 連続グラデーションで描く（9x9の小さい画像を滑らかに拡大）。
      // 確定地に近いほど濃く。黒地は赤色系、白地は青色系。
      const small = document.createElement('canvas')
      small.width = N
      small.height = N
      const sctx = small.getContext('2d')
      if (sctx) {
        const img = sctx.createImageData(N, N)
        for (let y = 0; y < N; y++) {
          for (let x = 0; x < N; x++) {
            const v = ownership[y * N + x]
            const conf = Math.max(0, (Math.abs(v) - 0.03) / 0.97)
            const i = (y * N + x) * 4
            if (v > 0) {
              // 黒の陣地は赤色系
              img.data[i] = 228; img.data[i + 1] = 62; img.data[i + 2] = 52
              img.data[i + 3] = Math.round(Math.pow(conf, 1.05) * 0.66 * 255)
            } else {
              // 白の陣地は青色系
              img.data[i] = 42; img.data[i + 1] = 108; img.data[i + 2] = 232
              img.data[i + 3] = Math.round(Math.pow(conf, 0.95) * 0.72 * 255)
            }
          }
        }
        sctx.putImageData(img, 0, 0)
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        // 小画像の各ピクセル中心が交点に重なる位置・大きさで拡大する
        ctx.drawImage(small, PAD - STEP / 2, PAD - STEP / 2, STEP * N, STEP * N)
      }
    }
    // 線と星は陣地の上に描き直して、濃い場所でも見えるようにする
    ctx.strokeStyle = 'rgba(91,67,34,.78)'
    ctx.lineWidth = 1.4
    for (let i = 0; i < N; i++) {
      ctx.beginPath()
      ctx.moveTo(PAD + i * STEP, PAD)
      ctx.lineTo(PAD + i * STEP, SIZE - PAD)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(PAD, PAD + i * STEP)
      ctx.lineTo(SIZE - PAD, PAD + i * STEP)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(91,67,34,.85)'
    for (const [x, y] of [[2, 2], [6, 2], [4, 4], [2, 6], [6, 6]]) {
      ctx.beginPath()
      ctx.arc(PAD + x * STEP, PAD + y * STEP, 4, 0, 7)
      ctx.fill()
    }
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const c = board[y][x]
        if (!c) continue
        const g = ctx.createRadialGradient(
          PAD + x * STEP - 5, PAD + y * STEP - 6, 2,
          PAD + x * STEP, PAD + y * STEP, STEP * 0.48,
        )
        if (skin === 'mint') {
          if (c === 1) { g.addColorStop(0, '#2fae8f'); g.addColorStop(1, '#0d5c4a') }
          else { g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#bfe9dc') }
        } else if (skin === 'gold') {
          if (c === 1) { g.addColorStop(0, '#8a6a2f'); g.addColorStop(1, '#3a2a08') }
          else { g.addColorStop(0, '#fff3c4'); g.addColorStop(1, '#e3b954') }
        } else if (c === 1) { g.addColorStop(0, '#666'); g.addColorStop(1, '#111') }
        else { g.addColorStop(0, '#fff'); g.addColorStop(1, '#cfcfcf') }
        ctx.save()
        ctx.shadowColor = 'rgba(0,0,0,.35)'
        ctx.shadowBlur = 4
        ctx.shadowOffsetY = 2
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(PAD + x * STEP, PAD + y * STEP, STEP * 0.46, 0, 7)
        ctx.fill()
        ctx.restore()
        if (skin !== 'classic') {
          // 解放スキンのきらめき（左上の小さな星）
          ctx.fillStyle = skin === 'gold' ? 'rgba(255,240,180,.95)' : 'rgba(220,255,245,.9)'
          ctx.font = 'bold 11px sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText('✦', PAD + x * STEP - STEP * 0.18, PAD + y * STEP - STEP * 0.2)
        }
      }
    }
    if (lastMove) {
      ctx.strokeStyle = '#2f7de1'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(PAD + lastMove.x * STEP, PAD + lastMove.y * STEP, STEP * 0.3, 0, 7)
      ctx.stroke()
    }
    if (candidates?.some((c) => c.style === 'kyusho' || c.style === 'choice')) {
      // 対局中アシスト: 急所は金の1手、二択は同格の2手（順位バッジなし）
      for (const c of candidates) {
        const cx = PAD + c.x * STEP
        const cy = PAD + c.y * STEP
        const kyusho = c.style === 'kyusho'
        const ring = kyusho ? '#ffd94d' : '#3fd9b6'
        ctx.strokeStyle = ring
        ctx.lineWidth = 4.5
        ctx.shadowColor = ring
        ctx.shadowBlur = 14
        ctx.beginPath()
        ctx.arc(cx, cy, STEP * 0.44, 0, 7)
        ctx.stroke()
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(cx, cy, STEP * 0.32, 0, 7)
        ctx.stroke()
        ctx.shadowBlur = 0
        ctx.fillStyle = ring
        ctx.font = kyusho ? 'bold 17px sans-serif' : 'bold 19px sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(kyusho ? '✦' : '?', cx, cy)
      }
    } else if (candidates?.length) {
      // 1位・2位・3位がひと目で分かるランクデザイン（金・銀・銅メダル、振り返り用）
      const medals = [
        { ring: '#ffd94d', badge: '#e3b954', text: '#3a2a08', r: 0.44, glow: 16 },
        { ring: '#e8edf5', badge: '#c3ccd9', text: '#2c3442', r: 0.39, glow: 8 },
        { ring: '#e0a06a', badge: '#c97e45', text: '#3a2008', r: 0.35, glow: 5 },
      ]
      candidates.slice(0, 3).forEach((c, i) => {
        const m = medals[i]
        const cx = PAD + c.x * STEP
        const cy = PAD + c.y * STEP
        ctx.strokeStyle = m.ring
        ctx.lineWidth = i === 0 ? 4.5 : 3.5
        ctx.shadowColor = m.ring
        ctx.shadowBlur = m.glow
        ctx.beginPath()
        ctx.arc(cx, cy, STEP * m.r, 0, 7)
        ctx.stroke()
        if (i === 0) {
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.arc(cx, cy, STEP * 0.32, 0, 7)
          ctx.stroke()
          ctx.shadowBlur = 0
          ctx.fillStyle = '#ffd94d'
          ctx.font = 'bold 17px sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText('✦', cx, cy)
        }
        ctx.shadowBlur = 0
        // 順位バッジ（右上）
        const bx = cx + STEP * 0.34
        const by = cy - STEP * 0.34
        ctx.fillStyle = m.badge
        ctx.strokeStyle = '#fff8e6'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(bx, by, i === 0 ? 11 : 9.5, 0, 7)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = m.text
        ctx.font = `bold ${i === 0 ? 13 : 11}px sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(i + 1), bx, by + 0.5)
      })
    }
    for (const highlight of highlights ?? []) {
      if (!highlight.points.length) continue
      // キャラの指し示し: 該当石に広がるパルスリング＋重心へのポインタ
      const colors = { danger: '229,72,77', chance: '46,196,120', focus: '255,217,77' }
      const rgb = colors[highlight.tone]
      const t = (performance.now() % 1100) / 1100
      for (const p of highlight.points) {
        const cx = PAD + p.x * STEP
        const cy = PAD + p.y * STEP
        ctx.strokeStyle = `rgba(${rgb},${0.9 - 0.65 * t})`
        ctx.lineWidth = 3.5
        ctx.beginPath()
        ctx.arc(cx, cy, STEP * (0.5 + 0.28 * t), 0, 7)
        ctx.stroke()
        ctx.strokeStyle = `rgba(${rgb},0.95)`
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.arc(cx, cy, STEP * 0.52, 0, 7)
        ctx.stroke()
      }
      // 重心の上に小さな▼ポインタ（点滅と連動して上下する）
      const gx = highlight.points.reduce((s, p) => s + p.x, 0) / highlight.points.length
      const gy = Math.min(...highlight.points.map((p) => p.y))
      const px = PAD + gx * STEP
      const py = PAD + gy * STEP - STEP * 0.78 + Math.sin(performance.now() / 240) * 3
      ctx.fillStyle = `rgba(${rgb},0.98)`
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(px - 8, py - 10)
      ctx.lineTo(px + 8, py - 10)
      ctx.lineTo(px, py + 2)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    if (showAtari) {
      // 自分の危ない黒石は赤い「！」バッジ、相手の取れる白石は
      // 緑の狙撃マーク「◎」（同心円＋十字の照準）で区別する。
      // どちらも死に石・助けても意味がない石には出さない。
      const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 220)
      const marks = atariMarks(board, atariOwnership ?? ownership)
      for (const p of marks.danger) {
        const cx = PAD + p.x * STEP
        const cy = PAD + p.y * STEP
        ctx.strokeStyle = `rgba(229,72,77,${0.45 + 0.55 * pulse})`
        ctx.lineWidth = 3
        ctx.setLineDash([5, 4])
        ctx.beginPath()
        ctx.arc(cx, cy, STEP * 0.47, 0, 7)
        ctx.stroke()
        ctx.setLineDash([])
        const bx = cx + STEP * 0.36
        const by = cy - STEP * 0.36
        const br = 9 + 2.5 * pulse
        ctx.fillStyle = `rgba(229,72,77,${0.75 + 0.25 * pulse})`
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(bx, by, br, 0, 7)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#fff'
        ctx.font = `bold ${Math.round(br * 1.25)}px sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('!', bx, by + 0.5)
      }
      for (const p of marks.chance) {
        const cx = PAD + p.x * STEP
        const cy = PAD + p.y * STEP
        const rgb = '22,163,74'
        // 狙撃マーク: 外側の照準リング（十字の刻み付き）＋内側の小円＋中心点
        const R = STEP * (0.52 + 0.05 * pulse)
        ctx.strokeStyle = `rgba(${rgb},${0.65 + 0.35 * pulse})`
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(cx, cy, R, 0, 7)
        ctx.stroke()
        ctx.lineWidth = 3.5
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          ctx.beginPath()
          ctx.moveTo(cx + dx * R * 0.78, cy + dy * R * 0.78)
          ctx.lineTo(cx + dx * R * 1.22, cy + dy * R * 1.22)
          ctx.stroke()
        }
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.arc(cx, cy, STEP * 0.2, 0, 7)
        ctx.stroke()
        ctx.fillStyle = `rgba(${rgb},0.95)`
        ctx.beginPath()
        ctx.arc(cx, cy, 3.2, 0, 7)
        ctx.fill()
        // 右上の◎バッジ
        const bx = cx + STEP * 0.38
        const by = cy - STEP * 0.38
        const br = 9.5 + 2 * pulse
        ctx.fillStyle = `rgba(${rgb},${0.8 + 0.2 * pulse})`
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(bx, by, br, 0, 7)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#fff'
        ctx.font = `bold ${Math.round(br * 1.15)}px sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('◎', bx, by + 0.5)
      }
    }
    if (showDead) {
      // 死に石は灰色の覆い＋✕で「取られている」ことを示す
      for (const p of deadMarks(board, atariOwnership ?? ownership)) {
        const cx = PAD + p.x * STEP
        const cy = PAD + p.y * STEP
        ctx.fillStyle = 'rgba(90,90,100,.45)'
        ctx.beginPath()
        ctx.arc(cx, cy, STEP * 0.46, 0, 7)
        ctx.fill()
        ctx.strokeStyle = 'rgba(255,255,255,.95)'
        ctx.lineWidth = 3.5
        ctx.lineCap = 'round'
        const r = STEP * 0.22
        ctx.beginPath()
        ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r)
        ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r)
        ctx.stroke()
      }
    }
    }
    draw()
    const marks = showAtari ? atariMarks(board, atariOwnership ?? ownership) : null
    const hasAtari = !!marks && marks.danger.length + marks.chance.length > 0
    if (hasAtari || highlights?.some((h) => h.points.length)) {
      const loop = () => { draw(); raf = requestAnimationFrame(loop) }
      raf = requestAnimationFrame(loop)
    }
    return () => cancelAnimationFrame(raf)
  }, [board, lastMove, candidates, ownership, atariOwnership, showAtari, showDead, highlights, skin])

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onTap) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = Math.round(((e.clientX - r.left) * (SIZE / r.width) - PAD) / STEP)
    const y = Math.round(((e.clientY - r.top) * (SIZE / r.height) - PAD) / STEP)
    if (x < 0 || x >= N || y < 0 || y >= N) return
    onTap(x, y)
  }

  return (
    <canvas
      ref={ref}
      width={SIZE}
      height={SIZE}
      className="board-canvas"
      onClick={handleClick}
    />
  )
}
