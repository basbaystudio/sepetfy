/**
 * Tarama entegrasyon testi. YALNIZCA ayrı, yerel bir test veritabanında çalışır (TEST_DATABASE_URL, localhost).
 * ReefAPI yanıtları burada uydurulmuş TEST verisidir; gerçek ürün/fiyat değildir ve canlı veritabanına yazılmaz.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const TEST_DB = process.env.TEST_DATABASE_URL;
const yerel = TEST_DB && /@(localhost|127\.0\.0\.1)[:/]/.test(TEST_DB) && /test/i.test(new URL(TEST_DB).pathname);

describe.skipIf(!yerel)("tarama (yerel test veritabanı)", () => {
  let m: typeof import("../src/lib/tarama");
  let db: typeof import("../src/lib/db");
  let ayar: typeof import("../src/lib/ayarlar");
  let cevap: (yol: string, govde: Record<string, unknown>) => { status?: number; json: unknown };
  const cagrilar: string[] = [];

  beforeAll(async () => {
    process.env.SEPETFY_DATABASE_URL = TEST_DB;
    process.env.SCRAPPER_API_KEY = "test-anahtari-gercek-degil";
    delete process.env.RESEND_API_KEY;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const yol = new URL(url).pathname;
      cagrilar.push(yol);
      const c = cevap(yol, init.body ? JSON.parse(String(init.body)) : {});
      return new Response(JSON.stringify(c.json), { status: c.status ?? 200, headers: { "content-type": "application/json", "x-credits-remaining": "900" } });
    });
    // Her çalıştırmada temiz başla: yalnızca adı "test" içeren yerel veritabanındaki tablolar silinir
    const eski = await import("../src/lib/db");
    await eski.sorgu("DROP TABLE IF EXISTS firsatlar, fiyatlar, urunler, taramalar, kategoriler, ayarlar, giris_denemeleri CASCADE");
    vi.resetModules();
    db = await import("../src/lib/db");
    m = await import("../src/lib/tarama");
    ayar = await import("../src/lib/ayarlar");
  });
  afterAll(() => vi.unstubAllGlobals());
  beforeEach(() => { cagrilar.length = 0; });

  const tyCevap = (fiyat: number) => ({
    json: { ok: true, data: { results: [
      { content_id: 111, title: "TEST Kulaklık", brand: "TestMarka", url: "/test/kulaklik-p-111", price: `${fiyat} TL`, price_value: fiyat, list_price: fiyat * 3 },
      { content_id: 222, title: "TEST fiyatsız ürün", url: "/x-p-222", price: null },
    ] }, meta: {} },
  });

  it("örnek kategoriler kapalı gelir; açık kategori yokken tarama yapılmaz", async () => {
    const k = await m.kategoriler();
    expect(k.map((x) => x.ad)).toEqual(["Teknoloji", "Züccaciye", "Ev Tekstili"]);
    expect(k.every((x) => !x.aktif)).toBe(true);
    expect((await ayar.taramaAyarlari()).amazonFirsatlari).toBe(true); // varsayılan açık
    await ayar.ayarYaz("tarama_ayarlari", JSON.stringify({ amazonFirsatlari: false }));
    const s = await m.taramaYap("panel");
    expect(s.tamam).toBe(false);
    expect(cagrilar).toHaveLength(0);
  });

  it("yalnızca seçilen kategori ve pazaryerini tarar, kredi sınırına uyar", async () => {
    await db.sorgu("UPDATE kategoriler SET aktif = true, platformlar = '{trendyol}', aramalar = '{kulaklık}' WHERE ad = 'Teknoloji'");
    cevap = () => tyCevap(100);
    const s = await m.taramaYap("panel");
    expect(s.tamam).toBe(true);
    expect(cagrilar).toEqual(["/trendyol/v1/search"]);
    const urunler = await db.sorgu<{ dis_id: string; url: string }>("SELECT dis_id, url FROM urunler");
    expect(urunler).toEqual([{ dis_id: "111", url: "https://www.trendyol.com/test/kulaklik-p-111" }]); // fiyatsız satır atlandı
    const plan = m.isleriPlanla(await m.kategoriler(), 1);
    expect(plan.secilen).toHaveLength(0); // 2 kredilik arama 1 kredilik sınıra sığmaz
  });

  it("geçmiş yokken fırsat üretmez; 7+ gün geçmişte gerçek düşüşü fırsat sayar, tekrar etmez", async () => {
    expect((await db.sorgu("SELECT * FROM firsatlar")).length).toBe(0);
    // 10 günlük TEST geçmişi: 100 TL
    await db.sorgu(`INSERT INTO fiyatlar (urun_id, fiyat, zaman)
      SELECT 1, 100, now() - (g || ' days')::interval FROM generate_series(1, 10) g`);
    cevap = () => tyCevap(70);
    const s = await m.taramaYap("panel");
    expect(s.mesaj).toContain("1 yeni fırsat");
    const f = await m.bugununFirsatlari();
    expect(f).toHaveLength(1);
    expect(Number(f[0].referans_fiyat)).toBe(100); // liste fiyatı (210) değil, kendi geçmişi
    expect(f[0].paylasildi).toBe(false);           // e-posta ayarı kapalı → gönderilmez
    const s2 = await m.taramaYap("panel");
    expect(s2.mesaj).toContain("0 yeni fırsat");
  });

  it("site indirimi listesi ve Amazon Günün Fırsatları", async () => {
    await ayar.ayarYaz("tarama_ayarlari", JSON.stringify({ amazonFirsatlari: true, siteIndirimEsigi: 0.2 }));
    cevap = (yol) => yol === "/amazon/v1/deals"
      ? { json: { ok: true, data: { items: [
          { asin: "TESTASIN01", title: "TEST Amazon fırsatı", price: 600, list_price: 1000, url: "https://www.amazon.com.tr/dp/TESTASIN01" },
          { asin: "TESTASIN02", title: "TEST yüzde ile", price: 750, savings_pct: 25, url: "https://www.amazon.com.tr/dp/TESTASIN02" },
        ] } } }
      : tyCevap(70);
    const s = await m.taramaYap("panel");
    expect(s.tamam).toBe(true);
    expect(cagrilar).toEqual(expect.arrayContaining(["/amazon/v1/deals", "/trendyol/v1/search"]));
    const t = (await m.taramaListesi(0.2, 1))[0];
    expect(t.indirimli).toBeGreaterThanOrEqual(3);
    const liste = await m.taramaSiteIndirimleri(t, 0.2, 0.15);
    const ozet = await m.taramaPlatformOzeti(t.id, 0.2);
    expect(ozet.find((o) => o.platform === "amazon")).toMatchObject({ urun: 2, eskiFiyatli: 2, esikUstu: 2 });
    const bul = (b: string) => liste.find((x: { baslik: string }) => x.baslik === b)!;
    expect(bul("TEST Amazon fırsatı")).toMatchObject({ site_indirimi: 0.4, amazon_firsati: true, durum: "dogrulanmadi" });
    expect(bul("TEST yüzde ile").liste_fiyati).toBe(1000);
    // Trendyol ürünü: site %67 indirim diyor (liste 210), kendi geçmişimize göre de 100 → 70: doğrulandı
    expect(bul("TEST Kulaklık")).toMatchObject({ durum: "dogrulandi" });
    await ayar.ayarYaz("tarama_ayarlari", JSON.stringify({ amazonFirsatlari: false }));
  });

  it("kredi bitince durur ve hatayı kaydeder", async () => {
    cevap = () => ({ status: 402, json: { ok: false, error: { code: "QUOTA_EXCEEDED", message: "x", retryable: false } } });
    const s = await m.taramaYap("panel");
    expect(s.tamam).toBe(false);
    expect(s.mesaj).toContain("kredisi bitti");
    const [t] = await db.sorgu<{ durum: string }>("SELECT durum FROM taramalar ORDER BY id DESC LIMIT 1");
    expect(t.durum).toBe("hata");
  });

  it("otomatik tarama ayarı 0 iken zamanı hiç gelmez", async () => {
    expect(await m.otomatikZamaniGeldi(0)).toBe(false);
    expect(await m.otomatikZamaniGeldi(2)).toBe(true); // hiç otomatik tarama yok
    expect((await ayar.taramaAyarlari()).gunlukTarama).toBe(0);
  });
});
