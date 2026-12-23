import { useState } from 'react'
import './App.css'

const LINES = [
  '部室へようこそ！一局どう？',
  '今日の詰碁、もう解いた？',
  '11路盤は卒業先だよ',
  '負けても大丈夫、振り返ろう',
]

export default function App() {
  const [line, setLine] = useState(0)
  const [toast, setToast] = useState('')

  const show = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(''), 1600)
  }

  return (
    <div className="phone">
      <div className="bg" />
      <div className="shade" />
      <header className="topbar">
        <div className="rankbadge">
          <b>5級</b>
          <small>段級</small>
        </div>
        <div className="coinbar">● 1,250</div>
        <div className="clubname">
          囲碁部<small>GO CLUB</small>
        </div>
      </header>

      <div className="bubble">{LINES[line]}</div>
      <img
        className="char"
        src="/character.jpg"
        alt="キャラクター"
        onClick={() => setLine((line + 1) % LINES.length)}
      />

      <div className="side left">
        <button className="icon" onClick={() => show('本日の詰碁：1問解けるよ')}>詰碁</button>
        <button className="icon" onClick={() => show('記録：対局履歴')}>記録</button>
      </div>
      <div className="side right">
        <button className="icon" onClick={() => show('衣装：あと1局で解放')}>衣装</button>
        <button className="icon" onClick={() => show('設定')}>設定</button>
      </div>

      <div className="unlock">
        <b>あと1局</b>で新しい表情が解放
        <div className="bar"><i /></div>
      </div>

      <button className="play" onClick={() => show('モード選択へ（次に作る）')}>
        対局する
        <small>9路盤・約5分</small>
      </button>

      <nav className="tabs">
        <button className="tab on"><span>⌂</span>ホーム</button>
        <button className="tab" onClick={() => show('キャラ一覧へ')}><span>✿</span>キャラ</button>
        <button className="tab" onClick={() => show('記録へ')}><span>☰</span>記録</button>
        <button className="tab" onClick={() => show('設定へ')}><span>⚙</span>設定</button>
      </nav>

      {toast && <div className="toast show">{toast}</div>}
    </div>
  )
}
