/*
 * 失敗した応答(res.ok が false)から、トーストに出す1行を作る。
 *
 * これまでは各画面が `HTTP error: ${res.status} Message: ${(await res.json()).message}` と
 * 書いていた。message を持つのは core-apiserver が自分で返した失敗だけなので、それ以外は崩れていた。
 *
 *   BFF 自身の失敗(ログイン切れの 401、入力の不備の 400、アップデート中の 503 など)
 *     → 本文は { error: "..." }。message が無く「Message: undefined」と出ていた
 *   nginx が返す HTML(流量制限の 429、入れ替え中の 502/503/504)
 *     → res.json() が例外になり、「Unexpected token '<' ...」が出ていた
 *
 * ここでは message → error の順に探し、どちらも無ければ状態コードだけにする。
 * 利用者が自分で直せるもの(ログイン切れ・混雑・一時的な不通)は、何をすればよいかを先に添える。
 */

type ErrorBody = { message?: unknown; error?: unknown };

/** 本文から、サーバが添えた説明を取り出す。JSON でない・説明が無いなら null */
async function readDetail(res: Response): Promise<string | null> {
  let body: ErrorBody | null;
  try {
    body = (await res.json()) as ErrorBody | null;
  } catch {
    // HTML のエラーページや空の本文
    return null;
  }

  for (const value of [body?.message, body?.error]) {
    if (typeof value === "string" && value.trim() !== "") return value;
  }
  return null;
}

/** 状態コードから分かる、利用者にしてほしいこと。特に無ければ null */
function hintFor(status: number): string | null {
  if (status === 401) return "ログインし直してください";
  if (status === 429) return "アクセスが集中しています。少し待ってからもう一度お試しください";
  if (status === 502 || status === 503 || status === 504) {
    return "サーバーに繋がりませんでした。少し待ってからもう一度お試しください";
  }
  return null;
}

// 説明が日本語なら、それ自体が利用者向けの案内になっている(アップデート中の文言など)
function isJapanese(text: string): boolean {
  return /[ぁ-んァ-ヶ一-龠]/.test(text);
}

export async function httpErrorMessage(res: Response): Promise<string> {
  const detail = await readDetail(res);
  const technical =
    detail === null
      ? `HTTP error: ${res.status}`
      : `HTTP error: ${res.status} Message: ${detail}`;

  const hint = detail !== null && isJapanese(detail) ? null : hintFor(res.status);
  return hint === null ? technical : `${hint} (${technical})`;
}

/*
 * 例外から、トーストに出す1行を作る(catch の error を渡す)。
 *
 * 応答が返ってこなかった失敗は httpErrorMessage を通らず、ブラウザの英語の文言がそのまま
 * 出ていた(Chrome は "Failed to fetch"、Safari は "Load failed"、Firefox は "NetworkError when
 * attempting to fetch resource.")。利用者にしてほしいことを先に添え、元の文言は括弧に残す。
 *
 * fetch の通信の失敗は TypeError で届くが、プログラムの不具合(undefined の参照など)も
 * TypeError なので、文言で見分ける。待つ上限(AbortSignal.timeout)を超えた場合は TimeoutError。
 */
const NETWORK_FAILURE_PATTERN = /Failed to fetch|Load failed|NetworkError|network error|fetch failed/i;

export function errorMessageOf(error: unknown, fallback = "不明なエラーが発生しました"): string {
  if (error instanceof Error && error.name === "TimeoutError") {
    return `応答がありませんでした。少し待ってからもう一度お試しください (${error.message})`;
  }
  if (error instanceof TypeError && NETWORK_FAILURE_PATTERN.test(error.message)) {
    return `通信できませんでした。電波の良いところでもう一度お試しください (${error.message})`;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}
