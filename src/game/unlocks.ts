// 解放要素（MVP P1、2026-12-25）。
// 軽い解放として石スキン2種。条件は既存の記録（棋譜）から判定し、
// 一度解放したら棋譜を消しても解放のまま。選択も localStorage に保持する。

import type { GameRecord } from './records'

export type StoneSkin = 'classic' | 'mint' | 'gold'

export interface UnlockItem {
  id: StoneSkin
  name: string
  note: string
  /** 解放条件の説明（未解放時に表示） */
  condition: string
  /** 現在の進捗と目標（classic は null） */
  progress: (records: GameRecord[]) => { current: number; target: number } | null
}

export const STONE_SKINS: UnlockItem[] = [
  {
    id: 'classic',
    name: 'いつもの石',
    note: '黒と白の定番',
    condition: '最初から使えるよ',
    progress: () => null,
  },
  {
    id: 'mint',
    name: 'ミントの石',
    note: '部員の髪色みたいな爽やかカラー',
    condition: '通算3局打つと解放',
    progress: (records) => ({ current: records.length, target: 3 }),
  },
  {
    id: 'gold',
    name: '金の石',
    note: '勝ちを重ねた証のきらめき',
    condition: '通算3勝すると解放',
    progress: (records) => ({
      current: records.filter((r) => r.result === 'win').length,
      target: 3,
    }),
  },
]

const UNLOCKS_KEY = 'go-club-unlocks-v1'

interface UnlockState {
  unlocked: StoneSkin[]
  selected: StoneSkin
}

function loadState(): UnlockState {
  try {
    const raw = localStorage.getItem(UNLOCKS_KEY)
    if (raw) {
      const v = JSON.parse(raw) as Partial<UnlockState>
      const valid = (s: unknown): s is StoneSkin =>
        s === 'classic' || s === 'mint' || s === 'gold'
      return {
        unlocked: Array.isArray(v.unlocked) ? v.unlocked.filter(valid) : [],
        selected: valid(v.selected) ? v.selected : 'classic',
      }
    }
  } catch { /* 無視 */ }
  return { unlocked: [], selected: 'classic' }
}

function saveState(state: UnlockState): void {
  try {
    localStorage.setItem(UNLOCKS_KEY, JSON.stringify(state))
  } catch { /* 保存できなくても対局は続ける */ }
}

export interface UnlockStatus {
  item: UnlockItem
  unlocked: boolean
  current: number
  target: number
}

/**
 * 解放状態を返す。条件を満たしたものは解放済みとして記録し、
 * 新しく解放されたものを newlyUnlocked で返す（お祝い表示用）。
 * 初回呼び出しで既に条件を満たしている分も newlyUnlocked に入るため、
 * 起動直後のお祝いを避けたい場合は呼び出し側で初回を捨てる。
 */
export function computeUnlocks(records: GameRecord[]): {
  statuses: UnlockStatus[]
  newlyUnlocked: UnlockItem[]
  selected: StoneSkin
} {
  const state = loadState()
  const newlyUnlocked: UnlockItem[] = []
  let changed = false
  const statuses = STONE_SKINS.map((item) => {
    const p = item.progress(records)
    const met = p === null || p.current >= p.target
    const was = item.id === 'classic' || state.unlocked.includes(item.id)
    const unlocked = was || met
    if (unlocked && !was) {
      state.unlocked.push(item.id)
      newlyUnlocked.push(item)
      changed = true
    }
    return {
      item,
      unlocked,
      current: p ? Math.min(p.current, p.target) : 0,
      target: p?.target ?? 0,
    }
  })
  // 選択中のスキンが未解放（記録の不整合）なら定番に戻す
  if (!statuses.find((s) => s.item.id === state.selected)?.unlocked) {
    state.selected = 'classic'
    changed = true
  }
  if (changed) saveState(state)
  return { statuses, newlyUnlocked, selected: state.selected }
}

export function selectStoneSkin(skin: StoneSkin): void {
  const state = loadState()
  if (skin !== 'classic' && !state.unlocked.includes(skin)) return
  state.selected = skin
  saveState(state)
}

/** ホームのミッション報酬表示用: 次の解放までの案内文 */
export function nextUnlockText(statuses: UnlockStatus[]): string {
  const next = statuses.find((s) => !s.unlocked)
  if (!next) return '石スキンは全部解放済み！設定で着せ替えできるよ'
  return `報酬：${next.item.name}（${next.item.condition.replace('と解放', '')}・あと${next.target - next.current}）`
}
