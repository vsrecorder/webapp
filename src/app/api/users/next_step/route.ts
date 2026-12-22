import { NextRequest, NextResponse } from "next/server";

import { auth } from "@app/auth";

import { DeckGetByIdResponseType } from "@app/types/deck";
import { DeckCodeType } from "@app/types/deck_code";
import { NextStepDeckType, NextStepResponseType } from "@app/types/next_step";
import { RecordGetByIdResponseType } from "@app/types/record";

import { isZeroDate } from "@app/utils/date";
import { resolveVersionSprites } from "@app/utils/deckSprite";
import { isNextStepEnabled } from "@app/utils/featureFlags";
import { getLabArchetypeCatalog } from "@app/utils/labArchetypeServer";
import { isNewUserOnServer } from "@app/utils/nextGymServer";
import { getHomeRecordsHead } from "@app/utils/recordingNowServer";
import { fetchUpstream, upstreamErrorResponse, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

/*
 * 記録の詳細画面に「次に向けて」のカードを出すかと、その材料
 * (SECOND_WEEK_PLAN.md §6.5 案8)。
 *
 * 出すのは、本人の記録で、始めたばかり(記録3件未満か登録から28日以内)の人だけ。
 * 使用デッキがアーカイブ済みの記録には出さない(もう使わないと決めたデッキで「次に向けて」を
 * 勧めても次の対戦につながらない。アーカイブを戻せば、また出る)。
 * 勝ち越せなかった記録か・出す場面か・閉じていないかは、画面側が対戦一覧から決めてから呼ぶ
 * (components/organisms/NextStep/RecordNextStepCard)。
 *
 * 負けた相手・次に試すことは画面が対戦一覧から組み立てる。ここで返すのは、画面が
 * 持っていない使用デッキ(名前・スプライト・デッキコード)と、バトラボのデッキ種類の一覧。
 */

const HIDE: NextStepResponseType = { show: false };

function authHeaders(userId: string): HeadersInit {
  return {
    Accept: "application/json",
    Authorization: "Bearer " + signUpstreamToken(userId),
  };
}

type UsedDeck =
  // アーカイブ済み。カードごと出さない
  | { archived: true }
  // 未登録・削除済み・取得の失敗は deck が null(②を出さないだけで、カードは出す)
  | { archived: false; deck: NextStepDeckType | null };

// 使用デッキ
async function getDeck(
  userId: string,
  record: Pick<RecordGetByIdResponseType, "deck_id" | "deck_code_id">,
): Promise<UsedDeck> {
  if (!record.deck_id) return { archived: false, deck: null };

  const [deck, deckCode] = await Promise.all([
    fetchUpstream<DeckGetByIdResponseType>(upstreamUrl`/api/v1beta/decks/${record.deck_id}`, {
      method: "GET",
      headers: authHeaders(userId),
    }).catch(() => null),
    record.deck_code_id
      ? fetchUpstream<DeckCodeType>(upstreamUrl`/api/v1beta/deckcodes/${record.deck_code_id}`, {
          method: "GET",
          headers: authHeaders(userId),
        }).catch(() => null)
      : null,
  ]);

  if (!deck) return { archived: false, deck: null };

  // archived_at がゼロ値(年が1)なら未アーカイブ
  if (!isZeroDate(deck.archived_at)) return { archived: true };

  return {
    archived: false,
    deck: {
      name: deck.name,
      pokemon_sprites: resolveVersionSprites(deck.pokemon_sprites, deckCode?.pokemon_sprites),
      code: deckCode?.code || null,
    },
  };
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const recordId = new URL(request.url).searchParams.get("record_id") ?? "";
  if (recordId === "") {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  if (!isNextStepEnabled()) return NextResponse.json(HIDE);

  const userId = session.user.id;

  try {
    const [record, records] = await Promise.all([
      fetchUpstream<RecordGetByIdResponseType>(upstreamUrl`/api/v1beta/records/${recordId}`, {
        method: "GET",
        headers: authHeaders(userId),
      }),
      getHomeRecordsHead(userId),
    ]);

    // 他人の記録(公開記録を開いた場合)には出さない
    if (record.user_id !== userId) return NextResponse.json(HIDE);

    // 始めたばかりの人だけ。記録件数が取れなければ判定できないので出さない(誤表示より非表示)
    if (!(await isNewUserOnServer(userId, records, authHeaders(userId)))) {
      return NextResponse.json(HIDE);
    }

    const [usedDeck, archetypes] = await Promise.all([
      getDeck(userId, record),
      getLabArchetypeCatalog(),
    ]);

    if (usedDeck.archived) return NextResponse.json(HIDE);

    const body: NextStepResponseType = {
      show: true,
      record_id: record.id,
      deck: usedDeck.deck,
      archetypes,
    };

    return NextResponse.json(body);
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}
