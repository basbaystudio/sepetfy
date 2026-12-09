import { describe, expect, it } from "vitest";
import { firsatKontrol, fiyatCoz, medyan, pencereler, tekrarMi, type GunFiyat } from "../src/lib/fiyat";

// Bu dosyadaki fiyatlar YALNIZCA test içindir; gerçek ürün verisi değildir.
const gunler = (bugun: string, fiyatlar: number[]): GunFiyat[] =>
  fiyatlar.map((f, i) => ({ gun: new Date(Date.parse(bugun) - (i + 1) * 86_400_000).toISOString().slice(0, 10), fiyat: f }));

describe("fiyatCoz", () => {
  it("Türkçe ve sayısal biçimleri çözer", () => {
    expect(fiyatCoz(1299.9)).toBe(1299.9);
    expect(fiyatCoz("1.299,90 TL")).toBe(1299.9);
    expect(fiyatCoz("1.299 TL")).toBe(1299);
    expect(fiyatCoz("12.345.678 TL")).toBe(12345678);
    expect(fiyatCoz("1,299.90")).toBe(1299.9);
    expect(fiyatCoz("249,5")).toBe(249.5);
    expect(fiyatCoz("12.5")).toBe(12.5);
  });
  it("geçersizlerde null döner", () => {
    for (const v of [null, undefined, "", "Tükendi", 0, -5, NaN, {}]) expect(fiyatCoz(v)).toBeNull();
  });
});

describe("firsatKontrol", () => {
  const bugun = "2026-12-09";
  it("7 günden az geçmişte yetersiz veri der", () => {
    const s = firsatKontrol(gunler(bugun, [100, 100, 100]), bugun, 50, 0.15);
    expect(s).toEqual({ durum: "yetersiz-veri", veriGunu: 3, gerekenGun: 7 });
  });
  it("medyandan yeterince düşük ve 30 günün en düşüğüyse fırsattır", () => {
    const s = firsatKontrol(gunler(bugun, [100, 102, 98, 100, 101, 99, 100, 100]), bugun, 80, 0.15);
    expect(s.durum).toBe("firsat");
    if (s.durum !== "yetersiz-veri") expect(s.indirimOrani).toBeCloseTo(0.2);
  });
  it("küçük düşüş fırsat değildir", () => {
    expect(firsatKontrol(gunler(bugun, Array(10).fill(100)), bugun, 90, 0.15).durum).toBe("firsat-degil");
  });
  it("sahte indirim: önce fiyat şişirilip sonra 'indirim' yapılırsa fırsat sayılmaz", () => {
    // 20 gün 100 TL, son 3 gün 200 TL'ye çıkmış, şimdi 'indirimle' 150 TL
    const gecmis = gunler(bugun, [200, 200, 200, ...Array(20).fill(100)]);
    expect(firsatKontrol(gecmis, bugun, 150, 0.15).durum).toBe("firsat-degil");
  });
  it("bugünün ve 30 günden eski kayıtlar hesaba katılmaz", () => {
    const gecmis = [{ gun: bugun, fiyat: 10 }, ...gunler(bugun, Array(40).fill(100))];
    const s = firsatKontrol(gecmis, bugun, 80, 0.15);
    expect(s.durum).toBe("firsat");
  });
});

describe("pencereler", () => {
  it("30/90/180/365 gün için yetersiz veriyi işaretler", () => {
    const p = pencereler(gunler("2026-12-09", Array(10).fill(100)), "2026-12-09");
    expect(p.map((x) => x.yeterli)).toEqual([true, false, false, false]);
    expect(p[0]).toMatchObject({ gun: 30, enDusuk: 100, ortalama: 100, veriGunu: 10 });
    expect(p[3].veriGunu).toBe(10);
  });
});

describe("yardımcılar", () => {
  it("medyan", () => { expect(medyan([3, 1, 2])).toBe(2); expect(medyan([4, 1, 2, 3])).toBe(2.5); });
  it("tekrar bildirimi engeller, belirgin yeni düşüşe izin verir", () => {
    expect(tekrarMi(null, 100)).toBe(false);
    expect(tekrarMi(100, 99)).toBe(true);
    expect(tekrarMi(100, 95)).toBe(false);
  });
});

import { siteIndirimiDegerlendir } from "../src/lib/fiyat";
describe("siteIndirimiDegerlendir", () => {
  const bugun = "2026-12-09";
  it("geçmiş yoksa doğrulanmadı", () => expect(siteIndirimiDegerlendir([], bugun, 50, 0.15)).toBe("dogrulanmadi"));
  it("hep aynı fiyattaysa şüpheli (eski fiyat şişirilmiş)", () =>
    expect(siteIndirimiDegerlendir(gunler(bugun, Array(10).fill(100)), bugun, 100, 0.15)).toBe("supheli"));
  it("biraz düşmüşse küçük", () => expect(siteIndirimiDegerlendir(gunler(bugun, Array(10).fill(100)), bugun, 92, 0.15)).toBe("kucuk"));
  it("gerçekten düşmüşse doğrulandı", () => expect(siteIndirimiDegerlendir(gunler(bugun, Array(10).fill(100)), bugun, 70, 0.15)).toBe("dogrulandi"));
});
