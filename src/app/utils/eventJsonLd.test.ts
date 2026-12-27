import { describe, expect, it } from "vitest";

import {
  buildEventJsonLd,
  eventDateTime,
  eventEndDate,
  eventStartDate,
  isHostedByPokemon,
  POKEMON_ORGANIZER,
} from "@app/utils/eventJsonLd";

describe("eventDateTime", () => {
  it("時刻が分かる日時は JST のオフセット付きで返す", () => {
    expect(eventDateTime("2026-12-27T10:00:00+09:00")).toBe("2026-12-27T10:00:00+09:00");
    // UTC で渡されても JST に直す
    expect(eventDateTime("2026-12-27T01:30:00Z")).toBe("2026-12-27T10:30:00+09:00");
    expect(eventDateTime(new Date("2026-12-27T01:30:00Z"))).toBe("2026-12-27T10:30:00+09:00");
  });

  it("JST の 0 時ちょうど(時刻なし)・未設定・読めない値は undefined", () => {
    expect(eventDateTime("2026-12-27T00:00:00+09:00")).toBeUndefined();
    expect(eventDateTime("2026-12-26T15:00:00Z")).toBeUndefined();
    expect(eventDateTime("0001-01-01T00:00:00Z")).toBeUndefined();
    expect(eventDateTime(null)).toBeUndefined();
    expect(eventDateTime(undefined)).toBeUndefined();
    expect(eventDateTime("")).toBeUndefined();
    expect(eventDateTime("読めない")).toBeUndefined();
  });
});

describe("eventStartDate", () => {
  it("開始時刻が分かればその日時、分からなければ開催日だけ", () => {
    expect(eventStartDate("2026-12-27T10:00:00+09:00", "2026-12-27T00:00:00+09:00")).toBe(
      "2026-12-27T10:00:00+09:00",
    );
    expect(eventStartDate("2026-12-27T00:00:00+09:00", "2026-12-27T00:00:00+09:00")).toBe(
      "2026-12-27",
    );
    expect(eventStartDate(undefined, "2026-06-06T00:00:00+09:00")).toBe("2026-06-06");
  });
});

describe("eventEndDate", () => {
  const date = "2026-12-27T00:00:00+09:00";

  it("終了時刻が分かっていて開始より後なら、その日時", () => {
    expect(eventEndDate("2026-06-07T16:00:00+09:00", "2026-06-07T08:00:00+09:00", date)).toBe(
      "2026-06-07T16:00:00+09:00",
    );
    // 開始時刻が分からなくても、終了時刻が分かれば使う
    expect(eventEndDate("2026-06-07T16:00:00+09:00", undefined, date)).toBe(
      "2026-06-07T16:00:00+09:00",
    );
  });

  it("終了時刻が入っていない(開催日の 0 時)なら、終了日だけ", () => {
    // シティリーグの実データの形(ended_at は開催日の 0:00)
    expect(eventEndDate(date, "2026-12-27T10:00:00+09:00", date)).toBe("2026-12-27");
    expect(eventEndDate(null, "2026-12-27T10:00:00+09:00", date)).toBe("2026-12-27");
  });

  it("終了が開始より前・同じなら使わず、終了日だけ", () => {
    expect(eventEndDate("2026-12-27T09:00:00+09:00", "2026-12-27T10:00:00+09:00", date)).toBe(
      "2026-12-27",
    );
    expect(eventEndDate("2026-12-27T10:00:00+09:00", "2026-12-27T10:00:00+09:00", date)).toBe(
      "2026-12-27",
    );
  });
});

describe("isHostedByPokemon", () => {
  it("引けたイベントがすべて店舗 0 番なら true", () => {
    expect(isHostedByPokemon([{ shop_id: 0 }, undefined, { shop_id: 0 }])).toBe(true);
  });

  it("店舗が主催するイベントが混ざる・1件も引けないときは false", () => {
    expect(isHostedByPokemon([{ shop_id: 0 }, { shop_id: 18168 }])).toBe(false);
    expect(isHostedByPokemon([undefined])).toBe(false);
    expect(isHostedByPokemon([])).toBe(false);
  });
});

describe("buildEventJsonLd", () => {
  const input = {
    name: "シティリーグ2027 シーズン2 テスト店",
    description: "説明",
    url: "https://example.test/cityleague_results/1",
    startDate: "2026-12-27T10:00:00+09:00",
    endDate: "2026-12-27",
    image: "https://cdn.example.test/images/ogp/1.png",
    place: { name: "テスト店", region: "福島県", streetAddress: "福島県郡山市1-2-3" },
    organizer: { name: "テスト店" },
    capacity: 64,
  };

  it("Google が必須・推奨とする項目を出す", () => {
    expect(buildEventJsonLd(input)).toEqual({
      "@type": "Event",
      name: input.name,
      description: "説明",
      startDate: "2026-12-27T10:00:00+09:00",
      endDate: "2026-12-27",
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      url: input.url,
      image: [input.image],
      maximumAttendeeCapacity: 64,
      location: {
        "@type": "Place",
        name: "テスト店",
        address: {
          "@type": "PostalAddress",
          addressCountry: "JP",
          addressRegion: "福島県",
          streetAddress: "福島県郡山市1-2-3",
        },
      },
      organizer: { "@type": "Organization", name: "テスト店" },
    });
  });

  it("Event を入れ子にしない(名前だけの Event が、項目の欠けたイベントとして数えられるため)", () => {
    const json = JSON.stringify(buildEventJsonLd(input));

    expect(json.match(/"@type":"Event"/g)).toHaveLength(1);
    expect(json).not.toContain("superEvent");
  });

  it("分からない項目は、空の値で出さずに省く", () => {
    const node = buildEventJsonLd({
      ...input,
      image: null,
      place: undefined,
      organizer: { name: "" },
      capacity: 0,
    });

    expect(node).not.toHaveProperty("image");
    expect(node).not.toHaveProperty("location");
    expect(node).not.toHaveProperty("organizer");
    expect(node).not.toHaveProperty("maximumAttendeeCapacity");
  });

  it("主催者に URL があれば載せ、都道府県が無ければ住所から省く", () => {
    const node = buildEventJsonLd({
      ...input,
      place: { name: "パシフィコ横浜", streetAddress: "横浜市西区みなとみらい1-1-1" },
      organizer: POKEMON_ORGANIZER,
    });

    expect(node.organizer).toEqual({
      "@type": "Organization",
      name: "株式会社ポケモン",
      url: "https://www.pokemon-card.com/",
    });
    expect(node.location?.address).toEqual({
      "@type": "PostalAddress",
      addressCountry: "JP",
      streetAddress: "横浜市西区みなとみらい1-1-1",
    });
  });
});
