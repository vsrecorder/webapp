import { describe, expect, it } from "vitest";

import {
  CityleagueShopEventType,
  CityleagueShopApiType,
  CityleagueShopType,
  classifiedCityleagueShopEvents,
  cityleagueEventOrganizerUrl,
  cityleagueShopAddress,
  cityleagueShopDescription,
  cityleagueShopDisplayName,
  cityleagueShopEventName,
  cityleagueShopHeading,
  cityleagueShopLead,
  cityleagueShopLeagueText,
  cityleagueShopLocalAddress,
  cityleagueShopPath,
  cityleagueShopPeriodText,
  cityleagueShopPrefectureAnchor,
  cityleagueShopSiteHost,
  cityleagueShopSiteUrl,
  cityleagueShopTitle,
  cityleagueShopWinnerDecksSentence,
  cityleagueShopWinners,
  cityleagueShopsDescription,
  groupCityleagueShopsByPrefecture,
  otherCityleagueShopsInPrefecture,
  parseShopIdParam,
  summarizeCityleagueShopEvents,
  toCityleagueShop,
} from "@app/utils/cityleagueShop";

const shop = (overrides: Partial<CityleagueShopType> = {}): CityleagueShopType => ({
  shop_id: 18961,
  shop_name: "GIRAFULL 広島店",
  prefecture_id: 34,
  prefecture_name: "広島県",
  address: "広島市中区紙屋町1丁目4－7",
  url: "",
  event_shop_name: "GIRAFULL 広島店",
  listed: true,
  event_count: 33,
  first_date: "2022-10-08T00:00:00+09:00",
  last_date: "2026-12-19T00:00:00+09:00",
  venue_address: "",
  current: null,
  ...overrides,
});

// API が返す形(画面用の項目が無い)
const apiShop = (overrides: Partial<CityleagueShopApiType> = {}): CityleagueShopApiType => ({
  shop_id: 18961,
  shop_name: "GIRAFULL 広島店",
  prefecture_id: 34,
  prefecture_name: "広島県",
  address: "広島市中区紙屋町1丁目4－7",
  url: "https://www.example.com/hiroshima",
  event_shop_name: "GIRAFULL 広島店",
  event_address: "広島県広島市中区紙屋町1丁目4－7",
  listed: true,
  event_count: 33,
  first_date: "2022-10-08T00:00:00+09:00",
  last_date: "2026-12-19T00:00:00+09:00",
  ...overrides,
});

const event = (
  id: number,
  date: string,
  overrides: Partial<CityleagueShopEventType> = {},
): CityleagueShopEventType => ({
  official_event_id: id,
  cityleague_schedule_id: "2027s2",
  league_type: 1,
  date: `${date}T00:00:00+09:00`,
  player_name: "ソラ",
  deck_code: `code-${id}`,
  ...overrides,
});

describe("parseShopIdParam", () => {
  it("1 以上の整数だけを受け付ける", () => {
    expect(parseShopIdParam("18961")).toBe(18961);
    expect(parseShopIdParam("1")).toBe(1);
  });

  it("0・先頭の 0・符号・小数・数字でないもの・長すぎるものは受け付けない", () => {
    for (const value of ["0", "018961", "-1", "+1", "1.5", "abc", "", "1e3", " 1", "1234567890"]) {
      expect(parseShopIdParam(value), value).toBeNull();
    }
  });
});

describe("店舗の表記", () => {
  it("パスは店舗 ID で決まる", () => {
    expect(cityleagueShopPath(18961)).toBe("/cityleague_results/shops/18961");
    expect(cityleagueShopPrefectureAnchor(34)).toBe("pref-34");
  });

  it("店舗名は、前後と途中の空白(全角を含む)を 1 つにそろえる", () => {
    expect(cityleagueShopDisplayName({ shop_name: " 宝島　高蔵寺店 " })).toBe("宝島 高蔵寺店");
  });

  it("見出しと題名。題名には都道府県を添える(分からなければ添えない)", () => {
    expect(cityleagueShopHeading(shop())).toBe("GIRAFULL 広島店のシティリーグ結果");
    expect(cityleagueShopTitle(shop())).toBe(
      "GIRAFULL 広島店（広島県）のシティリーグ結果・優勝デッキ一覧",
    );
    expect(cityleagueShopTitle(shop({ prefecture_id: 0, prefecture_name: "不明" }))).toBe(
      "GIRAFULL 広島店のシティリーグ結果・優勝デッキ一覧",
    );
  });

  it("住所は都道府県から始める。都道府県が分からなければ付けない", () => {
    expect(cityleagueShopAddress(shop())).toBe("広島県広島市中区紙屋町1丁目4－7");
    expect(cityleagueShopLocalAddress(shop())).toBe("広島市中区紙屋町1丁目4－7");
    expect(cityleagueShopAddress(shop({ address: "" }))).toBe("広島県");
    expect(
      cityleagueShopAddress(shop({ prefecture_id: 0, prefecture_name: "不明", address: "" })),
    ).toBe("");
  });

  it("大会での表記は、今の店舗名と違うときだけ返す", () => {
    expect(cityleagueShopEventName(shop({ event_shop_name: "GIRAFULL 広島ドンキ店" }))).toBe(
      "GIRAFULL 広島ドンキ店",
    );
    // 空白の入り方だけの違いは同じとみなす
    expect(cityleagueShopEventName(shop({ event_shop_name: "GIRAFULL　広島店" }))).toBeNull();
    expect(cityleagueShopEventName(shop({ event_shop_name: "GIRAFULL広島店" }))).toBeNull();
    expect(cityleagueShopEventName(shop({ event_shop_name: "" }))).toBeNull();
  });

  describe("toCityleagueShop", () => {
    it("店舗マスタと大会の表記が同じなら、そのまま", () => {
      const raw = apiShop();

      expect(toCityleagueShop(raw)).toEqual({ ...raw, venue_address: "", current: null });
    });

    it("住所の全角半角・空白・ハイフンの字の違いは、同じ住所とみなす", () => {
      for (const eventAddress of [
        "広島県広島市中区紙屋町1丁目4−7",
        "広島県広島市中区紙屋町１丁目４-７",
        "広島県　広島市中区紙屋町1丁目4－7 ",
      ]) {
        expect(toCityleagueShop(apiShop({ event_address: eventAddress })).venue_address).toBe("");
      }
    });

    it("住所だけ違えば、所在地は店舗のまま、大会の会場を添える", () => {
      const shop = toCityleagueShop(
        apiShop({ event_address: "広島県広島市中区基町5-25　イベントホール" }),
      );

      expect(shop.shop_name).toBe("GIRAFULL 広島店");
      expect(shop.address).toBe("広島市中区紙屋町1丁目4－7");
      expect(shop.url).toBe("https://www.example.com/hiroshima");
      expect(shop.venue_address).toBe("広島県広島市中区基町5-25 イベントホール");
      expect(shop.current).toBeNull();
    });

    it("名前も住所も違えば、名前と所在地を大会の表記にし、今の名前と所在地を控える", () => {
      const shop = toCityleagueShop(
        apiShop({
          shop_name: "TSUTAYA　阪急伊丹駅前店",
          prefecture_id: 28,
          prefecture_name: "兵庫県",
          address: "伊丹市中央1丁目1番1号",
          event_shop_name: "TSUTAYA　JR尼崎駅前店",
          event_address: "兵庫県尼崎市潮江1丁目4番5号プラストいきいき1F",
        }),
      );

      expect(shop.shop_name).toBe("TSUTAYA JR尼崎駅前店");
      expect(shop.address).toBe("尼崎市潮江1丁目4番5号プラストいきいき1F");
      expect(shop.prefecture_name).toBe("兵庫県");
      // 店舗のサイトは今の店舗のものなので出さない
      expect(shop.url).toBe("");
      expect(shop.venue_address).toBe("");
      expect(shop.current).toEqual({
        name: "TSUTAYA 阪急伊丹駅前店",
        address: "兵庫県伊丹市中央1丁目1番1号",
      });
      // 見出し・題名・大会での表記は、読み替えたあとの名前で決まる
      expect(cityleagueShopHeading(shop)).toBe("TSUTAYA JR尼崎駅前店のシティリーグ結果");
      expect(cityleagueShopEventName(shop)).toBeNull();
    });

    it("名前だけ違えば、今の名前のまま(大会での表記を添える側に任せる)", () => {
      const shop = toCityleagueShop(apiShop({ event_shop_name: "GIRAFULL 広島ドンキ店" }));

      expect(shop.shop_name).toBe("GIRAFULL 広島店");
      expect(shop.venue_address).toBe("");
      expect(shop.current).toBeNull();
      expect(cityleagueShopEventName(shop)).toBe("GIRAFULL 広島ドンキ店");
    });

    it("名前も住所も違っても、都道府県をまたぐ・店舗の住所が無いときは会場を添えるだけにする", () => {
      const crossed = toCityleagueShop(
        apiShop({ event_shop_name: "別の店", event_address: "岡山県岡山市北区1-1" }),
      );
      expect(crossed.shop_name).toBe("GIRAFULL 広島店");
      expect(crossed.venue_address).toBe("岡山県岡山市北区1-1");
      expect(crossed.current).toBeNull();

      const noAddress = toCityleagueShop(
        apiShop({ address: "", event_shop_name: "別の店", event_address: "広島県広島市1-1" }),
      );
      expect(noAddress.shop_name).toBe("GIRAFULL 広島店");
      expect(noAddress.venue_address).toBe("広島県広島市1-1");
      expect(noAddress.current).toBeNull();
    });

    it("店舗一覧から外れた店舗・住所を返さない版の API では比べない", () => {
      const unlisted = apiShop({ listed: false, event_address: "千葉県習志野市谷津1-16-1" });
      expect(toCityleagueShop(unlisted)).toEqual({ ...unlisted, venue_address: "", current: null });

      const old = apiShop({ event_shop_name: "別の店", event_address: undefined });
      expect(toCityleagueShop(old)).toEqual({ ...old, venue_address: "", current: null });
    });
  });

  it("店舗のサイトは http(s) の URL だけを通す", () => {
    expect(cityleagueShopSiteUrl(" https://www.example.com/shop ")).toBe(
      "https://www.example.com/shop",
    );
    expect(cityleagueShopSiteUrl("http://example.com")).toBe("http://example.com/");
    for (const url of ["", "example.com", "javascript:alert(1)", "ftp://example.com", "https://"]) {
      expect(cityleagueShopSiteUrl(url), url).toBeNull();
    }

    expect(cityleagueShopSiteHost("https://www.example.com/shop")).toBe("example.com");
  });
});

describe("cityleagueEventOrganizerUrl", () => {
  const SITE = "https://www.example.com/hiroshima";
  const officialEvent = (overrides: Record<string, unknown> = {}) => ({
    shop_id: 18961,
    shop_name: "GIRAFULL 広島店",
    address: "広島県広島市中区紙屋町1丁目4－7",
    ...overrides,
  });
  const shops = [shop({ shop_id: 1, url: "https://other.example.com/" }), shop({ url: SITE })];

  it("大会の店舗にサイトがあれば、その URL を返す", () => {
    expect(cityleagueEventOrganizerUrl(officialEvent(), shops)).toBe(SITE);
  });

  it("店舗が一覧に無い・サイトの登録が無い・http(s) でないときは返さない", () => {
    expect(cityleagueEventOrganizerUrl(officialEvent({ shop_id: 999 }), shops)).toBeUndefined();
    expect(cityleagueEventOrganizerUrl(officialEvent(), [])).toBeUndefined();
    expect(cityleagueEventOrganizerUrl(officialEvent(), [shop({ url: "" })])).toBeUndefined();
    expect(
      cityleagueEventOrganizerUrl(officialEvent(), [shop({ url: "javascript:alert(1)" })]),
    ).toBeUndefined();
  });

  it("店舗の番号が無い大会(0・未設定)は返さない", () => {
    expect(
      cityleagueEventOrganizerUrl(officialEvent({ shop_id: 0 }), [shop({ shop_id: 0, url: SITE })]),
    ).toBeUndefined();
    expect(
      cityleagueEventOrganizerUrl(officialEvent({ shop_id: undefined }), shops),
    ).toBeUndefined();
  });

  it("短縮 URL は行き先が分からないので返さない", () => {
    expect(
      cityleagueEventOrganizerUrl(officialEvent(), [shop({ url: "https://t.co/abcdEFGH" })]),
    ).toBeUndefined();
  });

  it("名前の表記が違っても、住所が同じなら同じ店とみなす(全角半角・ハイフンの字の違いは無視)", () => {
    expect(
      cityleagueEventOrganizerUrl(
        officialEvent({ shop_name: "ジラフル広島店", address: "広島県広島市中区紙屋町１丁目4-7" }),
        shops,
      ),
    ).toBe(SITE);
  });

  it("住所が違っても(店舗の外の会場)、名前が同じなら同じ店とみなす(空白・全角半角の違いは無視)", () => {
    expect(
      cityleagueEventOrganizerUrl(
        officialEvent({ shop_name: "ＧＩＲＡＦＵＬＬ　広島店", address: "広島県広島市南区のホール" }),
        shops,
      ),
    ).toBe(SITE);
  });

  it("名前も住所も違う大会(移転・改称の前、番号が別の店に付け替わる前)は返さない", () => {
    expect(
      cityleagueEventOrganizerUrl(
        officialEvent({ shop_name: "TSUTAYA JR尼崎駅前店", address: "兵庫県尼崎市潮江1丁目4番5号" }),
        shops,
      ),
    ).toBeUndefined();
  });

  it("いちばん新しい大会と名前も住所も違う店舗は、読み替えでサイトが空になるので返さない", () => {
    const moved = toCityleagueShop(
      apiShop({
        event_shop_name: "TSUTAYA JR尼崎駅前店",
        event_address: "広島県尼崎市潮江1丁目4番5号",
      }),
    );

    expect(
      cityleagueEventOrganizerUrl(
        officialEvent({ shop_name: "TSUTAYA JR尼崎駅前店", address: "広島県尼崎市潮江1丁目4番5号" }),
        [moved],
      ),
    ).toBeUndefined();
  });
});

describe("groupCityleagueShopsByPrefecture", () => {
  const shops = [
    shop({ shop_id: 3, prefecture_id: 0, prefecture_name: "不明", event_count: 9 }),
    shop({ shop_id: 1, prefecture_id: 34, event_count: 5 }),
    shop({ shop_id: 2, prefecture_id: 13, prefecture_name: "東京都", event_count: 2 }),
    shop({ shop_id: 5, prefecture_id: 34, event_count: 33 }),
    shop({ shop_id: 4, prefecture_id: 34, event_count: 5 }),
  ];

  it("都道府県の番号順に並べ、分からない店舗は最後にまとめる", () => {
    const groups = groupCityleagueShopsByPrefecture(shops);

    expect(groups.map((group) => [group.prefectureId, group.prefectureName])).toEqual([
      [13, "東京都"],
      [34, "広島県"],
      [0, "都道府県不明"],
    ]);
  });

  it("都道府県の中は大会の多い順(同数は店舗 ID 順)で、大会の合計を持つ", () => {
    const hiroshima = groupCityleagueShopsByPrefecture(shops)[1];

    expect(hiroshima.shops.map((s) => s.shop_id)).toEqual([5, 1, 4]);
    expect(hiroshima.eventCount).toBe(43);
  });

  it("同じ都道府県のほかの店舗は、自分を除いて大会の多い順に limit 件", () => {
    const self = shop({ shop_id: 1, prefecture_id: 34 });

    expect(otherCityleagueShopsInPrefecture(shops, self, 8).map((s) => s.shop_id)).toEqual([5, 4]);
    expect(otherCityleagueShopsInPrefecture(shops, self, 1).map((s) => s.shop_id)).toEqual([5]);
    // 都道府県の分からない店舗どうしは並べない
    expect(
      otherCityleagueShopsInPrefecture(shops, shop({ shop_id: 9, prefecture_id: 0 }), 8),
    ).toEqual([]);
  });
});

describe("summarizeCityleagueShopEvents", () => {
  const events = [
    event(5, "2026-12-19"),
    event(4, "2026-12-12", { league_type: 2 }),
    event(3, "2026-01-18", { league_type: 3 }),
    event(2, "2025-12-13"),
    event(1, "2022-10-08"),
  ];
  const summary = summarizeCityleagueShopEvents(events);

  it("リーグはオープン → シニア → ジュニアの順に数える", () => {
    expect(summary.total).toBe(5);
    expect(summary.leagues).toEqual([
      { title: "オープン", count: 3 },
      { title: "シニア", count: 1 },
      { title: "ジュニア", count: 1 },
    ]);
    expect(cityleagueShopLeagueText(summary)).toBe(
      "オープンリーグ 3大会 / シニアリーグ 1大会 / ジュニアリーグ 1大会",
    );
  });

  it("年ごとに、新しい年から並べる(年の中は渡された並びのまま)", () => {
    expect(
      summary.years.map((group) => [group.year, group.events.map((e) => e.official_event_id)]),
    ).toEqual([
      [2026, [5, 4, 3]],
      [2025, [2]],
      [2022, [1]],
    ]);
  });

  it("期間は最初と最後の年月", () => {
    expect(summary.firstDate).toBe("2022-10-08");
    expect(summary.lastDate).toBe("2026-12-19");
    expect(cityleagueShopPeriodText(summary)).toBe("2022年10月〜2026年12月");
    expect(cityleagueShopPeriodText(summarizeCityleagueShopEvents([events[0], events[1]]))).toBe(
      "2026年12月",
    );
    expect(cityleagueShopPeriodText(summarizeCityleagueShopEvents([]))).toBe("");
  });

  it("書き出しは、どこの店舗の・いつからいつまでの・何大会ぶんかを言う", () => {
    expect(cityleagueShopLead(shop(), summary)).toBe(
      "広島県のGIRAFULL 広島店で開催されたシティリーグの結果一覧です。2022年10月から2026年12月までの5大会について、優勝からベスト16までの入賞デッキを大会ごとに掲載しています。",
    );
  });

  it("同じ月だけの店舗では、その月を言う", () => {
    expect(cityleagueShopLead(shop(), summarizeCityleagueShopEvents([events[0], events[1]]))).toBe(
      "広島県のGIRAFULL 広島店で開催されたシティリーグの結果一覧です。2026年12月の2大会について、優勝からベスト16までの入賞デッキを大会ごとに掲載しています。",
    );
  });

  it("大会が 1 つだけの店舗では、期間ではなく開催日を言う。都道府県が分からなければ付けない", () => {
    expect(
      cityleagueShopLead(
        shop({ prefecture_id: 0, prefecture_name: "不明" }),
        summarizeCityleagueShopEvents([events[4]]),
      ),
    ).toBe(
      "GIRAFULL 広島店で開催されたシティリーグの結果一覧です。2022年10月8日の1大会について、優勝からベスト16までの入賞デッキを大会ごとに掲載しています。",
    );
  });
});

describe("優勝デッキ", () => {
  const decks = [
    { name: "ドラパルトex", spriteId: "0887", wins: 4 },
    { name: "メガルカリオex", spriteId: "0448", wins: 2 },
    { name: "タケルライコex", spriteId: "1021", wins: 1 },
  ];

  it("2 回以上優勝したデッキだけを、何大会ぶんの話かを添えて挙げる", () => {
    expect(cityleagueShopWinnerDecksSentence(decks, 9)).toBe(
      "デッキの種類が分かる直近の9大会では、優勝が多いのはドラパルトex（4回）、メガルカリオex（2回）です。",
    );
  });

  it("1 回ずつしか無ければ言わない", () => {
    expect(cityleagueShopWinnerDecksSentence([decks[2]], 5)).toBe("");
    expect(cityleagueShopWinnerDecksSentence([], 0)).toBe("");
  });

  it("説明文は、書き出しに優勝の多いデッキの文を足したもの", () => {
    const summary = summarizeCityleagueShopEvents([event(1, "2026-12-19")]);

    expect(cityleagueShopDescription(shop(), summary, decks, 9)).toBe(
      `${cityleagueShopLead(shop(), summary)}${cityleagueShopWinnerDecksSentence(decks, 9)}`,
    );
    expect(cityleagueShopDescription(shop(), summary, [], 0)).toBe(
      cityleagueShopLead(shop(), summary),
    );
  });

  const events = [
    event(3, "2026-12-19", { deck_code: "new-code" }),
    // 分類の付くシーズンでも、デッキコードの無い優勝は照会しない
    event(2, "2026-12-12", { deck_code: "", player_name: "アオ" }),
    // 2027 シーズンより前の大会は、分類が無い
    event(1, "2026-04-11", { cityleague_schedule_id: "2026s4", deck_code: "old-code" }),
    // 1位の行が無い大会
    event(0, "2026-04-04", { cityleague_schedule_id: "2026s4", deck_code: "", player_name: "" }),
  ];

  it("分類を引くのは、2027 シーズン以降でデッキコードのある大会だけ", () => {
    expect(classifiedCityleagueShopEvents(events).map((e) => e.official_event_id)).toEqual([3]);
  });

  it("呼び名は分類の付くシーズンの大会にだけ付け、ほかは選手名だけ。どちらも無い大会は載せない", () => {
    expect(
      cityleagueShopWinners(events, { "new-code": "ドラパルトex", "old-code": "付けない呼び名" }),
    ).toEqual({
      3: { playerName: "ソラ", deckName: "ドラパルトex" },
      2: { playerName: "アオ", deckName: "" },
      1: { playerName: "ソラ", deckName: "" },
    });
  });

  it("分類が取れなかった大会は、選手名だけで出す", () => {
    expect(cityleagueShopWinners([events[0]], {})).toEqual({
      3: { playerName: "ソラ", deckName: "" },
    });
  });
});

describe("cityleagueShopsDescription", () => {
  it("都道府県と店舗の数を入れる(都道府県の分からない店舗は、都道府県の数に入れない)", () => {
    expect(
      cityleagueShopsDescription([
        shop({ shop_id: 1, prefecture_id: 13 }),
        shop({ shop_id: 2, prefecture_id: 13 }),
        shop({ shop_id: 3, prefecture_id: 34 }),
        shop({ shop_id: 4, prefecture_id: 0 }),
      ]),
    ).toBe(
      "シティリーグの結果を、開催された店舗・会場ごとに探せます。2都道府県・4の店舗と会場について、これまでに開催された大会と、優勝からベスト16までの入賞デッキを掲載しています。",
    );
  });

  it("店舗が無ければ、数は言わない", () => {
    expect(cityleagueShopsDescription([])).toBe(
      "シティリーグの結果を、開催された店舗・会場ごとに探せます。これまでに開催された大会と、優勝からベスト16までの入賞デッキを掲載しています。",
    );
  });
});
