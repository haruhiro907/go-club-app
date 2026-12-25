// 記録・統計（MVP P1、2026-12-25）。
// 保存済み棋譜（直近50件）から集計する純粋関数。
// 勝率は投了も負けとして数える（勝ち ÷ 全対局）。

import type { GameRecord, RecordResult } from './records'

export interface LevelStats {
  level: number
  total: number
  wins: number
  losses: number
  resigns: number
  /** 0〜1。対局がなければ null */
  winRate: number | null
}

export interface RecordStats {
  total: number
  wins: number
  losses: number
  resigns: number
  /** 0〜1。対局がなければ null */
  winRate: number | null
  /** レベルindex → 成績（対局のあるレベルのみ） */
  byLevel: Map<number, LevelStats>
  /** 直近の結果（新しい順、最大5件） */
  recent: RecordResult[]
  /** 現在の連勝数（最新が勝ちでなければ0） */
  winStreak: number
  /**
   * 連続対局日数。今日か昨日に打っていれば、そこから遡って
   * 途切れるまでの日数。どちらも打っていなければ0。
   */
  streakDays: number
  /** 今日の対局数 */
  todayCount: number
  /** 平均手数。対局がなければ null */
  avgMoves: number | null
}

function dayKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function computeStats(records: GameRecord[], now: Date = new Date()): RecordStats {
  // 新しい順にそろえる（保存順に依存しない）
  const sorted = [...records].sort((a, b) => b.date.localeCompare(a.date))

  const byLevel = new Map<number, LevelStats>()
  let wins = 0
  let losses = 0
  let resigns = 0
  let movesSum = 0
  const playedDays = new Set<string>()
  const todayKey = dayKey(now)
  let todayCount = 0

  for (const r of sorted) {
    if (r.result === 'win') wins++
    else if (r.result === 'loss') losses++
    else resigns++
    movesSum += r.moves

    let lv = byLevel.get(r.level)
    if (!lv) {
      lv = { level: r.level, total: 0, wins: 0, losses: 0, resigns: 0, winRate: null }
      byLevel.set(r.level, lv)
    }
    lv.total++
    if (r.result === 'win') lv.wins++
    else if (r.result === 'loss') lv.losses++
    else lv.resigns++

    const d = new Date(r.date)
    if (!Number.isNaN(d.getTime())) {
      const key = dayKey(d)
      playedDays.add(key)
      if (key === todayKey) todayCount++
    }
  }
  for (const lv of byLevel.values()) {
    lv.winRate = lv.total > 0 ? lv.wins / lv.total : null
  }

  let winStreak = 0
  for (const r of sorted) {
    if (r.result !== 'win') break
    winStreak++
  }

  // 連続対局日数: 今日打っていなければ昨日から数える（今日まだでも連続は途切れていない）
  let streakDays = 0
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (!playedDays.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1)
  while (playedDays.has(dayKey(cursor))) {
    streakDays++
    cursor.setDate(cursor.getDate() - 1)
  }

  const total = sorted.length
  return {
    total,
    wins,
    losses,
    resigns,
    winRate: total > 0 ? wins / total : null,
    byLevel,
    recent: sorted.slice(0, 5).map((r) => r.result),
    winStreak,
    streakDays,
    todayCount,
    avgMoves: total > 0 ? movesSum / total : null,
  }
}
