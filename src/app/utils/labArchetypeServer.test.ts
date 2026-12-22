import { describe, expect, it } from "vitest";

import { parseLabArchetypeCatalog } from "@app/utils/labArchetypeServer";

describe("parseLabArchetypeCatalog", () => {
  it("種類と型のスプライトを、画像 URL から図鑑 ID に戻して抜く", () => {
    const body = {
      env: null,
      archetypes: [
        {
          id: "dragapult-ex",
          name: "ドラパルトex",
          spriteUrls: ["https://cdn.test/images/pokemon-sprites/887.png"],
          variants: [
            {
              id: "blaziken-ex",
              name: "バシャーモex型",
              spriteUrls: [
                "https://cdn.test/images/pokemon-sprites/887.png",
                "https://cdn.test/images/pokemon-sprites/257.png",
              ],
            },
          ],
        },
        {
          id: "ogerpon",
          name: "オーガポン",
          spriteUrls: ["https://cdn.test/images/pokemon-sprites/1017_teal.png"],
        },
      ],
    };

    expect(parseLabArchetypeCatalog(body)).toEqual([
      {
        id: "dragapult-ex",
        name: "ドラパルトex",
        sprites: ["0887"],
        variants: [{ id: "blaziken-ex", sprites: ["0887", "0257"] }],
      },
      { id: "ogerpon", name: "オーガポン", sprites: ["1017_teal"], variants: [] },
    ]);
  });

  it("形の違う応答・行は読み飛ばす", () => {
    expect(parseLabArchetypeCatalog(null)).toEqual([]);
    expect(parseLabArchetypeCatalog({ archetypes: "x" })).toEqual([]);
    expect(
      parseLabArchetypeCatalog({
        archetypes: [{ id: 1, name: "x" }, { id: "a" }, { id: "b", name: "B", spriteUrls: ["bad"] }],
      }),
    ).toEqual([{ id: "b", name: "B", sprites: [], variants: [] }]);
  });
});
