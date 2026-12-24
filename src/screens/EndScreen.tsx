export default function EndScreen({ result, onReview, onRematch, onFeedback, onHome }: {
  result: { title: string; text: string }
  onReview: () => void
  onRematch: () => void
  onFeedback: () => void
  onHome: () => void
}) {
  return (
    <div className="panel end-panel">
  <div className="panel end-panel">
    <img className="endchar" src="/character.jpg" alt="" />
    <h1>{result.title}</h1>
    <p className="end-text">{result.text}</p>
    <div className="unlock static">
      <b>新しい表情が解放された！</b>
      <div className="bar"><i className="full" /></div>
    </div>
    <button className="bigbtn" onClick={onReview}>振り返る</button>
    <button className="subbtn" onClick={onRematch}>もう一局</button>
    <button className="subbtn" onClick={onFeedback}>✎ 改善ボックスに意見を送る</button>
    <button className="subbtn" onClick={onHome}>ホームへ</button>
  </div>
    </div>
  )
}
