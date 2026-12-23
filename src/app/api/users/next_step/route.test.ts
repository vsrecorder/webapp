import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * 記録の詳細画面の「次に向けて」を出すかを決める API。
 * 出さない条件(未ログイン・止めている・他人の記録・始めたばかりでない・デッキがアーカイブ済み)と、
 * 返す使用デッキの形を見る。
 */
const auth = vi.fn();
vi.mock("@app/auth", () => ({ auth: () => auth() }));

const isNextStepEnabled = vi.fn(() => true);
vi.mock("@app/utils/featureFlags", () => ({ isNextStepEnabled: () => isNextStepEnabled() }));

vi.mock("@app/utils/upstreamToken", () => ({ signUpstreamToken: () => "token" }));
vi.mock("@app/utils/recordingNowServer", () => ({ getHomeRecordsHead: async () => [] }));

const isNewUserOnServer = vi.fn(async () => true);
vi.mock("@app/utils/nextGymServer", () => ({
  isNewUserOnServer: () => isNewUserOnServer(),
}));

const ARCHETYPES = [{ id: "gardevoir-ex", name: "サーナイトex", sprites: ["0282"], variants: [] }];
vi.mock("@app/utils/labArchetypeServer", () => ({
  getLabArchetypeCatalog: async () => ARCHETYPES,
}));

// 上流(core)の応答。パスの末尾で出し分ける
const upstream = vi.fn();
vi.mock("@app/utils/upstream", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/upstream")>()),
  fetchUpstream: (url: string) => upstream(new URL(url).pathname),
}));

const { GET } = await import("@app/api/users/next_step/route");

const RECORD_ID = "01M2J6M2XH8JVG6VZT4RF889TE";
const ZERO = "0001-01-01T00:00:00Z";

type Fixture = {
  recordUserId?: string;
  deckId?: string;
  deckCodeId?: string;
  archivedAt?: string;
  deckMissing?: boolean;
};

function stubUpstream({
  recordUserId = "u1",
  deckId = "deck-1",
  deckCodeId = "code-1",
  archivedAt = ZERO,
  deckMissing = false,
}: Fixture = {}) {
  upstream.mockImplementation(async (path: string) => {
    if (path.endsWith(`/records/${RECORD_ID}`)) {
      return { id: RECORD_ID, user_id: recordUserId, deck_id: deckId, deck_code_id: deckCodeId };
    }
    if (path.endsWith("/decks/deck-1")) {
      if (deckMissing) throw new Error("not found");
      return {
        id: "deck-1",
        name: "ドラパルトex",
        archived_at: archivedAt,
        pokemon_sprites: [{ id: "0887", position: 1 }],
      };
    }
    if (path.endsWith("/deckcodes/code-1")) {
      return {
        id: "code-1",
        code: "abcdef-ghijkl-mnopqr",
        pokemon_sprites: [
          { id: "0887", position: 1 },
          { id: "0477", position: 2 },
        ],
      };
    }
    throw new Error(`unexpected upstream path: ${path}`);
  });
}

const get = (query = `?record_id=${RECORD_ID}`) =>
  GET(new NextRequest(`https://vsrecorder.test/api/users/next_step${query}`));

afterEach(() => {
  vi.clearAllMocks();
  isNextStepEnabled.mockReturnValue(true);
  isNewUserOnServer.mockResolvedValue(true);
});

describe("GET /api/users/next_step", () => {
  it("始めたばかりの本人の記録なら、使用デッキとバトラボのデッキ種類を返す", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    stubUpstream();

    const body = await (await get()).json();

    expect(body).toEqual({
      show: true,
      record_id: RECORD_ID,
      // スプライトは、その記録で使ったバージョンのもの
      deck: {
        name: "ドラパルトex",
        pokemon_sprites: [
          { id: "0887", position: 1 },
          { id: "0477", position: 2 },
        ],
        code: "abcdef-ghijkl-mnopqr",
      },
      archetypes: ARCHETYPES,
    });
  });

  it("使用デッキがアーカイブ済みなら出さない", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    stubUpstream({ archivedAt: "2026-12-21T10:00:00+09:00" });

    expect(await (await get()).json()).toEqual({ show: false });
  });

  it("使用デッキが未登録・削除済みなら、デッキ無しで出す", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });

    stubUpstream({ deckId: "", deckCodeId: "" });
    expect(await (await get()).json()).toMatchObject({ show: true, deck: null });

    stubUpstream({ deckMissing: true });
    expect(await (await get()).json()).toMatchObject({ show: true, deck: null });
  });

  it("バージョンが紐付いていなければ、デッキコード無しで返す", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    stubUpstream({ deckCodeId: "" });

    const body = await (await get()).json();

    expect(body.deck).toEqual({
      name: "ドラパルトex",
      pokemon_sprites: [{ id: "0887", position: 1 }],
      code: null,
    });
  });

  it("他人の記録には出さない", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    stubUpstream({ recordUserId: "someone-else" });

    expect(await (await get()).json()).toEqual({ show: false });
  });

  it("始めたばかりでない人には出さない", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    stubUpstream();
    isNewUserOnServer.mockResolvedValue(false);

    expect(await (await get()).json()).toEqual({ show: false });
  });

  it("止めているあいだは、上流に聞かずに出さない", async () => {
    auth.mockResolvedValue({ user: { id: "u1" } });
    isNextStepEnabled.mockReturnValue(false);

    expect(await (await get()).json()).toEqual({ show: false });
    expect(upstream).not.toHaveBeenCalled();
  });

  it("未ログインは 401、record_id が無ければ 400", async () => {
    auth.mockResolvedValue(null);
    expect((await get()).status).toBe(401);

    auth.mockResolvedValue({ user: { id: "u1" } });
    expect((await get("")).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
  });
});
