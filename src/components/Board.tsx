import { useEffect, useRef } from 'react'
import { N, atariPoints, type BoardState, type Point } from '../game/go'

export interface CandidateMark extends Point {
  prob?: number // 候補確率 0..1（KataGo policy）。あれば%表示
}

interface Props {
  board: BoardState
  lastMove?: Point | null
  candidates?: CandidateMark[]
  ownership?: Float32Array | null // 黒視点 +1(黒地)..-1(白地)。陣地ティント表示
  showAtari?: boolean
  onTap?: (x: number, y: number) => void
}

const SIZE = 398
const PAD = 28
const STEP = (SIZE - PAD * 2) / (N - 1)

export default function Board({ board, lastMove, candidates, ownership, showAtari, onTap }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const wg = ctx.createLinearGradient(0, 0, SIZE, SIZE)
    wg.addColorStop(0, '#e8c877')
    wg.addColorStop(0.5, '#dcb35c')
    wg.addColorStop(1, '#cfa44e')
    ctx.fillStyle = wg
    ctx.fillRect(0, 0, SIZE, SIZE)
    if (ownership) {
      // 陣地はマスごとの色付けではなく、交点の値を補間した
      // 連続グラデーションで描く（9x9の小さい画像を滑らかに拡大）。
      // 確定地に近いほど濃く。黒地は青系、白地は金色系（決定写真の雰囲気）。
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
              img.data[i] = 35; img.data[i + 1] = 85; img.data[i + 2] = 215
              img.data[i + 3] = Math.round(Math.pow(conf, 1.1) * 0.62 * 255)
            } else {
              img.data[i] = 255; img.data[i + 1] = 176; img.data[i + 2] = 0
              img.data[i + 3] = Math.round(Math.pow(conf, 0.9) * 0.78 * 255)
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
    if (showAtari) {
      ctx.strokeStyle = '#e5484d'
      ctx.lineWidth = 3
      for (const p of atariPoints(board, 1)) {
        ctx.beginPath()
        ctx.arc(PAD + p.x * STEP, PAD + p.y * STEP, STEP * 0.46, 0, 7)
        ctx.stroke()
      }
    }
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const c = board[y][x]
        if (!c) continue
        const g = ctx.createRadialGradient(
          PAD + x * STEP - 5, PAD + y * STEP - 6, 2,
          PAD + x * STEP, PAD + y * STEP, STEP * 0.48,
        )
        if (c === 1) { g.addColorStop(0, '#666'); g.addColorStop(1, '#111') }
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
      }
    }
    if (lastMove) {
      ctx.strokeStyle = '#2f7de1'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(PAD + lastMove.x * STEP, PAD + lastMove.y * STEP, STEP * 0.3, 0, 7)
      ctx.stroke()
    }
    if (candidates?.length) {
      candidates.forEach((c, i) => {
        const top = i === 0
        ctx.strokeStyle = top ? '#ffd94d' : 'rgba(255,217,77,.75)'
        ctx.lineWidth = top ? 4 : 3
        ctx.shadowColor = '#ffd94d'
        ctx.shadowBlur = top ? 14 : 6
        ctx.beginPath()
        ctx.arc(PAD + c.x * STEP, PAD + c.y * STEP, STEP * (top ? 0.42 : 0.36), 0, 7)
        ctx.stroke()
        ctx.shadowBlur = 0
        if (c.prob !== undefined) {
          ctx.fillStyle = '#3a2a08'
          ctx.font = `bold ${top ? 15 : 12}px sans-serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(`${Math.round(c.prob * 100)}%`, PAD + c.x * STEP, PAD + c.y * STEP)
        }
      })
    }
  }, [board, lastMove, candidates, ownership, showAtari])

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
