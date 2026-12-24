import { ApiTokenType } from "@app/types/api_token";

/*
 * AI エージェント連携のアクセスキーの、画面側の決まりごと。
 *
 * 名前の長さ・選べる期限は core-apiserver の検証(validation/api_token.go、entity/api_token.go)と
 * 揃えてある。こちらだけ変えても上流が 400 で断るので、変えるときは両方を直す。
 */

// 対戦メモの案内(molecules/MatchMemoHint)が、キーの一覧を SWR に持つキー。
// 発行・無効化した側(organisms/User/ApiTokenCard)がこれを取り直す
export const API_TOKENS_SWR_KEY = "/api/api_tokens";

/**
 * 接続先(MCP エンドポイント)の URL をブラウザで開いた人を、core-apiserver がトレーナー情報のページへ
 * 送るときに付ける印(`/users?from=mcp`。core-apiserver の controller.mcpBrowserRedirectPath と揃える)。
 * 印があれば、AI エージェント連携の欄がその人に説明を出す(ApiTokenCard)。
 */
export const MCP_URL_OPENED_PARAM = "from";
export const MCP_URL_OPENED_VALUE = "mcp";

/** 名前の上限(文字数)。上流の entity.ApiTokenNameMaxLength */
export const API_TOKEN_NAME_MAX_LENGTH = 32;

/** 選べる有効期限。無期限は作らない(運営者の決定 2026-12-10) */
export const API_TOKEN_LIFETIMES = [
  { days: 30, label: "30日" },
  { days: 90, label: "90日" },
  { days: 365, label: "1年" },
] as const;

export type ApiTokenLifetimeDays = (typeof API_TOKEN_LIFETIMES)[number]["days"];

/** 既定の有効期限。上流の entity.ApiTokenDefaultLifetimeDays */
export const API_TOKEN_DEFAULT_LIFETIME_DAYS: ApiTokenLifetimeDays = 90;

export function isApiTokenLifetimeDays(value: unknown): value is ApiTokenLifetimeDays {
  return API_TOKEN_LIFETIMES.some((lifetime) => lifetime.days === value);
}

// 改行などの制御文字(一覧の表示を崩すので上流が断る)
const CONTROL_CHARACTER = /\p{Cc}/u;

/**
 * 名前として発行に進めるか。前後の空白は上流が除くので、除いた形で見る。
 * 長さは上流と同じくコードポイントで数える(絵文字を2文字と数えない)。
 */
export function isValidApiTokenName(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed === "") return false;
  if ([...trimmed].length > API_TOKEN_NAME_MAX_LENGTH) return false;
  return !CONTROL_CHARACTER.test(trimmed);
}

/** 使えるキーの本数。上限(limit)と比べるのはこの数で、期限切れは数えない(上流と同じ数え方) */
export function usableApiTokenCount(tokens: readonly ApiTokenType[]): number {
  return tokens.filter((token) => !token.expired).length;
}

/**
 * 発行が失敗したときに、利用者へ出す文。状態コードごとに「次に何をすればよいか」を書く。
 * ここで決められないもの(通信の失敗など)は null を返し、呼び出し側が汎用の文にする。
 *
 * 503 は2通りある。上流が自分で返す JSON の 503(運用者が発行を止めている)と、上流に
 * 届かなかったときの 503(アップデート中。BFF が日本語の文を添える)。後者は覆い
 * (UpdateOverlay)が出るので、ここでは前者だけを扱う。見分けは呼び出し側が unavailable で渡す。
 */
export function apiTokenCreateErrorMessage(
  status: number,
  { limit, unavailable = false }: { limit: number; unavailable?: boolean },
): string | null {
  if (status === 409) {
    return apiTokenFullMessage(limit);
  }
  if (status === 429) {
    return API_TOKEN_RATE_LIMITED_MESSAGE;
  }
  if (status === 503 && !unavailable) {
    return "現在、アクセスキーの発行を一時的に停止しています。";
  }
  if (status === 400) {
    return "名前を確認してください。改行は使えません。";
  }
  return null;
}

/** 使えるキーが上限に達しているときの文(発行を断られたときと、発行の画面の中の両方で使う) */
export function apiTokenFullMessage(limit: number): string {
  return `使えるアクセスキーは${limit}本までです。使っていないキーを無効にしてから、もう一度発行してください。`;
}

/** 発行の回数(1時間あたり)の上限に達したときの文 */
export const API_TOKEN_RATE_LIMITED_MESSAGE =
  "発行の回数が上限に達しました。1時間ほど待ってから、もう一度お試しください。";

/**
 * もう一度押しても通らない断られ方か(使えるキーが上限・発行の回数が上限)。
 * 上流は発行の回数を、上限の判定より前で数える。押し直すたびに回数の枠が減るので、
 * 画面はこの断られ方のあと「発行」を押せなくする。
 */
export function isApiTokenCreateBlockedStatus(status: number): boolean {
  return status === 409 || status === 429;
}

/**
 * 応答が、バトレコのサーバ(BFF・上流)が自分で返した JSON か。
 *
 * nginx が返す HTML と見分けるために使う。webapp の入れ替え中の 503 や流量制限の 429 は
 * nginx が HTML で返すもので、「発行を停止中」「1時間待って」とは意味が違う(数秒で解ける)。
 */
export function isAppJsonResponse(res: { headers: { get(name: string): string | null } }): boolean {
  return (res.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json");
}

/*
 * 発行・無効化の応答を待つ上限。
 *
 * 待っている間は、モーダルを閉じられない(二重送信と、処理の途中で閉じることを防ぐため)。
 * 上限が無いと、送ったあとで回線が詰まったときに、ブラウザが諦めるまで抜けられない。
 * 時間切れのあとは一覧を取り直すので、実は届いていた発行・無効化もそこで分かる。
 */
export const API_TOKEN_REQUEST_TIMEOUT_MS = 15_000;

/** 接続先(MCP エンドポイント)の URL。domain は公開ドメイン(VSRECORDER_DOMAIN) */
export function mcpEndpointUrl(domain: string): string {
  return `https://${domain}/api/v1beta/mcp`;
}

/*
 * Muse の新しい会話に送る文。Muse はこの文を読んで、バトレコにつなぐカスタムコネクタを作る。
 * 返答で認証情報を求められたら、利用者が発行したアクセスキーを入れる(文には入れない)。
 *
 * 文面は運営者の指定のまま(2026-12-12)。URL の前後の空白も含めて変えない。Muse は文から URL を
 * 読み取るので、URL のすぐ後ろに句読点が付くと、それも URL に含めてしまうことがある
 * (バトラボの /ai の文も、URL の後ろを「 、」にしている)。
 */
export function musePrompt(mcpUrl: string): string {
  return [
    "バトレコのカスタムコネクタを作ってください。",
    "",
    `下記はMCPサーバのURLです。 ${mcpUrl} `,
    "",
    "認証はBearerトークンで、利用時はすべてのリクエストにAuthorizationヘッダーを付けてください。",
  ].join("\n");
}
