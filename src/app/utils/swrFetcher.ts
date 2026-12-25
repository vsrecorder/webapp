// SWR で BFF を GET するときの共通の取り方。
// 以前はみんなの公開デッキのヘルパー(utils/deckCodePost)に置いていたが、その機能の提供を
// 終了した(2026-12-25)あとも、ポケモンのアイコン一覧の取得で使っているので独立させた。

export class SwrFetchError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "SwrFetchError";
    this.status = status;
  }
}

// 失敗はステータス付きの SwrFetchError、204(本文なし)は null を返す。
export async function swrFetcher<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    throw new SwrFetchError(res.status, `request failed: ${res.status}`);
  }

  if (res.status === 204) {
    return null as T;
  }

  return (await res.json()) as T;
}
