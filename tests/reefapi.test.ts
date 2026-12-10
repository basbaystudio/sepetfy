import { describe, expect, it } from "vitest";
import { ARAMA_KREDISI, PLATFORM_ADI, PLATFORMLAR, sonucuCevir } from "../src/lib/reefapi";

// TEST VERİSİ: ReefAPI belgelerindeki alan adlarıyla elle yazılmış satırlar; gerçek ürün değildir.
describe("yeni siteler – satır çevirme", () => {
  it("her sitenin adı ve kredisi tanımlı", () => {
    for (const p of PLATFORMLAR) { expect(PLATFORM_ADI[p]).toBeTruthy(); expect(ARAMA_KREDISI[p]).toBeGreaterThan(0); }
  });
  it("n11: indirim yüzdesinden eski fiyat", () => {
    const u = sonucuCevir("n11", { product_id: 5, title: "Test kupa", price: 75, discount_rate: 25, url: "/urun/x", image: "i" });
    expect(u).toMatchObject({ disId: "5", fiyat: 75, listeFiyati: 100, url: "https://www.n11.com/urun/x" });
  });
  it("Çiçeksepeti, Teknosa, Vatan, Watsons: üstü çizili fiyat", () => {
    expect(sonucuCevir("ciceksepeti", { product_id: "a", title: "T", price: 80, price_before_discount: 100, url: "/a" })?.listeFiyati).toBe(100);
    expect(sonucuCevir("teknosa", { product_id: "b", title: "T", price: 90, was_price: 120, url: "https://www.teknosa.com/b" })?.listeFiyati).toBe(120);
    expect(sonucuCevir("vatan", { slug: "c", title: "T", price: 50, was_price: null, url: "/c" })?.listeFiyati).toBeNull();
    expect(sonucuCevir("watsons-tr", { product_id: "BP_1", title: "T", price: null, url: "/d" })).toBeNull();
  });
  it("Teknosa reklam satırı atlanır", () => {
    expect(sonucuCevir("teknosa", { product_id: "b", title: "T", price: 90, sponsored: true, url: "/b" })).toBeNull();
  });
  it("Beymen başlığı name alanından, LC Waikiki ödenecek fiyat", () => {
    expect(sonucuCevir("beymen", { product_id: 1, name: "Çanta", price: 700, was_price: 1000, url: "/p" })).toMatchObject({ baslik: "Çanta", listeFiyati: 1000 });
    expect(sonucuCevir("lcw", { option_id: 9, title: "Tişört", price: 300, final_price: 250, original_price: 400, url: "/t" })).toMatchObject({ fiyat: 250, listeFiyati: 400 });
  });
  it("Boyner: original_price", () => {
    expect(sonucuCevir("boyner", { product_id: 3, title: "Ayakkabı", price: 600, original_price: 1000, url: "/b" })?.listeFiyati).toBe(1000);
  });
  it("Google Alışveriş: mağaza başlıkta, ikinci el atlanır, bağlantı yoksa arama adresi", () => {
    const u = sonucuCevir("google-shopping", { product_id: "g1", title: "Kulaklık", store: "Mağaza", price: { amount: 900 }, old_price: { amount: 1200 }, image: { url: "https://x/i.jpg" } });
    expect(u).toMatchObject({ baslik: "Kulaklık (Mağaza)", fiyat: 900, listeFiyati: 1200, gorsel: "https://x/i.jpg" });
    expect(u?.url).toContain("google.com/search?tbm=shop");
    expect(sonucuCevir("google-shopping", { product_id: "g2", title: "K", price: { amount: 5 }, condition: "used" })).toBeNull();
  });
});
