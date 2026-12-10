import { describe, expect, it } from "vitest";
import { isleriPlanla } from "../src/lib/tarama";

describe("isleriPlanla", () => {
  it("kelimesi boş türde türün adıyla genel arama yapar", () => {
    const { secilen } = isleriPlanla([{ id: 1, ad: "Teknoloji", aramalar: [], platformlar: ["trendyol", "teknosa"], aktif: true }], 100);
    expect(secilen.map((i) => `${i.platform}:${i.sorgu}`)).toEqual(["trendyol:Teknoloji", "teknosa:Teknoloji"]);
  });
  it("kelime varsa kelimelerle arar", () => {
    const { secilen } = isleriPlanla([{ id: 1, ad: "Teknoloji", aramalar: ["kulaklık"], platformlar: ["n11"], aktif: true }], 100);
    expect(secilen.map((i) => i.sorgu)).toEqual(["kulaklık"]);
  });
});
