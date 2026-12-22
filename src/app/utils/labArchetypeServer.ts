import { LabArchetypeType } from "@app/types/next_step";
import { spriteIdFromUrl } from "@app/utils/similarDecks";

/*
 * バトラボ(vslab)のデッキ種類の一覧を、サーバ側で取得する
 * (記録の詳細画面の「次に向けて」で、負けた相手のデッキから種類のページへ送るため)。
 *
 * 種類の定義はバトラボが持ち、こちらは名前とスプライトで突き合わせるだけ(utils/nextStep の
 * findLabArchetype)。ブラウザから直接引かない理由は utils/deckArchetypeServer と同じ
 * (Data Cache に載る・CSP の connect-src を広げない)。
 *
 * 取れなければ空を返す。リンクが出ないだけで、カードはそのまま出す。
 */

// vslab の公開オリジン。開発機ではローカルの vslab を VSLAB_ORIGIN で指す(deckArchetypeServer と同じ)
const DEFAULT_VSLAB_ORIGIN = "https://lab.vsrecorder.mobi";

// 種類の定義は環境が変わるときにしか増えないので、1時間持つ
const REVALIDATE_SECONDS = 60 * 60;

// vslab が応答しないときにカードを待たせない上限。通常は数十 ms で返る
const TIMEOUT_MS = 3000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// スプライトの画像 URL の並びを図鑑 ID の並びに戻す。読めない URL は落とす
function spriteIdsOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((url) => (typeof url === "string" ? spriteIdFromUrl(url) : null))
    .filter((id): id is string => id !== null);
}

// 応答から、突き合わせに要る項目だけを抜く。形の違う行は読み飛ばす
export function parseLabArchetypeCatalog(body: unknown): LabArchetypeType[] {
  if (!isRecord(body) || !Array.isArray(body.archetypes)) return [];

  const archetypes: LabArchetypeType[] = [];

  for (const row of body.archetypes) {
    if (!isRecord(row) || typeof row.id !== "string" || typeof row.name !== "string") continue;

    const variants = (Array.isArray(row.variants) ? row.variants : [])
      .filter((v): v is Record<string, unknown> => isRecord(v) && typeof v.id === "string")
      .map((v) => ({ id: v.id as string, sprites: spriteIdsOf(v.spriteUrls) }));

    archetypes.push({
      id: row.id,
      name: row.name,
      sprites: spriteIdsOf(row.spriteUrls),
      variants,
    });
  }

  return archetypes;
}

export async function getLabArchetypeCatalog(): Promise<LabArchetypeType[]> {
  const url = `${process.env.VSLAB_ORIGIN || DEFAULT_VSLAB_ORIGIN}/api/archetypes/catalog`;

  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      // cache を明示しないと revalidate が効かない(理由は utils/coreApi.ts)
      cache: "force-cache",
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      console.warn(`vslab responded ${res.status}: ${url}`);
      return [];
    }

    return parseLabArchetypeCatalog(await res.json());
  } catch (error) {
    console.warn(`failed to fetch archetype catalog from vslab: ${url}`, error);
    return [];
  }
}
