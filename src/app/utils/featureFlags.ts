// 機能フラグ。専用のフィーチャーフラグ基盤が無いため、サーバー環境変数(ENV方式)で
// 挙動を切り替える。クライアントコンポーネントでは NEXT_PUBLIC_* を使わず、
// サーバーコンポーネントから props 経由で渡す方針（appIcon.ts の isDevEnv と同じ流儀）。

// 「最初の記録を作成する」CTA（施策0-6 止血）の表示可否。
// 既定は有効。緊急停止・段階公開したい場合のみ FIRST_RECORD_CTA_ENABLED=false を設定する。
export function isFirstRecordCtaEnabled(): boolean {
  return process.env.FIRST_RECORD_CTA_ENABLED !== "false";
}

// ホーム上部の「記録中のイベント」カードの表示可否。大会やPTCGLの合間に、既にある記録へ
// 2戦目・3戦目を足すまでの手数を1タップに縮める。
// 既定は有効。緊急停止・段階公開したい場合のみ RECORDING_NOW_ENABLED=false を設定する。
export function isRecordingNowEnabled(): boolean {
  return process.env.RECORDING_NOW_ENABLED !== "false";
}

// ホーム上部の「おかえりカード」（施策D-4 ウィンバック）の表示可否。直前の4週すべてで
// 対戦していない人がホームを開いたときに、記録を再開する入口を1つ置く(D4_WINBACK_PLAN.md §3)。
// 既定は有効。緊急停止・判定後に外す場合のみ WINBACK_CARD_ENABLED=false を設定する。
export function isWinbackCardEnabled(): boolean {
  return process.env.WINBACK_CARD_ENABLED !== "false";
}

// 「環境の窓」カード（施策E-2）の表示可否。記録0件ユーザーの空状態で、自分の登録デッキが
// 環境ランキングで何位かを先出しし、価値を前倒しする。
// 既定は有効。緊急停止・段階公開したい場合のみ ENV_WINDOW_ENABLED=false を設定する。
export function isEnvWindowEnabled(): boolean {
  return process.env.ENV_WINDOW_ENABLED !== "false";
}

// 「クイックスタート」モーダルの表示可否。記録0件のユーザーがホーム（ダッシュボード）を
// 開いたときに、最初の1件へ進む導線を自動で前に出す。
// 既定は有効。緊急停止・段階公開したい場合のみ QUICK_START_MODAL_ENABLED=false を設定する。
export function isQuickStartModalEnabled(): boolean {
  return process.env.QUICK_START_MODAL_ENABLED !== "false";
}

// 「環境ベンチマーク・リターン」（施策E-1）の表示可否。記録直後に、相手のデッキの環境順位・
// 全体勝率と勝敗の意味づけを返し、労力の直後に報酬を置く。
// 既定は有効。緊急停止したい場合のみ ENV_RETURN_ENABLED=false を設定する。
export function isEnvReturnEnabled(): boolean {
  return process.env.ENV_RETURN_ENABLED !== "false";
}

// 「価値メーター＋暫定値の環境補完」（施策E-3）の表示可否。デッキ詳細の勝率パネル付近に、
// 「あと◯件で勝率が"参考になる"精度に解錠」というメーターと、件数が少ないうちは
// 個人勝率に環境平均を併記する「借りて→返す」演出を置き、後払いの報酬を"見える距離"にする。
// 既定は有効。緊急停止したい場合のみ VALUE_METER_ENABLED=false を設定する。
export function isValueMeterEnabled(): boolean {
  return process.env.VALUE_METER_ENABLED !== "false";
}

// 「始めた人の2週目」の案(SECOND_WEEK_PLAN.md)の表示可否。記録の詳細画面の
// 「次はどこで対戦する？」と、ホーム上部の「次はどこで対戦する？」「次の対戦」をまとめて切り替える。
// 既定は有効。緊急停止・判定後に外す場合のみ NEXT_GYM_ENABLED=false を設定する。
export function isNextGymEnabled(): boolean {
  return process.env.NEXT_GYM_ENABLED !== "false";
}

// 勝ち越せなかった記録の詳細画面に出す「次に向けて」のカード(SECOND_WEEK_PLAN.md §6.5 案8)の
// 表示可否。既定は有効。緊急停止・判定後に外す場合のみ NEXT_STEP_ENABLED=false を設定する。
export function isNextStepEnabled(): boolean {
  return process.env.NEXT_STEP_ENABLED !== "false";
}
