import type { DeckPokemonSpriteType } from "@app/types/pokemon_sprite";

/*
 * 作業機専用のきずな一覧（/dev/kizuna）で使う型。
 *
 * 元データは core-apiserver の cmd/export-kizuna が本番から書き出したファイル
 * （形式は core-apiserver の internal/kizunatool/export.go）。画面に要る項目だけに詰め替えて
 * クライアントへ渡す。
 */

export type DevKizunaMetric = {
  key: string;
  // 0〜1 に正規化した達成度
  value: number;
  points: number;
  max_points: number;
};

export type DevKizunaDeck = {
  // 鍵付きハッシュで置き換えたID（"u_" / "d_" で始まる）。本物のIDではない
  userId: string;
  deckId: string;
  // 登録日（YYYY-MM-DD）。書き出し中に作られたデッキは空
  createdAt: string;
  archived: boolean;
  sprites: DeckPokemonSpriteType[];

  level: number;
  // API と同じ順（逆境ロイヤルティ → 語り度）
  metrics: DevKizunaMetric[];

  matchCount: number;
  wins: number;
  eventDayCount: number;
  deckCodeCount: number;
  eveCodeCount: number;
  matchMemoCount: number;
  matchMemoLength: number;
  // 舞台の分類（"city_league" など）ごとの記録件数
  stageCounts: Record<string, number>;
  // いちばん格の高い舞台の表示名。記録が無ければ null
  topStage: string | null;
};

export type DevKizunaExport = {
  // 読んだファイルのパス
  path: string;
  exportedAt: string;
  // 書き出し日時の表示（サーバ側で整形する。クライアントで Intl を使うと、
  // サーバとブラウザの書式の違いでハイドレーションが食い違うことがある）
  exportedAtLabel: string;
  // より新しいのに読めなかったファイル（転送の途中など）。読めたファイルの代わりに表示している
  skipped: { path: string; reason: string }[];
  revision: string;
  failedUsers: number;
  userCount: number;
  decks: DevKizunaDeck[];
};
