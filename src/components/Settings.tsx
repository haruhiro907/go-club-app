import type { StoneSkin, UnlockStatus } from '../game/unlocks'

export type CpuSpeed = 'fast' | 'normal' | 'slow'

export const CPU_SPEEDS: { id: CpuSpeed; label: string; waitMs: number; note: string }[] = [
  { id: 'fast', label: 'はやい', waitMs: 450, note: 'テンポよく打てる' },
  { id: 'normal', label: 'ふつう', waitMs: 1100, note: '考えてる感がある' },
  { id: 'slow', label: 'ゆっくり', waitMs: 1800, note: 'じっくり盤面を見られる' },
]

const SPEED_KEY = 'go-club-cpu-speed-v1'

export function loadCpuSpeed(): CpuSpeed {
  try {
    const v = localStorage.getItem(SPEED_KEY)
    if (v === 'fast' || v === 'normal' || v === 'slow') return v
  } catch { /* 無視 */ }
  return 'normal'
}

export function saveCpuSpeed(speed: CpuSpeed) {
  try { localStorage.setItem(SPEED_KEY, speed) } catch { /* 無視 */ }
}

export function cpuWaitMs(speed: CpuSpeed): number {
  return CPU_SPEEDS.find((s) => s.id === speed)?.waitMs ?? 1100
}

interface Props {
  speed: CpuSpeed
  onChange: (speed: CpuSpeed) => void
  onClose: () => void
  skin: StoneSkin
  unlocks: UnlockStatus[]
  onSkinChange: (skin: StoneSkin) => void
}

/** 設定モーダル。CPUの速さと、解放要素の石スキン切り替え。 */
export default function Settings({ speed, onChange, onClose, skin, unlocks, onSkinChange }: Props) {
  return (
    <div className="feedback-overlay" role="dialog" aria-modal="true" aria-label="設定" onClick={onClose}>
      <div className="feedback-box" onClick={(e) => e.stopPropagation()}>
        <div className="feedback-head">
          <p className="feedback-title">設定</p>
          <button className="feedback-close" onClick={onClose} aria-label="閉じる">✕</button>
        </div>
        <p className="feedback-lead">CPUが打つまでの速さを選べるよ。</p>
        <p className="feedback-label">CPUの速さ</p>
        <div className="settings-speeds" role="radiogroup" aria-label="CPUの速さ">
          {CPU_SPEEDS.map((s) => (
            <button
              key={s.id}
              role="radio"
              aria-checked={speed === s.id}
              className={speed === s.id ? 'on' : ''}
              onClick={() => onChange(s.id)}
            >
              <strong>{s.label}</strong>
              <span>{s.note}</span>
            </button>
          ))}
        </div>
        <p className="feedback-note">選んだ速さは次回も保持されるよ</p>
        <p className="feedback-label">石スキン（解放要素）</p>
        <div className="settings-speeds" role="radiogroup" aria-label="石スキン">
          {unlocks.map(({ item, unlocked, current, target }) => (
            <button
              key={item.id}
              role="radio"
              aria-checked={skin === item.id}
              disabled={!unlocked}
              className={`${skin === item.id ? 'on' : ''}${unlocked ? '' : ' locked'}`}
              onClick={() => onSkinChange(item.id)}
            >
              <strong><span className={`skin-dot skin-dot--${item.id}`} aria-hidden="true" />{item.name}</strong>
              <span>{unlocked ? item.note : `🔒 ${item.condition}（${current}/${target}）`}</span>
            </button>
          ))}
        </div>
        <p className="feedback-note">対局と振り返りの石の見た目が変わるよ</p>
        <p className="feedback-note">
          開発の参考に、対局の開始・終了や振り返りの表示などを
          個人を特定しない形で数えています。
        </p>
      </div>
    </div>
  )
}
