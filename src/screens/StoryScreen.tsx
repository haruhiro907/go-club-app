import { useMemo, useState } from 'react'
import Board from '../components/Board'
import {
  emptyBoard,
  tryMove,
  type BoardState,
  type Point,
} from '../game/go'
import {
  STORY_CHAPTERS,
  saveStoryProgress,
  type StoryProgress,
  type StoryStep,
} from '../game/story'
import type { StoneSkin } from '../game/unlocks'

function boardFromStep(step: StoryStep): BoardState {
  const board = emptyBoard()
  for (const [x, y, color] of step.stones ?? []) board[y][x] = color
  return board
}

export default function StoryScreen({ progress, onProgress, onHome, onPlayCpu, skin }: {
  progress: StoryProgress
  onProgress: (progress: StoryProgress) => void
  onHome: () => void
  onPlayCpu: () => void
  skin: StoneSkin
}) {
  const [chapterIdx, setChapterIdx] = useState(progress.chapter)
  const [stepIdx, setStepIdx] = useState(progress.step)
  const [board, setBoard] = useState<BoardState>(() =>
    boardFromStep(STORY_CHAPTERS[progress.chapter].steps[progress.step]),
  )
  const [phase, setPhase] = useState<'play' | 'success' | 'cleared'>('play')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [wrongCount, setWrongCount] = useState(0)
  const [lastMove, setLastMove] = useState<Point | null>(null)

  const chapter = STORY_CHAPTERS[chapterIdx]
  const step = chapter.steps[stepIdx]
  const isLastStep = stepIdx === chapter.steps.length - 1
  const isLastChapter = chapterIdx === STORY_CHAPTERS.length - 1
  // 解放済みの章: クリア済み＋その次の章まで
  const maxUnlocked = Math.min(
    STORY_CHAPTERS.length - 1,
    progress.completed.length
      ? Math.max(...progress.completed) + 1
      : 0,
  )

  const persist = (next: StoryProgress) => {
    saveStoryProgress(next)
    onProgress(next)
  }

  const goStep = (ch: number, st: number) => {
    setChapterIdx(ch)
    setStepIdx(st)
    setBoard(boardFromStep(STORY_CHAPTERS[ch].steps[st]))
    setPhase('play')
    setFeedback(null)
    setWrongCount(0)
    setLastMove(null)
    persist({ ...progress, chapter: ch, step: st })
  }

  const selectChapter = (ch: number) => {
    if (ch > maxUnlocked) return
    // 続きの章なら保存位置から、それ以外は最初から
    if (ch === progress.chapter && !progress.completed.includes(ch)) {
      goStep(ch, progress.step)
    } else {
      goStep(ch, 0)
    }
  }

  const succeed = (nextBoard?: BoardState) => {
    if (nextBoard) setBoard(nextBoard)
    setFeedback(null)
    setPhase('success')
  }

  const wrong = () => {
    setWrongCount((c) => c + 1)
    setFeedback(step.hint ?? '惜しい！もう一度考えてみよう。')
  }

  const tapBoard = (x: number, y: number) => {
    if (phase !== 'play' || step.kind !== 'task' || !step.goal) return
    const goal = step.goal
    if (goal.kind === 'illegal') {
      if (goal.points.some((p) => p.x === x && p.y === y)) {
        setLastMove(null)
        succeed()
      } else {
        wrong()
      }
      return
    }
    const r = tryMove(board, x, y, 1, null)
    if (!r) {
      setFeedback('そこには打てないよ。別の交点を選んでみよう。')
      return
    }
    const ok =
      goal.kind === 'any'
        ? true
        : goal.kind === 'capture'
          ? r.captured.length >= goal.min
          : goal.points.some((p) => p.x === x && p.y === y)
    if (!ok) {
      wrong()
      return
    }
    setLastMove({ x, y })
    succeed(r.board)
  }

  const choose = (i: number) => {
    if (phase !== 'play' || step.kind !== 'choice') return
    if (i === step.answer) succeed()
    else wrong()
  }

  const next = () => {
    if (!isLastStep) {
      goStep(chapterIdx, stepIdx + 1)
      return
    }
    // 章クリア
    const completed = Array.from(new Set([...progress.completed, chapterIdx])).sort()
    const finished = completed.length >= STORY_CHAPTERS.length
    const nextChapter = isLastChapter ? chapterIdx : chapterIdx + 1
    persist({
      chapter: nextChapter,
      step: 0,
      completed,
      finished,
    })
    setPhase('cleared')
  }

  const ownership = useMemo(() => {
    if (phase !== 'success' || !step.territoryAfter?.length) return null
    const arr = new Float32Array(81)
    for (const p of step.territoryAfter) arr[p.y * 9 + p.x] = 0.92
    return arr
  }, [phase, step])

  // 2回間違えたら、答えの場所にリングでヒントを出す
  const hintMarks = useMemo(() => {
    if (phase !== 'play' || wrongCount < 2 || step.kind !== 'task' || !step.goal) return []
    const goal = step.goal
    if (goal.kind === 'points' || goal.kind === 'illegal') {
      return goal.points.map((p) => ({ ...p, style: 'choice' as const }))
    }
    if (goal.kind === 'capture') {
      const pts: Point[] = []
      for (let y = 0; y < 9; y++) {
        for (let x = 0; x < 9; x++) {
          const r = tryMove(board, x, y, 1, null)
          if (r && r.captured.length >= goal.min) pts.push({ x, y })
        }
      }
      return pts.map((p) => ({ ...p, style: 'choice' as const }))
    }
    return []
  }, [phase, wrongCount, step, board])

  const sayText =
    phase === 'cleared'
      ? isLastChapter
        ? '全7話クリア！すごい、囲碁の基本はもう身についたね。これからは対局で一緒に強くなっていこう！'
        : `第${chapterIdx + 1}話「${chapter.title}」クリア！よく頑張ったね。`
      : phase === 'success'
        ? (step.success ?? 'やったね！')
        : (feedback ?? step.text)

  return (
    <div className="story-screen">
      <header className="story-head">
        <button className="back" onClick={onHome}>← ホーム</button>
        <div className="story-head-title">
          <b>ストーリー</b>
          <span>{progress.completed.length} / {STORY_CHAPTERS.length}話クリア</span>
        </div>
      </header>

      <nav className="story-chapters" aria-label="章を選ぶ">
        {STORY_CHAPTERS.map((c, i) => {
          const done = progress.completed.includes(i)
          const locked = i > maxUnlocked
          return (
            <button
              key={c.id}
              className={[
                'story-chip',
                i === chapterIdx ? 'is-current' : '',
                done ? 'is-done' : '',
                locked ? 'is-locked' : '',
              ].join(' ')}
              onClick={() => selectChapter(i)}
              disabled={locked}
              aria-current={i === chapterIdx ? 'true' : undefined}
            >
              <span>{locked ? '🔒' : done ? '✓' : i + 1}</span>
              {c.title}
            </button>
          )
        })}
      </nav>

      <section className="story-stage">
        <div className="story-room" aria-hidden="true">
          <img src="/clubroom-day.jpg" alt="" />
        </div>
        <div className="story-chapter-label">
          第{chapterIdx + 1}話「{chapter.title}」
          <span>{chapter.subtitle}</span>
        </div>
        <div className="story-progress" aria-hidden="true">
          {chapter.steps.map((_, i) => (
            <span key={i} className={i <= stepIdx || phase === 'cleared' ? 'on' : ''} />
          ))}
        </div>

        <div className="story-talk">
          <div className="facewrap">
            <img src="/character.png" alt="ミント色の髪の部員" />
          </div>
          <p className="say" aria-live="polite">{sayText}</p>
        </div>

        <div className="boardwrap story-board">
          <Board
            board={board}
            lastMove={lastMove}
            candidates={hintMarks}
            ownership={ownership}
            showAtari={!!step.showAtari && phase === 'play'}
            highlights={phase === 'play' ? step.highlights : null}
            onTap={step.kind === 'task' && phase === 'play' ? tapBoard : undefined}
            skin={skin}
          />
        </div>

        <div className="story-actions">
          {phase === 'cleared' ? (
            <>
              {!isLastChapter && (
                <button className="story-next" onClick={() => goStep(chapterIdx + 1, 0)}>
                  次の話へ →
                </button>
              )}
              {isLastChapter && (
                <button className="story-next" onClick={onPlayCpu}>
                  CPUと対局する →
                </button>
              )}
              <button className="story-sub" onClick={onHome}>ホームに戻る</button>
            </>
          ) : phase === 'success' ? (
            <button className="story-next" onClick={next}>
              {isLastStep ? '章をクリアする ✦' : '次へ →'}
            </button>
          ) : step.kind === 'say' ? (
            <button className="story-next" onClick={next}>
              {isLastStep ? '章をクリアする ✦' : '次へ →'}
            </button>
          ) : step.kind === 'pass' ? (
            <button className="story-next" onClick={() => succeed()}>
              パスする
            </button>
          ) : step.kind === 'choice' ? (
            <div className="story-choices">
              {step.choices?.map((label, i) => (
                <button key={label} className="story-choice" onClick={() => choose(i)}>
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <p className="story-task-note">盤面をタップして打ってみよう</p>
          )}
        </div>
      </section>
    </div>
  )
}
