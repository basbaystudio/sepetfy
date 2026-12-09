/** Fiyat geçmişi hesapları. Saf fonksiyonlar: veritabanı ve ağ kullanmaz, test edilebilir. */

/** "1.299,90 TL", "1299.9", 1299.9 gibi değerleri sayıya çevirir; çözemezse null */
export function fiyatCoz(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : null;
  if (typeof v !== "string") return null;
  let s = v.replace(/[^\d.,]/g, "");
  if (!s) return null;
  const virgul = s.lastIndexOf(","), nokta = s.lastIndexOf(".");
  if (virgul > nokta) s = s.replace(/\./g, "").replace(",", ".");          // 1.299,90
  else if (nokta > virgul && virgul >= 0) s = s.replace(/,/g, "");          // 1,299.90
  else if (nokta >= 0 && /\.\d{3}$/.test(s) && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, ""); // 1.299
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export type GunFiyat = { gun: string; fiyat: number }; // gun: YYYY-AA-GG, o günün en düşük fiyatı

export function medyan(dizi: number[]): number {
  const s = [...dizi].sort((a, b) => a - b);
  const o = Math.floor(s.length / 2);
  return s.length % 2 ? s[o] : (s[o - 1] + s[o]) / 2;
}

const gunFarki = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);

export type Pencere = { gun: number; enDusuk: number | null; ortalama: number | null; veriGunu: number; yeterli: boolean };

/** 30/90/180/365 günlük özet. Pencerenin en az 1/4'ü kadar (en az 7) farklı günde veri yoksa "yetersiz". */
export function pencereler(gecmis: GunFiyat[], bugun: string, gunler = [30, 90, 180, 365]): Pencere[] {
  return gunler.map((g) => {
    const icinde = gecmis.filter((x) => { const f = gunFarki(bugun, x.gun); return f > 0 && f <= g; });
    const fiyatlar = icinde.map((x) => x.fiyat);
    return {
      gun: g,
      enDusuk: fiyatlar.length ? Math.min(...fiyatlar) : null,
      ortalama: fiyatlar.length ? fiyatlar.reduce((a, b) => a + b, 0) / fiyatlar.length : null,
      veriGunu: icinde.length,
      yeterli: icinde.length >= Math.max(7, Math.ceil(g / 4)),
    };
  });
}

export type FirsatSonucu =
  | { durum: "yetersiz-veri"; veriGunu: number; gerekenGun: number }
  | { durum: "firsat-degil" | "firsat"; referans: number; enDusuk30: number; indirimOrani: number };

export const EN_AZ_VERI_GUNU = 7;

/**
 * Gerçek fırsat kontrolü. Mağazanın üstü çizili "liste fiyatı" KULLANILMAZ (sahte indirim olabilir).
 * Bugünkü fiyat, son 30 günün (bugün hariç) günlük fiyatlarının medyanından en az `enAzIndirim` kadar düşük
 * VE son 30 günün en düşük fiyatına eşit ya da daha düşük olmalı. En az 7 günlük geçmiş gerekir.
 */
export function firsatKontrol(gecmis: GunFiyat[], bugun: string, guncel: number, enAzIndirim: number): FirsatSonucu {
  const son30 = gecmis.filter((x) => { const f = gunFarki(bugun, x.gun); return f > 0 && f <= 30; }).map((x) => x.fiyat);
  if (son30.length < EN_AZ_VERI_GUNU) return { durum: "yetersiz-veri", veriGunu: son30.length, gerekenGun: EN_AZ_VERI_GUNU };
  const referans = medyan(son30);
  const enDusuk30 = Math.min(...son30);
  const indirimOrani = (referans - guncel) / referans;
  const firsat = indirimOrani >= enAzIndirim && guncel <= enDusuk30;
  return { durum: firsat ? "firsat" : "firsat-degil", referans, enDusuk30, indirimOrani };
}

/** Aynı ürün için tekrar bildirim: son 7 günde bildirildiyse yalnızca fiyat ondan da %3 düştüyse yeniden sayılır */
export function tekrarMi(sonBildirilenFiyat: number | null, guncel: number): boolean {
  if (sonBildirilenFiyat == null) return false;
  return guncel > sonBildirilenFiyat * 0.97;
}

export type SiteIndirimDurumu = "dogrulandi" | "supheli" | "kucuk" | "dogrulanmadi";

/**
 * Sitenin gösterdiği indirimi kendi geçmişimizle karşılaştırır.
 * - dogrulandi: kendi 30 günlük geçmişimize göre de gerçek fırsat
 * - supheli: ürün son 30 günde zaten bu fiyattaydı/daha ucuzdu (eski fiyat şişirilmiş olabilir)
 * - kucuk: gerçekten düşmüş ama sitenin dediği kadar değil
 * - dogrulanmadi: karşılaştıracak yeterli geçmiş yok
 */
export function siteIndirimiDegerlendir(gecmis: GunFiyat[], bugun: string, guncel: number, enAzIndirim: number): SiteIndirimDurumu {
  const k = firsatKontrol(gecmis, bugun, guncel, enAzIndirim);
  if (k.durum === "yetersiz-veri") return "dogrulanmadi";
  if (k.durum === "firsat") return "dogrulandi";
  return k.indirimOrani < 0.03 ? "supheli" : "kucuk";
}
