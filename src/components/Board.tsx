import { useEffect, useRef } from 'react'
import { N, atariPoints, type BoardState, type Point } from '../game/go'

interface Props {
  board: BoardState
  lastMove?: Point | null
  candidate?: Point | null
  showAtari?: boolean
  onTap?: (x: number, y: number) => void
}

const SIZE = 398
const PAD = 28
const STEP = (SIZE - PAD * 2) / (N - 1)

export default function Board({ board, lastMove, candidate, showAtari, onTap }: Props) {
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
    ctx.strokeStyle = '#5b4322'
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
    ctx.fillStyle = '#5b4322'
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
    if (candidate) {
      ctx.strokeStyle = '#ffd94d'
      ctx.lineWidth = 4
      ctx.shadowColor = '#ffd94d'
      ctx.shadowBlur = 14
      ctx.beginPath()
      ctx.arc(PAD + candidate.x * STEP, PAD + candidate.y * STEP, STEP * 0.42, 0, 7)
      ctx.stroke()
      ctx.shadowBlur = 0
    }
  }, [board, lastMove, candidate, showAtari])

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
