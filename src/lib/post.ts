import "server-only";
import { sorgu } from "./db";
import { PLATFORM_ADI, type Platform } from "./reefapi";
import { bugunIstanbul } from "./tarama";

/** Post görseli ve açıklaması için ürünün son bilgileri. Hiçbir şey kaydedilmez, her istekte yeniden okunur. */
export type PostVerisi = {
  id: number; baslik: string; marka: string | null; platform: Platform; url: string; gorsel: string | null;
  fiyat: number; listeFiyati: number | null; siteIndirimi: number | null; dogrulanmis: { referans: number; oran: number } | null;
};

export async function postVerisi(id: number): Promise<PostVerisi | null> {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const [u] = await sorgu<{ baslik: string; marka: string | null; platform: Platform; url: string; gorsel: string | null; fiyat: string; liste_fiyati: string | null }>(
    `SELECT u.baslik, u.marka, u.platform, u.url, u.gorsel, f.fiyat, f.liste_fiyati
     FROM urunler u JOIN LATERAL (SELECT fiyat, liste_fiyati FROM fiyatlar WHERE urun_id = u.id ORDER BY zaman DESC LIMIT 1) f ON true
     WHERE u.id = $1`, [id]);
  if (!u) return null;
  const [fr] = await sorgu<{ referans_fiyat: string; indirim_orani: string }>(
    "SELECT referans_fiyat, indirim_orani FROM firsatlar WHERE urun_id = $1 AND gun = $2::date", [id, bugunIstanbul()]);
  const fiyat = Number(u.fiyat);
  const liste = u.liste_fiyati != null ? Number(u.liste_fiyati) : null;
  return {
    id, baslik: u.baslik, marka: u.marka, platform: u.platform, url: u.url, gorsel: u.gorsel, fiyat,
    listeFiyati: liste, siteIndirimi: liste && liste > fiyat ? 1 - fiyat / liste : null,
    dogrulanmis: fr ? { referans: Number(fr.referans_fiyat), oran: Number(fr.indirim_orani) } : null,
  };
}

export const tl = (n: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(n);

/** Hashtag için site adı: boşluk ve noktalama olmadan (ör. "Amazon TR" → "AmazonTR") */
const etiket = (ad: string) => ad.replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * Paylaşım açıklaması (WhatsApp ve Telegram için aynı düz metin).
 * Kalıp: #reklam → ürün → fiyat bilgisi → site → bağlantı → uyarı → Tanıtım satırı.
 * Doğrulanmamış site indirimini "doğrulanmış" gibi göstermez.
 */
export function postAciklamasi(v: PostVerisi): string {
  const site = PLATFORM_ADI[v.platform];
  const satirlar = ["#reklam", "", `🛍️ ${v.baslik}`, "", `💰 Fiyat: ${tl(v.fiyat)}`];
  // Görseldeki ile aynı eski fiyat ve oran
  if (v.listeFiyati && v.listeFiyati > v.fiyat) {
    satirlar.push(`🏷️ Eski fiyat: ${tl(v.listeFiyati)} (%${Math.round((1 - v.fiyat / v.listeFiyati) * 100)} indirim)`);
  } else if (v.dogrulanmis && v.dogrulanmis.referans > v.fiyat) {
    satirlar.push(`📉 Son 30 günün ortalaması ${tl(v.dogrulanmis.referans)}; şimdi %${Math.round((1 - v.fiyat / v.dogrulanmis.referans) * 100)} daha ucuz`);
  }
  if (v.dogrulanmis) satirlar.push("✅ Sepetfy fiyat geçmişine göre gerçek bir düşüş");
  satirlar.push(`🏪 Site: ${site}`, "", `🔗 Fırsata git: ${v.url}`, "",
    "📦 Fiyat ve stok hızla değişebilir; almadan önce ürün sayfasından kontrol edin.", "",
    `Tanıtım #${etiket(site)}`);
  return satirlar.join("\n");
}
