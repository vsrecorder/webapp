/*
 * 未ログインの人に出す新規登録のモーダルを、ページの中のどこからでも開くための置き場。
 *
 * モーダルの実体はヘッダーの新規登録ボタンの隣に 1 つだけ置く(SignUpPromptHost)。アイコンの URL や
 * 環境の色はサーバからヘッダーに渡っているので、開く側(大会結果の案内カードや入賞デッキのモーダル)は
 * それを知らなくてよく、入賞カードの枚数ぶんモーダルを抱えることもない。
 *
 * イベントではなく状態で持つのは、開く側のほうが先に動けるようになる場合があるため
 * (ヘッダーのボタン群は動的 import で、読み終わる前に案内のボタンが押されうる)。
 * 状態なら、あとから読み終わったモーダルが「開いている」を読んで開く。
 */

// どこから開いたか。計測(GA)の placement と、モーダルに添える説明の出し分けに使う
export type SignUpPromptSource =
  | "cityleague_result_banner"
  | "cityleague_deck_modal"
  // 使い方のページ(/guide)の登録の案内
  | "guide_page"
  // 結果がまだ載っていない大会のページの「この大会の対戦を記録する」
  | "cityleague_upcoming";

export type SignUpPromptState = {
  isOpen: boolean;
  // 閉じたあとも残す(閉じるアニメーションの間に説明が消えて高さが変わらないように)
  source: SignUpPromptSource | null;
};

const CLOSED: SignUpPromptState = { isOpen: false, source: null };

let state: SignUpPromptState = CLOSED;
const listeners = new Set<() => void>();

function setState(next: SignUpPromptState) {
  state = next;
  for (const listener of listeners) listener();
}

export function openSignUpPrompt(source: SignUpPromptSource): void {
  setState({ isOpen: true, source });
}

export function closeSignUpPrompt(): void {
  if (!state.isOpen) return;

  setState({ isOpen: false, source: state.source });
}

export function subscribeSignUpPrompt(listener: () => void): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function getSignUpPromptState(): SignUpPromptState {
  return state;
}

// サーバ描画とハイドレーションでは必ず閉じている
export function getServerSignUpPromptState(): SignUpPromptState {
  return CLOSED;
}

// テスト用。モジュールの状態を初期値へ戻す
export function resetSignUpPromptForTest(): void {
  state = CLOSED;
  listeners.clear();
}
