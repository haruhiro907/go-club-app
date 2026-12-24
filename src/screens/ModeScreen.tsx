export const LEVELS = ['入門', '初級', '中級', '上級']

export default function ModeScreen({ level, onLevel, onStart, onHome }: {
  level: number
  onLevel: (level: number) => void
  onStart: () => void
  onHome: () => void
}) {
  return (
    <div className="panel">
  <div className="panel">
    <button className="back" onClick={onHome}>← ホーム</button>
    <h1>対局モード</h1>
    <div className="card recommended" onClick={onStart}>
      <b>CPU戦 ・ 9路盤</b>
      <p>約5分。アシスト付きで打てるよ。</p>
    </div>
    <div className="card locked">
      <b>🔒 CPU戦 ・ 11路盤</b>
      <p>卒業先。9路に慣れたら解放されるよ。</p>
    </div>
    <div className="card locked">
      <b>オンライン対局</b>
      <p>近日公開</p>
    </div>
    <h1 className="subhead">CPUの強さ</h1>
    <div className="strength">
      {LEVELS.map((name, i) => (
        <button key={name} className={level === i ? 'on' : ''} onClick={() => onLevel(i)}>
          {name}
        </button>
      ))}
    </div>
  </div>
    </div>
  )
}
