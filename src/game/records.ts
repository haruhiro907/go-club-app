// 棋譜の保存と一覧（MVP P1、2026-12-25）。
// 終局・投了した対局を localStorage に保存し、ホームの「棋譜」から
// 一覧を見て振り返り画面で再生できるようにする。
// 保存は直近50件まで（古いものから消える）。

import type { Move } from './go'

export type RecordResult = 'win' | 'loss' | 'resign'

export interface GameRecord {
  id: string
  date: string // ISO文字列
  level: number // CPUの強さ（LEVELSのindex）
  result: RecordResult
  diff: number | null // 黒視点の目数差（投了時はnull）
  moves: number
  history: Move[]
  scoreHist: number[]
}

const RECORDS_KEY = 'go-club-records-v1'
export const MAX_RECORDS = 50

function isValidRecord(v: unknown): v is GameRecord {
  if (!v || typeof v !== 'object') return false
  const r = v as Partial<GameRecord>
  return (
    typeof r.id === 'string' &&
    typeof r.date === 'string' &&
    typeof r.level === 'number' &&
    (r.result === 'win' || r.result === 'loss' || r.result === 'resign') &&
    Array.isArray(r.history) &&
    r.history.length > 0 &&
    Array.isArray(r.scoreHist)
  )
}

export function loadRecords(): GameRecord[] {
  try {
    const raw = localStorage.getItem(RECORDS_KEY)
    if (!raw) return []
    const v = JSON.parse(raw) as unknown
    if (!Array.isArray(v)) return []
    return v.filter(isValidRecord).slice(0, MAX_RECORDS)
  } catch {
    return []
  }
}

function saveRecords(records: GameRecord[]): void {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records.slice(0, MAX_RECORDS)))
  } catch {
    /* 保存できなくても対局は続ける */
  }
}

/** 終局した対局を先頭に追加して保存する。手数が0の対局は保存しない。 */
export function addRecord(input: {
  level: number
  result: RecordResult
  diff: number | null
  history: Move[]
  scoreHist: number[]
}): GameRecord | null {
  if (!input.history.length) return null
  const record: GameRecord = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    date: new Date().toISOString(),
    level: input.level,
    result: input.result,
    diff: input.diff,
    moves: input.history.length,
    history: input.history,
    scoreHist: input.scoreHist,
  }
  saveRecords([record, ...loadRecords()])
  return record
}

export function deleteRecord(id: string): GameRecord[] {
  const next = loadRecords().filter((r) => r.id !== id)
  saveRecords(next)
  return next
}

/** 一覧表示用の結果ラベル（例: 黒の3.5目勝ち / 白の2.0目勝ち / 投了） */
export function resultLabel(r: GameRecord): string {
  if (r.result === 'resign') return '投了'
  if (r.diff === null) return r.result === 'win' ? '黒の勝ち' : '白の勝ち'
  const abs = Math.abs(r.diff).toFixed(1)
  return r.diff >= 0 ? `黒の${abs}目勝ち` : `白の${abs}目勝ち`
}
