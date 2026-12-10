import "server-only";
import { fiyatCoz } from "./fiyat";

/** ReefAPI (ücretli kazıyıcı). Anahtar Vercel'de SCRAPPER_API_KEY adıyla duruyor; değeri asla yazdırılmaz. */
const TABAN = (() => {
  // Yalnızca yerel testte, bilgisayarın kendi üstündeki sahte sunucuya yönlendirmek için
  const t = process.env.REEFAPI_TEST_TABAN;
  return t && /^http:\/\/127\.0\.0\.1:\d+$/.test(t) ? t : "https://api.reefapi.com";
})();

export const PLATFORMLAR = [
  "trendyol", "hepsiburada", "amazon", "n11", "ciceksepeti", "teknosa", "vatan", "boyner", "beymen", "lcw", "watsons-tr", "google-shopping",
] as const;
export type Platform = (typeof PLATFORMLAR)[number];
export const PLATFORM_ADI: Record<Platform, string> = {
  trendyol: "Trendyol", hepsiburada: "Hepsiburada", amazon: "Amazon TR", n11: "n11", ciceksepeti: "Çiçeksepeti", teknosa: "Teknosa",
  vatan: "Vatan", boyner: "Boyner", beymen: "Beymen", lcw: "LC Waikiki", "watsons-tr": "Watsons", "google-shopping": "Google Alışveriş",
};
/** Bir arama çağrısının kredi bedeli (ReefAPI belgelerinden, 10.12.2026) */
export const ARAMA_KREDISI: Record<Platform, number> = {
  trendyol: 2, hepsiburada: 3, amazon: 1, n11: 2, ciceksepeti: 1, teknosa: 1, vatan: 1, boyner: 1, beymen: 3, lcw: 2, "watsons-tr": 1, "google-shopping": 1,
};
/** Yeni türde varsayılan olarak işaretli siteler (diğerleri elle seçilir, kredi artmasın) */
export const VARSAYILAN_PLATFORMLAR: Platform[] = ["trendyol", "hepsiburada", "amazon"];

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

type Okuyucu = {
  kok: string; liste: string; govde: (q: string) => object;
  id: (r: Record<string, unknown>) => unknown; fiyat: (r: Record<string, unknown>) => number | null;
  eski: (r: Record<string, unknown>, fiyat: number) => number | null; baslik?: (r: Record<string, unknown>) => string | null;
  url?: (r: Record<string, unknown>, baslik: string) => string; gorsel?: (r: Record<string, unknown>) => string | null;
};
const n = (v: unknown) => fiyatCoz(v);
/** İndirim yüzdesinden eski fiyat (yalnızca site yalnız yüzde verdiğinde) */
const yuzdedenEski = (fiyat: number, y: unknown) => {
  const yuzde = typeof y === "number" ? y : Number(y);
  return Number.isFinite(yuzde) && yuzde > 0 && yuzde < 95 ? Math.round((fiyat / (1 - yuzde / 100)) * 100) / 100 : null;
};

const OKUYUCU: Record<Platform, Okuyucu> = {
  trendyol: { kok: "https://www.trendyol.com", liste: "results", govde: (q) => ({ query: q, sort: "best_seller", page: 1, max_pages: 1 }),
    id: (r) => r.content_id, fiyat: (r) => n(r.price_value) ?? n(r.price), eski: (r) => n(r.list_price) },
  hepsiburada: { kok: "https://www.hepsiburada.com", liste: "results", govde: (q) => ({ query: q, sort: "discount", page: 1 }),
    id: (r) => r.sku, fiyat: (r) => n(r.price), eski: (r) => n(r.original_price) },
  amazon: { kok: "https://www.amazon.com.tr", liste: "results", govde: (q) => ({ query: q, marketplace: "com.tr", sort: "exact-aware-popularity-rank", page: 1 }),
    id: (r) => r.asin, fiyat: (r) => n(r.price), eski: (r, f) => n(r.list_price) ?? yuzdedenEski(f, r.savings_pct) },
  n11: { kok: "https://www.n11.com", liste: "products", govde: (q) => ({ query: q, sort: "best_seller", page: 1 }),
    id: (r) => r.product_id, fiyat: (r) => n(r.price), eski: (r, f) => yuzdedenEski(f, r.discount_rate) },
  ciceksepeti: { kok: "https://www.ciceksepeti.com", liste: "results", govde: (q) => ({ query: q, sort: "best_selling", page: 1 }),
    id: (r) => r.product_id, fiyat: (r) => n(r.price), eski: (r) => n(r.price_before_discount) },
  teknosa: { kok: "https://www.teknosa.com", liste: "results", govde: (q) => ({ query: q, sort: "best_selling", page: 1 }),
    id: (r) => r.product_id, fiyat: (r) => n(r.price), eski: (r) => n(r.was_price) },
  vatan: { kok: "https://www.vatanbilgisayar.com", liste: "results", govde: (q) => ({ query: q, sort: "best_selling", page: 1 }),
    id: (r) => r.slug ?? r.product_code, fiyat: (r) => n(r.price), eski: (r) => n(r.was_price) },
  boyner: { kok: "https://www.boyner.com.tr", liste: "products", govde: (q) => ({ query: q, page: 1 }),
    id: (r) => r.product_id, fiyat: (r) => n(r.price), eski: (r, f) => n(r.original_price) ?? yuzdedenEski(f, r.discount_rate) },
  beymen: { kok: "https://www.beymen.com", liste: "results", govde: (q) => ({ query: q, sort: "discounted_first", page: 1 }),
    id: (r) => r.product_id, fiyat: (r) => n(r.price), eski: (r) => n(r.was_price), baslik: (r) => metin(r.name) ?? metin(r.title) },
  lcw: { kok: "https://www.lcw.com", liste: "results", govde: (q) => ({ query: q, country: "tr", sort: "best_selling", page: 1 }),
    id: (r) => r.option_id ?? r.product_code, fiyat: (r) => n(r.final_price) ?? n(r.price), eski: (r) => n(r.original_price) },
  "watsons-tr": { kok: "https://www.watsons.com.tr", liste: "results", govde: (q) => ({ query: q, sort: "relevance", page: 1 }),
    id: (r) => r.product_id ?? r.sku, fiyat: (r) => n(r.price), eski: (r) => n(r.was_price) },
  "google-shopping": { kok: "https://www.google.com", liste: "products", govde: (q) => ({ q, country: "tr", language: "tr" }),
    id: (r) => r.product_id ?? r.offer_id ?? r.catalog_id,
    fiyat: (r) => n((r.price as { amount?: unknown } | null)?.amount),
    eski: (r) => n((r.old_price as { amount?: unknown } | null)?.amount),
    // Google bir karşılaştırma sitesi: satıcı mağazayı başlığa ekliyoruz ki hangi mağaza olduğu görünsün
    baslik: (r) => { const b = metin(r.title); const m = metin(r.store); return b && m ? `${b} (${m})` : b; },
    url: (r, b) => metin(r.store_link) ?? `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(b)}`,
    gorsel: (r) => metin((r.image as { url?: unknown } | null)?.url) ?? metin(r.thumbnail) },
};

/** Sonuç satırını ortak biçime çevirir. Fiyatı ya da kimliği olmayan satır atlanır (uydurma veri yok). */
export function sonucuCevir(platform: Platform, r: Record<string, unknown>): BulunanUrun | null {
  const o = OKUYUCU[platform];
  if (r.sponsored === true) return null; // reklam satırları sıralamayı bozar
  if (platform === "google-shopping" && metin(r.condition)) return null; // ikinci el / yenilenmiş ürünleri alma
  const disId = o.id(r);
  const fiyat = o.fiyat(r);
  const baslik = o.baslik ? o.baslik(r) : metin(r.title);
  if (disId == null || disId === "" || fiyat == null || fiyat <= 0 || !baslik) return null;
  const url = o.url ? o.url(r, baslik) : tamUrl(r.url, o.kok);
  if (!url) return null;
  const liste = o.eski(r, fiyat);
  // Eski fiyat ancak güncel fiyattan yüksekse anlamlıdır
  const listeFiyati = liste != null && liste > fiyat * 1.001 ? liste : null;
  const gorsel = o.gorsel ? o.gorsel(r) : metin(r.image);
  return { platform, disId: String(disId), baslik, marka: metin(r.brand), url, gorsel, fiyat, listeFiyati };
}

/** Anahtar kelimeyle tek sayfa arama. */
export async function ara(platform: Platform, sorgu: string): Promise<{ urunler: BulunanUrun[]; kredi: number | null }> {
  const o = OKUYUCU[platform];
  const { data, kredi } = await istek(`/${platform}/v1/search`, o.govde(sorgu));
  const satirlar = (data as Record<string, unknown> | null)?.[o.liste] as Record<string, unknown>[] | undefined;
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
