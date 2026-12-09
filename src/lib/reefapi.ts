import "server-only";
import { fiyatCoz } from "./fiyat";

/** ReefAPI (ücretli kazıyıcı). Anahtar Vercel'de SCRAPPER_API_KEY adıyla duruyor; değeri asla yazdırılmaz. */
const TABAN = (() => {
  // Yalnızca yerel testte, bilgisayarın kendi üstündeki sahte sunucuya yönlendirmek için
  const t = process.env.REEFAPI_TEST_TABAN;
  return t && /^http:\/\/127\.0\.0\.1:\d+$/.test(t) ? t : "https://api.reefapi.com";
})();

export const PLATFORMLAR = ["trendyol", "hepsiburada", "amazon"] as const;
export type Platform = (typeof PLATFORMLAR)[number];
export const PLATFORM_ADI: Record<Platform, string> = { trendyol: "Trendyol", hepsiburada: "Hepsiburada", amazon: "Amazon TR" };
/** Bir arama çağrısının kredi bedeli (ReefAPI belgelerinden) */
export const ARAMA_KREDISI: Record<Platform, number> = { trendyol: 2, hepsiburada: 3, amazon: 1 };

function anahtar(): string | undefined {
  return process.env.SCRAPPER_API_KEY || process.env.SCRAPER_API_KEY || process.env.REEFAPI_KEY || undefined;
}
export const kaziyiciAnahtariVar = () => Boolean(anahtar());

export class ReefHatasi extends Error {
  constructor(public kod: string, mesaj: string, public tekrarDenenebilir = false) { super(mesaj); }
}

const HATA_ACIKLAMA: Record<string, string> = {
  AUTH_FAILED: "API anahtarı geçersiz.",
  QUOTA_EXCEEDED: "ReefAPI kredisi bitti.",
  RATE_LIMITED: "Çok sık istek; biraz sonra tekrar deneyin.",
  TARGET_BLOCKED: "Pazaryeri isteği engelledi (geçici olabilir).",
  UPSTREAM_TIMEOUT: "Pazaryeri zamanında yanıt vermedi.",
  DISABLED: "Bu ReefAPI uç noktası şu an kapalı.",
  PARSE_ERROR: "Sayfa okunamadı.",
};

async function istek(yol: string, govde?: object): Promise<{ data: unknown; kredi: number | null }> {
  const a = anahtar();
  if (!a) throw new ReefHatasi("ANAHTAR_YOK", "Kazıyıcı anahtarı (SCRAPPER_API_KEY) tanımlı değil.");
  let yanit: Response;
  try {
    yanit = await fetch(TABAN + yol, {
      method: govde ? "POST" : "GET",
      headers: { "x-api-key": a, ...(govde ? { "content-type": "application/json" } : {}) },
      body: govde ? JSON.stringify(govde) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    throw new ReefHatasi("AG_HATASI", "ReefAPI'ye ulaşılamadı.", true);
  }
  const kalan = Number(yanit.headers.get("x-credits-remaining"));
  const kredi = Number.isFinite(kalan) && yanit.headers.has("x-credits-remaining") ? kalan : null;
  let json: { ok?: boolean; data?: unknown; error?: { code?: string; retryable?: boolean } } & Record<string, unknown>;
  try { json = await yanit.json(); } catch { throw new ReefHatasi("GECERSIZ_YANIT", `ReefAPI beklenmeyen yanıt verdi (HTTP ${yanit.status}).`); }
  if (json.ok === false || !yanit.ok) {
    const kod = json.error?.code ?? `HTTP_${yanit.status}`;
    throw new ReefHatasi(kod, HATA_ACIKLAMA[kod] ?? `ReefAPI hatası: ${kod}`, Boolean(json.error?.retryable));
  }
  return { data: json.data ?? json, kredi };
}

export type KrediDurumu = { kalan: number | null; kullanilan: number | null; verilen: number | null };

/** Ücretsiz bakiye sorgusu (kredi harcamaz) */
export async function krediDurumu(): Promise<KrediDurumu> {
  const { data } = await istek("/account/v1/credits");
  const d = (data ?? {}) as Record<string, unknown>;
  const sayi = (v: unknown) => (typeof v === "number" ? v : Number.isFinite(Number(v)) && v != null ? Number(v) : null);
  return { kalan: sayi(d.remaining), kullanilan: sayi(d.used), verilen: sayi(d.granted) };
}

export type BulunanUrun = {
  platform: Platform; disId: string; baslik: string; marka: string | null; url: string; gorsel: string | null; fiyat: number;
  /** Sitenin gösterdiği üstü çizili eski fiyat (yoksa null). Doğrulanmamış bilgidir. */
  listeFiyati: number | null;
};

const tamUrl = (u: unknown, kok: string) => (typeof u === "string" && u ? (u.startsWith("http") ? u : kok + (u.startsWith("/") ? "" : "/") + u) : "");
const metin = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Sonuç satırını ortak biçime çevirir. Fiyatı ya da kimliği olmayan satır atlanır (uydurma veri yok). */
export function sonucuCevir(platform: Platform, r: Record<string, unknown>): BulunanUrun | null {
  let disId: unknown, fiyat: number | null, url: string, liste: number | null;
  if (platform === "trendyol") {
    disId = r.content_id; fiyat = fiyatCoz(r.price_value) ?? fiyatCoz(r.price); url = tamUrl(r.url, "https://www.trendyol.com");
    liste = fiyatCoz(r.list_price);
  } else if (platform === "hepsiburada") {
    disId = r.sku; fiyat = fiyatCoz(r.price); url = tamUrl(r.url, "https://www.hepsiburada.com");
    liste = fiyatCoz(r.original_price);
  } else {
    disId = r.asin; fiyat = fiyatCoz(r.price); url = tamUrl(r.url, "https://www.amazon.com.tr");
    if (r.sponsored === true) return null; // reklam satırları sıralamayı bozar
    liste = fiyatCoz(r.list_price);
    const yuzde = typeof r.savings_pct === "number" ? r.savings_pct : Number(r.savings_pct);
    if (liste == null && fiyat != null && yuzde > 0 && yuzde < 95) liste = Math.round((fiyat / (1 - yuzde / 100)) * 100) / 100;
  }
  const baslik = metin(r.title);
  if (disId == null || disId === "" || fiyat == null || !baslik || !url) return null;
  // Eski fiyat ancak güncel fiyattan yüksekse anlamlıdır
  const listeFiyati = liste != null && liste > fiyat * 1.001 ? liste : null;
  return { platform, disId: String(disId), baslik, marka: metin(r.brand), url, gorsel: metin(r.image), fiyat, listeFiyati };
}

/** Anahtar kelimeyle tek sayfa arama (en çok satanlar). */
export async function ara(platform: Platform, sorgu: string): Promise<{ urunler: BulunanUrun[]; kredi: number | null }> {
  const govde =
    platform === "trendyol" ? { query: sorgu, sort: "best_seller", page: 1, max_pages: 1 }
    : platform === "hepsiburada" ? { query: sorgu, sort: "discount", page: 1 }
    : { query: sorgu, marketplace: "com.tr", sort: "exact-aware-popularity-rank", page: 1 };
  const { data, kredi } = await istek(`/${platform}/v1/search`, govde);
  const satirlar = ((data as { results?: unknown })?.results ?? []) as Record<string, unknown>[];
  const urunler = Array.isArray(satirlar) ? satirlar.map((r) => sonucuCevir(platform, r)).filter((x): x is BulunanUrun => x !== null) : [];
  return { urunler, kredi };
}

/** Amazon TR "Günün Fırsatları" (1 kredi). Kategoriye bağlı değildir. */
export async function amazonGununFirsatlari(): Promise<{ urunler: BulunanUrun[]; kredi: number | null }> {
  const { data, kredi } = await istek("/amazon/v1/deals", { marketplace: "com.tr" });
  const satirlar = ((data as { items?: unknown })?.items ?? []) as Record<string, unknown>[];
  const urunler = Array.isArray(satirlar) ? satirlar.map((r) => sonucuCevir("amazon", r)).filter((x): x is BulunanUrun => x !== null) : [];
  return { urunler, kredi };
}
