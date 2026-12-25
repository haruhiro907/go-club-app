// 部活ミッション（MVP P1、2026-12-25）。
// 今日のミッション3件＋今週のミッション3件。軽いものだけにして、
// 戻ってくる理由と「できた」感を作るのが目的。
//
// 進捗の出どころ:
// - 対局数・勝利・打った日数 … 保存済み棋譜（records）から集計
// - 候補手/形勢の使用、振り返りの閲覧 … イベントを localStorage に数える
// 一度達成したミッションは、その期間中は達成のまま（棋譜を消しても戻らない）。

import type { GameRecord } from './records'

export type MissionEvent = 'assist' | 'review'

export interface Mission {
  id: string
  period: 'daily' | 'weekly'
  name: string
  progress: number
  target: number
  done: boolean
}

interface MissionState {
  /** 日替わりカウンタ（assist / review の使用回数） */
  dailyKey: string
  assist: number
  review: number
  /** 達成済み（期間キー付きID。例: daily:2026-12-25:play） */
  achieved: string[]
}

const MISSIONS_KEY = 'go-club-missions-v1'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** ローカル日付キー（YYYY-MM-DD） */
export function dayKeyOf(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 週キー（その週の月曜日の日付キー）。週は月曜始まり。 */
export function weekKeyOf(d: Date): string {
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dow = (monday.getDay() + 6) % 7 // 月曜=0
  monday.setDate(monday.getDate() - dow)
  return dayKeyOf(monday)
}

function emptyState(now: Date): MissionState {
  return { dailyKey: dayKeyOf(now), assist: 0, review: 0, achieved: [] }
}

function loadState(now: Date): MissionState {
  try {
    const raw = localStorage.getItem(MISSIONS_KEY)
    if (!raw) return emptyState(now)
    const v = JSON.parse(raw) as Partial<MissionState>
    const state: MissionState = {
      dailyKey: typeof v.dailyKey === 'string' ? v.dailyKey : dayKeyOf(now),
      assist: typeof v.assist === 'number' ? v.assist : 0,
      review: typeof v.review === 'number' ? v.review : 0,
      achieved: Array.isArray(v.achieved) ? v.achieved.filter((a) => typeof a === 'string') : [],
    }
    // 日が変わったら日替わりカウンタをリセット
    if (state.dailyKey !== dayKeyOf(now)) {
      state.dailyKey = dayKeyOf(now)
      state.assist = 0
      state.review = 0
    }
    // 古い期間の達成記録は捨てる（今日・今週の分だけ残す）
    const keepPrefixes = [`daily:${dayKeyOf(now)}:`, `weekly:${weekKeyOf(now)}:`]
    state.achieved = state.achieved.filter((a) => keepPrefixes.some((p) => a.startsWith(p)))
    return state
  } catch {
    return emptyState(now)
  }
}

function saveState(state: MissionState): void {
  try {
    localStorage.setItem(MISSIONS_KEY, JSON.stringify(state))
  } catch {
    /* 保存できなくても対局は続ける */
  }
}

/** 候補手/形勢の使用、振り返りの閲覧を数える。 */
export function recordMissionEvent(event: MissionEvent, now: Date = new Date()): void {
  const state = loadState(now)
  if (event === 'assist') state.assist += 1
  else state.review += 1
  saveState(state)
}

interface MissionDef {
  id: string
  period: 'daily' | 'weekly'
  name: string
  target: number
  progress: (ctx: {
    todayRecords: GameRecord[]
    weekRecords: GameRecord[]
    weekDays: number
    assist: number
    review: number
  }) => number
}

const DEFS: MissionDef[] = [
  {
    id: 'play-today',
    period: 'daily',
    name: '今日1局打つ',
    target: 1,
    progress: (c) => c.todayRecords.length,
  },
  {
    id: 'review-today',
    period: 'daily',
    name: '振り返りを見る',
    target: 1,
    progress: (c) => c.review,
  },
  {
    id: 'assist-today',
    period: 'daily',
    name: '候補手か形勢を使う',
    target: 1,
    progress: (c) => c.assist,
  },
  {
    id: 'play-week',
    period: 'weekly',
    name: '今週3局打つ',
    target: 3,
    progress: (c) => c.weekRecords.length,
  },
  {
    id: 'win-week',
    period: 'weekly',
    name: '今週1勝する',
    target: 1,
    progress: (c) => c.weekRecords.filter((r) => r.result === 'win').length,
  },
  {
    id: 'days-week',
    period: 'weekly',
    name: '今週3日打つ',
    target: 3,
    progress: (c) => c.weekDays,
  },
]

/**
 * 現在のミッション一覧を返す。
 * 新しく達成したものがあれば achieved に記録し、newlyDone で返す
 * （キャラの褒め演出用）。2回目以降の呼び出しでは newlyDone に入らない。
 */
export function computeMissions(
  records: GameRecord[],
  now: Date = new Date(),
): { missions: Mission[]; newlyDone: Mission[] } {
  const state = loadState(now)
  const todayKey = dayKeyOf(now)
  const weekKey = weekKeyOf(now)

  const todayRecords: GameRecord[] = []
  const weekRecords: GameRecord[] = []
  const weekDaySet = new Set<string>()
  for (const r of records) {
    const d = new Date(r.date)
    if (Number.isNaN(d.getTime())) continue
    if (dayKeyOf(d) === todayKey) todayRecords.push(r)
    if (weekKeyOf(d) === weekKey) {
      weekRecords.push(r)
      weekDaySet.add(dayKeyOf(d))
    }
  }

  const ctx = {
    todayRecords,
    weekRecords,
    weekDays: weekDaySet.size,
    assist: state.assist,
    review: state.review,
  }

  const missions: Mission[] = []
  const newlyDone: Mission[] = []
  let changed = false
  for (const def of DEFS) {
    const periodKey = def.period === 'daily' ? todayKey : weekKey
    const achievedId = `${def.period}:${periodKey}:${def.id}`
    const raw = def.progress(ctx)
    const progress = Math.min(raw, def.target)
    const wasDone = state.achieved.includes(achievedId)
    const done = wasDone || raw >= def.target
    const mission: Mission = {
      id: def.id,
      period: def.period,
      name: def.name,
      progress: done ? def.target : progress,
      target: def.target,
      done,
    }
    missions.push(mission)
    if (done && !wasDone) {
      state.achieved.push(achievedId)
      newlyDone.push(mission)
      changed = true
    }
  }
  if (changed) saveState(state)
  return { missions, newlyDone }
}
