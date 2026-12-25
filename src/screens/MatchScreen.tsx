import Board, { type CandidateMark } from '../components/Board'
import type { BoardState, Point } from '../game/go'
import type { KataGoStatus } from '../game/katago'
import type { Highlight } from '../game/commentary'
import type { StoneSkin } from '../game/unlocks'

export default function MatchScreen({
  levelName, thinking, say, board, lastMove, candidates, ownership,
  liveOwnership, highlights, onTap, captures, evaluating, kataStatus,
  onThink, onLook, confirm, setConfirm, onPass, onResign, canUndo, onUndo, skin,
}: {
  levelName: string
  thinking: boolean
  say: string
  board: BoardState
  lastMove: Point | null
  candidates: CandidateMark[]
  ownership: Float32Array | null
  liveOwnership: Float32Array | null
  highlights: Highlight[] | null
  onTap: (x: number, y: number) => void
  captures: { 1: number; 2: number }
  evaluating: boolean
  kataStatus: KataGoStatus
  onThink: () => void
  onLook: () => void
  confirm: 'pass' | 'resign' | null
  setConfirm: (confirm: 'pass' | 'resign' | null) => void
  onPass: () => void
  onResign: () => void
  canUndo: boolean
  onUndo: () => void
  skin: StoneSkin
}) {
  return (
    <div className="match-screen">
  <div className="match-screen">
    <div className="cpucard">
      <div className="info">
        <b>CPU</b> <span className="cpu-level">{levelName}</span>
        <div className="turn-info">
          {thinking ? (
            <span className="thinking">思考中<span className="dots"><i>.</i><i>.</i><i>.</i></span></span>
          ) : 'あなたの番'}
        </div>
      </div>
      <div className="say">{say}</div>
      <div className="facewrap"><img src="/character.jpg" alt="" /></div>
    </div>
    <div className="boardwrap">
      <Board board={board} lastMove={lastMove} candidates={candidates}
        ownership={ownership} atariOwnership={liveOwnership}
        showAtari showDead={!!ownership} highlights={highlights} onTap={onTap} skin={skin} />
    </div>
    <div className="score">
      ● 黒の取石 {captures[1]}　・　○ 白の取石 {captures[2]}
      {ownership && <span>　！取られそう　◎取れる　✕死に石</span>}
    </div>
    {(evaluating || kataStatus === 'loading' || kataStatus === 'error') && (
      <div className="kata-status">
        {evaluating ? '評価中…' : kataStatus === 'loading' ? '読み込み中…' : '簡易評価で対局中'}
      </div>
    )}
    <div className="assistbtns">
      <button className="think" onClick={onThink} disabled={evaluating}>✦ 候補手</button>
      <button className="look" onClick={onLook} disabled={evaluating}>▦ 形勢</button>
    </div>
    {confirm && (
      <div className="confirm-overlay" onClick={() => setConfirm(null)}>
        <div className="confirm-box" onClick={(e) => e.stopPropagation()}>
          <p>{confirm === 'pass' ? '本当にパスしますか？' : '本当に投了しますか？'}</p>
          <div className="confirm-btns">
            <button className="confirm-yes" onClick={() => {
              const a = confirm
              setConfirm(null)
              if (a === 'pass') onPass()
              else onResign()
            }}>はい</button>
            <button className="confirm-no" onClick={() => setConfirm(null)}>やめる</button>
          </div>
        </div>
      </div>
    )}
    <div className="smallbtns">
      <button onClick={onUndo} disabled={!canUndo} aria-label="1手戻る" title="1手戻る"><span>↩</span>1手戻る</button>
      <button onClick={() => !thinking && setConfirm('pass')} aria-label="パス" title="パス"><span>⤼</span>パス</button>
      <button onClick={() => setConfirm('resign')} aria-label="投了" title="投了"><span>⚑</span>投了</button>
    </div>
  </div>
    </div>
  )
}
