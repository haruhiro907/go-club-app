// ストーリーモード（チュートリアル）の章データと進捗保存（2026-12-25）。
// 明るい昼の囲碁部の部室で、キャラと一緒に囲碁の基本を物語形式で学ぶ。
// 各章は「セリフ＋実際に盤面で手を打つ体験」で進む。読むだけにしない。

import type { Color, Point } from './go'

export type StoneSpec = [x: number, y: number, color: Color]

export type StoryGoal =
  | { kind: 'points'; points: Point[] } // 指定の交点に打てたら成功
  | { kind: 'capture'; min: number } // 相手の石を min 個以上取れたら成功
  | { kind: 'any' } // どこでも打てたら成功
  | { kind: 'illegal'; points: Point[] } // 打てない場所をタップしたら成功（自殺手の体験）

export interface StoryStep {
  kind: 'say' | 'task' | 'pass' | 'choice'
  text: string
  stones?: StoneSpec[]
  goal?: StoryGoal
  success?: string // task / pass / choice 成功時のセリフ
  hint?: string // 間違えたときのヒント
  showAtari?: boolean // ！・◎マークを表示する
  highlights?: { points: Point[]; tone: 'danger' | 'chance' | 'focus' }[]
  territoryAfter?: Point[] // 成功後に黒地として色付けする空点
  choices?: string[] // choice ステップの選択肢
  answer?: number // choice ステップの正解 index
}

export interface StoryChapter {
  id: string
  title: string
  subtitle: string
  steps: StoryStep[]
}

const B = (x: number, y: number): StoneSpec => [x, y, 1]
const W = (x: number, y: number): StoneSpec => [x, y, 2]
const P = (x: number, y: number): Point => ({ x, y })

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 'welcome',
    title: '部室へようこそ',
    subtitle: '囲碁ってどんなゲーム？',
    steps: [
      {
        kind: 'say',
        text: '囲碁部へようこそ！今日から一緒に、少しずつ囲碁を覚えていこうね。まずは盤を見てみよう。線と線が交わるところに石を置くんだよ。',
      },
      {
        kind: 'task',
        text: '試しに、盤の真ん中に黒石を置いてみて。真ん中の点は「天元（てんげん）」って言うんだ。',
        goal: { kind: 'points', points: [P(4, 4)] },
        success: '置けたね！石は交点に置く。これが囲碁の第一歩だよ。',
        hint: '盤のちょうど真ん中、点が少し大きいところだよ。',
      },
      {
        kind: 'say',
        text: '囲碁は黒と白が交互に1手ずつ打つゲーム。先に打つのは黒だよ。だから、あなたは黒、私は白の役ね。',
        stones: [B(4, 4), W(4, 2)],
      },
      {
        kind: 'task',
        text: '次は、星みたいな点（星の位置）のどれかに打ってみよう。隅に近い星は、最初の手でよく使われる場所だよ。',
        stones: [B(4, 4), W(4, 2)],
        goal: { kind: 'points', points: [P(2, 2), P(6, 2), P(2, 6), P(6, 6)] },
        success: 'いいね！隅や辺は地を作りやすいから、序盤はそこから打つことが多いんだ。',
        hint: '盤に4つある、少し大きな点のどれかだよ。',
      },
      {
        kind: 'say',
        text: '目的はシンプル。相手より広い「地（じ）」を囲むこと。地の作り方はこのあとの話で一緒にやっていこうね！',
        stones: [B(4, 4), W(4, 2), B(2, 2)],
      },
    ],
  },
  {
    id: 'place',
    title: '石を置いてみよう',
    subtitle: '呼吸点と、つながる石',
    steps: [
      {
        kind: 'say',
        text: '石には「呼吸点（こきゅうてん）」があるよ。石の上下左右の空いている交点のこと。真ん中の黒石なら、呼吸点は4つあるね。',
        stones: [B(4, 4)],
        highlights: [{ points: [P(4, 4)], tone: 'focus' }],
      },
      {
        kind: 'task',
        text: '黒石の隣に、もう1つ黒石を置いてつなげてみよう。つながった石は仲間になって、一緒に呼吸するんだ。',
        stones: [B(4, 4)],
        goal: { kind: 'points', points: [P(3, 4), P(5, 4), P(4, 3), P(4, 5)] },
        success: 'つながったね！仲間が増えると呼吸点も増えて、取られにくくなるよ。',
        hint: '黒石の上下左右のどれかだよ。斜めはつながらないんだ。',
      },
      {
        kind: 'say',
        text: '盤の端や隅では、呼吸点が少なくなるよ。隅なら呼吸点は2つだけ。だから隅は囲みやすくて、地を作るのに向いているんだ。',
        stones: [B(0, 0), B(8, 0), B(0, 8), B(8, 8)],
      },
      {
        kind: 'task',
        text: '隅のどれかに黒石を置いてみよう。',
        goal: { kind: 'points', points: [P(0, 0), P(8, 0), P(0, 8), P(8, 8)] },
        success: 'そうそう。隅は少ない石で地を囲める、効率のいい場所だよ。',
        hint: '盤の四隅のどれかだよ。',
      },
      {
        kind: 'task',
        text: 'ちょっと意地悪な問題。白石に囲まれた真ん中に、黒石を置こうとしてみて。どうなるかな？',
        stones: [W(3, 4), W(5, 4), W(4, 3), W(4, 5)],
        goal: { kind: 'illegal', points: [P(4, 4)] },
        success: '置けなかったね。呼吸点が0になる手は「自殺手」で禁止なんだ。ただし、相手の石を取れる場合は置けるよ。それが次の話！',
        hint: '白石4つに囲まれた、真ん中の交点をタップしてみて。',
      },
    ],
  },
  {
    id: 'capture',
    title: '石を取る',
    subtitle: 'アタリと石取り',
    steps: [
      {
        kind: 'say',
        text: '白石を見て。黒石に3方向を囲まれて、呼吸点があと1つしかないね。この状態を「アタリ」って言うんだ。アプリでは◎マークが付くよ。',
        stones: [W(4, 4), B(3, 4), B(5, 4), B(4, 3)],
        showAtari: true,
      },
      {
        kind: 'task',
        text: '最後の呼吸点を埋めて、白石を取ってみよう！',
        stones: [W(4, 4), B(3, 4), B(5, 4), B(4, 3)],
        showAtari: true,
        goal: { kind: 'capture', min: 1 },
        success: '取れたね！呼吸点が0になった石は盤から取り除かれる。これが石取りだよ。',
        hint: '白石のすぐ下、空いている最後の呼吸点だよ。',
      },
      {
        kind: 'task',
        text: '今度は白石が2つつながっているよ。まとめて取れるかな？',
        stones: [W(4, 4), W(5, 4), B(3, 4), B(6, 4), B(4, 3), B(5, 3), B(4, 5)],
        showAtari: true,
        goal: { kind: 'capture', min: 2 },
        success: '2つまとめて取れたね！つながった石は、呼吸点が0になると全部一緒に取られるんだ。',
        hint: '右の白石の下が、最後の呼吸点だよ。',
      },
      {
        kind: 'say',
        text: '石を取ると、その場所が自分の地になりやすいよ。でも、取り合いばかりが囲碁じゃない。次は地の囲み方を見ていこう。',
      },
    ],
  },
  {
    id: 'territory',
    title: '地を囲む',
    subtitle: '囲んだ空点が地になる',
    steps: [
      {
        kind: 'say',
        text: '黒石が輪っかを作っているね。でも、右側にすき間があるよ。このままだと中はまだ地じゃないんだ。',
        stones: [B(2, 2), B(3, 2), B(4, 2), B(2, 3), B(2, 4), B(3, 4), B(4, 4)],
      },
      {
        kind: 'task',
        text: 'すき間をふさいで、真ん中を囲んでみよう。',
        stones: [B(2, 2), B(3, 2), B(4, 2), B(2, 3), B(2, 4), B(3, 4), B(4, 4)],
        goal: { kind: 'points', points: [P(4, 3)] },
        territoryAfter: [P(3, 3)],
        success: '囲めたね！色が付いた真ん中が黒の「地」だよ。囲んだ空点の数が、そのまま点数になるんだ。',
        hint: '輪っかの右側、開いているところだよ。',
      },
      {
        kind: 'task',
        text: '隅だと、もっと少ない石で広い地が作れるよ。左上の隅を囲んでみよう。',
        stones: [B(0, 2), B(1, 2), B(2, 0), B(2, 1)],
        goal: { kind: 'points', points: [P(2, 2)] },
        territoryAfter: [P(0, 0), P(1, 0), P(0, 1), P(1, 1)],
        success: '石5つで4目（もく）の地ができたね。盤の端が壁の役目をしてくれるから、隅は効率がいいんだ。',
        hint: '黒石の並びの、角になるところだよ。',
      },
      {
        kind: 'say',
        text: '地は「目（もく）」で数えるよ。空点1つが1目。石を置いた場所も自分のものとして数えるから、最後は盤全体の取り合いになるんだ。',
      },
    ],
  },
  {
    id: 'save',
    title: 'アタリと助ける',
    subtitle: '危ない石の守り方',
    steps: [
      {
        kind: 'say',
        text: '今度は黒石がアタリだね。アプリでは赤い！マークで知らせてくれるよ。放っておくと次の手で取られちゃう。',
        stones: [B(4, 4), W(3, 4), W(5, 4), W(4, 3)],
        showAtari: true,
      },
      {
        kind: 'task',
        text: '黒石を助けてみよう。呼吸点を増やす方向に伸びるんだ。',
        stones: [B(4, 4), W(3, 4), W(5, 4), W(4, 3)],
        showAtari: true,
        goal: { kind: 'points', points: [P(4, 5)] },
        success: '助かったね！アタリの石は、空いている方向に伸びると呼吸点が増えるよ。',
        hint: '黒石の下、空いている呼吸点に打ってみよう。',
      },
      {
        kind: 'task',
        text: '盤のあちこちで事件が起きてるね。危ない黒石を助けるか、取れる白石を取るか、どちらかやってみよう。',
        stones: [
          B(2, 2), W(1, 2), W(3, 2), W(2, 1),
          W(6, 6), B(5, 6), B(7, 6), B(6, 5),
        ],
        showAtari: true,
        goal: { kind: 'points', points: [P(2, 3), P(6, 7)] },
        success: 'どちらも正解！実戦では「どちらが大きいか」を考えるのが囲碁の面白いところだよ。',
        hint: '左上の黒石の下か、右下の白石の下だよ。',
      },
      {
        kind: 'say',
        text: '呼吸点が2つの石も、実は危ないことが多いよ。アプリの実況で「弱い石」って言われたら、守るか逃げるか考えてみてね。',
        stones: [B(4, 4), B(4, 5), W(3, 4), W(5, 4), W(4, 3), W(3, 5), W(5, 5)],
        showAtari: true,
      },
    ],
  },
  {
    id: 'finish',
    title: '終局と勝敗',
    subtitle: 'パスとコミと数え方',
    steps: [
      {
        kind: 'say',
        text: '対局の終わり方の話をしよう。打つ場所がなくなってきたら「パス」ができるよ。黒と白、両方がパスしたら終局だよ。',
      },
      {
        kind: 'pass',
        text: '試しにパスしてみよう。下のボタンを押してみて。',
        stones: [B(2, 2), B(6, 6), W(6, 2), W(2, 6)],
        success: 'パスできたね。相手もパスしたら、そこで対局は終わり。地を数えて勝敗を決めるよ。',
      },
      {
        kind: 'say',
        text: '数え方は、自分の石と囲んだ地を合わせた広さ。広いほうが勝ちだよ。ただし黒が先に打つ分、有利になっちゃう。そこで白には最初から点数が足されるんだ。',
      },
      {
        kind: 'choice',
        text: 'クイズ！白に足される点数「コミ」は何目でしょう？',
        choices: ['6.5目', '10目', '1目'],
        answer: 0,
        success: '正解！コミは6.5目。0.5が付いているから、引き分けにはならないんだ。形勢表示にも「＋コミ6.5目」って書いてあるよ。',
        hint: '形勢ボタンを押したときの表示を思い出してみて。',
      },
      {
        kind: 'say',
        text: 'もう勝てないと思ったら「投了（とうりょう）」もできるよ。負けを認めるのも立派な判断。振り返りで良かった手を見つけて、次に活かそうね。',
      },
    ],
  },
  {
    id: 'cpu',
    title: 'CPUと一局',
    subtitle: 'いよいよ実戦へ',
    steps: [
      {
        kind: 'say',
        text: 'ここまでで基本はばっちり！対局中は私がそばで見てるから、危ない石には！、取れる石には◎マークが付くよ。',
      },
      {
        kind: 'say',
        text: '迷ったら「候補手」ボタンでおすすめの手、「形勢」ボタンで今どちらが有利かが見られるよ。間違えたら「1手戻る」もあるから安心してね。',
      },
      {
        kind: 'task',
        text: '最後の練習。好きなところに黒石を置いてみよう。どこでも大丈夫！',
        goal: { kind: 'any' },
        success: 'いい手だね！その調子。',
      },
      {
        kind: 'say',
        text: '準備完了！まずは入門レベルのCPUと一局してみよう。負けても大丈夫、振り返りで得した分かれ目を一緒に見つけようね。',
      },
    ],
  },
]

const STORY_KEY = 'go-club-story-v1'

export interface StoryProgress {
  chapter: number // 続きの章 index
  step: number // 続きのステップ index
  completed: number[] // クリア済みの章 index
  finished: boolean // 全話クリア
}

export function loadStoryProgress(): StoryProgress {
  const fallback: StoryProgress = { chapter: 0, step: 0, completed: [], finished: false }
  try {
    const raw = localStorage.getItem(STORY_KEY)
    if (!raw) return fallback
    const v = JSON.parse(raw) as Partial<StoryProgress>
    const chapter = Math.min(Math.max(0, v.chapter ?? 0), STORY_CHAPTERS.length - 1)
    const step = Math.min(
      Math.max(0, v.step ?? 0),
      STORY_CHAPTERS[chapter].steps.length - 1,
    )
    const completed = Array.isArray(v.completed)
      ? v.completed.filter((i) => Number.isInteger(i) && i >= 0 && i < STORY_CHAPTERS.length)
      : []
    return { chapter, step, completed, finished: !!v.finished }
  } catch {
    return fallback
  }
}

export function saveStoryProgress(progress: StoryProgress): void {
  try {
    localStorage.setItem(STORY_KEY, JSON.stringify(progress))
  } catch {
    // 保存できなくても物語は続ける
  }
}

/** ホームの入口に表示する進捗テキスト */
export function storyHomeText(progress: StoryProgress): string {
  if (progress.finished) return '全7話クリア！もう一度読めるよ'
  if (progress.completed.length > 0 || progress.step > 0) {
    return `第${progress.chapter + 1}話から続き・${progress.completed.length} / ${STORY_CHAPTERS.length}話クリア`
  }
  return 'キャラと一緒に囲碁の基本を学ぼう'
}
