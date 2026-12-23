# KataGo ブラウザ実行 実証メモ

実施：2026-12-23

## 選んだ方法

**ONNX Runtime Web + b10c128 ONNXモデル（FP16、5.78MB）**

- モデル：Hugging Face `dlwj/gobanlens-v3` の `katago_b10c128_fp16.onnx`
  - https://huggingface.co/dlwj/gobanlens-v3
  - 公式ネット `kata1-b10c128-s1141046784-d204142634` の変換で、ネイティブKataGoとの一致検証済みと明記
  - SHA-256 `c543b8fd…c82c5` を実ファイルで確認
- 理由：入力契約（22空間プレーン＋19グローバル、fillRowV7）と出力（policy / value / score / ownership）が公開されていて、自前でエンコーダを書ける。web-katrain方式（TensorFlow.js＋.binパース＋MCTS）は高機能だが移植範囲が大きい。核の検証にはONNX方式が最短
- ライセンス：上流の重みはKataGo Neural Network License（著作権表示保持で商用可）。ONNX Runtime WebはMIT

## 実証の内容

- `src/game/katago.ts`：fillRowV7準拠の入力エンコーダ＋ONNX推論（WebGPU優先、WASMフォールバック）
  - 簡略化：シチョウプレーン（14–17）は0埋め、陣地プレーン（18/19）は簡易計算
- `src/experiment/KataGoExperiment.tsx`：`?katago=1` で開く実証ページ（既存5画面とは分離）
  - モデルはリポジトリに入れず、Hugging Faceから直接読み込む（`?model=` で差し替え可）

## 結果（この開発環境のヘッドレスChromiumで測定）

9路盤サンプル局面（8手進行、黒番）：
- 黒の勝率 46.3%、目数差 -0.3目、候補手 E6（62.4%）/ G4（23.2%）/ G6（7.1%）… 妥当な出力
- 初回ロード：約3.8〜4.2秒（モデル5.78MB＋ランタイム初期化、ローカル配信時）
- 1局面の評価：WASMで約100ms（2回目以降）。WebGPUはヘッドレスのソフトウェア実装のため約2.6秒と遅く、実GPUでの再測定が必要

注意：この環境のブラウザからはHugging Faceへの直接fetchがプロキシで失敗したため、測定時はモデルをローカル配信した。実機・本番配信での確認は未実施。

## 課題・次の一手

- ONNX Runtime WebのWASMファイルが大きい（約29MB、gzip約7MB）。初回ロード対策（遅延読み込み、キャッシュ、WebGPU専用ビルドの検討）が必要
- 候補手は「1回の推論のpolicy」のみ。探索（MCTS）を足すと強くなるが、まずはpolicy＋勝率＋目数差でアシスト表示（候補手・形勢）に使える
- シチョウプレーンと陣地プレーンの正確化、ownershipの陣地表示への接続
- 実機（スマホ）での速度・発熱・iOS Safari（WebGPUはiOS 26以降、それ以前はWASM）の確認
- 対局画面の「考える」「盤面を見る」をKataGo評価に差し替えるのが次の統合ステップ
