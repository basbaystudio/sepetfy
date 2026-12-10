import "server-only";
import { bildirimAyarlari, taramaAyarlari } from "./ayarlar";
import { sorgu } from "./db";
import { epostaAnahtariVar, epostaGonder } from "./eposta";
import { firsatKontrol, siteIndirimiDegerlendir, tekrarMi, type GunFiyat, type SiteIndirimDurumu } from "./fiyat";
import { amazonGununFirsatlari, ara, ARAMA_KREDISI, PLATFORM_ADI, PLATFORMLAR, ReefHatasi, VARSAYILAN_PLATFORMLAR, type BulunanUrun, type Platform } from "./reefapi";

export const bugunIstanbul = (t = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(t);

export type Kategori = { id: number; ad: string; aramalar: string[]; platformlar: Platform[]; aktif: boolean };

export async function kategoriler(): Promise<Kategori[]> {
  return sorgu<Kategori>("SELECT id, ad, aramalar, platformlar, aktif FROM kategoriler ORDER BY id");
}

type Is = { kategoriId: number | null; sorgu: string; platform: Platform; amazonFirsat?: boolean };

export const AMAZON_FIRSAT_ADI = "Günün Fırsatları";

/** Türün arama kelimeleri; boşsa türün adı (genel arama) */
export const aramaKelimeleri = (k: Pick<Kategori, "ad" | "aramalar">) => (k.aramalar.length ? k.aramalar : [k.ad]);

/** Etkin kategorilerden yapılacak aramaları ve kredi bedelini çıkarır */
export function isleriPlanla(liste: Kategori[], krediSiniri: number, amazonFirsatlari = false) {
  const hepsi: Is[] = [];
  if (amazonFirsatlari) hepsi.push({ kategoriId: null, sorgu: AMAZON_FIRSAT_ADI, platform: "amazon", amazonFirsat: true });
  for (const k of liste.filter((k) => k.aktif))
    // Kelime yazılmadıysa türün adıyla genel arama yapılır
    for (const q of aramaKelimeleri(k))
      for (const p of k.platformlar.filter((p): p is Platform => (PLATFORMLAR as readonly string[]).includes(p)))
        hepsi.push({ kategoriId: k.id, sorgu: q, platform: p });
  const secilen: Is[] = [];
  let kredi = 0;
  for (const is of hepsi) {
    if (kredi + ARAMA_KREDISI[is.platform] > krediSiniri) continue;
    kredi += ARAMA_KREDISI[is.platform];
    secilen.push(is);
  }
  return { secilen, atlanan: hepsi.length - secilen.length, tahminiKredi: kredi, tumKredi: hepsi.reduce((a, i) => a + ARAMA_KREDISI[i.platform], 0) };
}

export type TaramaSonucu = { tamam: boolean; mesaj: string; taramaId?: number };

const SURE_BUTCESI_MS = 45_000;

export async function taramaYap(tetikleyen: "panel" | "otomatik"): Promise<TaramaSonucu> {
  // 15 dakikadan uzun süren "çalışıyor" kaydı yarıda kalmıştır
  await sorgu("UPDATE taramalar SET durum = 'yarida-kaldi', bitis = now() WHERE durum = 'calisiyor' AND baslangic < now() - interval '15 minutes'");
  let taramaId: number;
  try {
    [{ id: taramaId }] = await sorgu<{ id: number }>("INSERT INTO taramalar (tetikleyen) VALUES ($1) RETURNING id", [tetikleyen]);
  } catch {
    return { tamam: false, mesaj: "Zaten çalışan bir tarama var. Bitmesini bekleyin." };
  }

  const notlar: string[] = [];
  let cagri = 0, kredi = 0, firsatSayisi = 0;
  const bulunan = new Map<string, BulunanUrun & { kategoriId: number | null }>();
  try {
    const ayar = await taramaAyarlari();
    const plan = isleriPlanla(await kategoriler(), ayar.taramaKrediSiniri, ayar.amazonFirsatlari);
    if (!plan.secilen.length) throw new ReefHatasi("IS_YOK", "Etkin kategori ya da arama kelimesi yok.");
    if (plan.atlanan) notlar.push(`Kredi sınırı nedeniyle ${plan.atlanan} arama atlandı.`);
    await sorgu("UPDATE taramalar SET toplam_arama=$2 WHERE id=$1", [taramaId, plan.secilen.length]);
    let hataSayisi = 0;
    const biten = new Set<string>();
    const ilerleme = (suAn: string | null) =>
      sorgu("UPDATE taramalar SET cagri_sayisi=$2, harcanan_kredi=$3, urun_sayisi=$4, hata_sayisi=$5, su_an=$6, siteler=$7 WHERE id=$1",
        [taramaId, cagri, kredi, bulunan.size, hataSayisi, suAn, [...biten]]).catch(() => {});

    const baslangic = Date.now();
    const kuyruk = [...plan.secilen];
    let durdur: string | null = null;
    const calisan = async () => {
      while (kuyruk.length && !durdur) {
        if (Date.now() - baslangic > SURE_BUTCESI_MS) { durdur = "Süre sınırına ulaşıldı, kalan aramalar sonraki taramaya kaldı."; break; }
        const is = kuyruk.shift()!;
        await ilerleme(`${PLATFORM_ADI[is.platform]}: “${is.sorgu}”`);
        for (let deneme = 0; deneme < 2; deneme++) {
          try {
            const { urunler } = is.amazonFirsat ? await amazonGununFirsatlari() : await ara(is.platform, is.sorgu);
            cagri++; kredi += ARAMA_KREDISI[is.platform];
            for (const u of urunler) {
              const k = `${u.platform}:${u.disId}`;
              const onceki = bulunan.get(k);
              if (!onceki || u.fiyat < onceki.fiyat) bulunan.set(k, { ...u, kategoriId: is.kategoriId ?? onceki?.kategoriId ?? null });
              else if (onceki.kategoriId == null && is.kategoriId != null) onceki.kategoriId = is.kategoriId;
            }
            biten.add(is.platform);
            await ilerleme(null);
            break;
          } catch (e) {
            const h = e instanceof ReefHatasi ? e : new ReefHatasi("BILINMEYEN", "Beklenmeyen hata");
            if (["QUOTA_EXCEEDED", "AUTH_FAILED", "ANAHTAR_YOK"].includes(h.kod)) { durdur = h.message; break; }
            if (h.tekrarDenenebilir && deneme === 0) continue;
            notlar.push(`${PLATFORM_ADI[is.platform]} "${is.sorgu}": ${h.message}`);
            hataSayisi++;
            await ilerleme(null);
            break;
          }
        }
      }
    };
    await Promise.all([calisan(), calisan(), calisan(), calisan()]);
    if (durdur) notlar.push(durdur);

    await ilerleme("Fiyatlar kaydediliyor ve fırsatlar hesaplanıyor…");
    const urunIdleri = await kaydet([...bulunan.values()], taramaId);
    firsatSayisi = await firsatlariBul(urunIdleri, ayar.enAzIndirim);
    if (ayar.firsatEpostasi) notlar.push(await firsatlariPaylas(ayar.gunlukPaylasim));
    await temizlik();

    const basarili = cagri > 0;
    await bitir(taramaId, basarili ? "tamam" : "hata", cagri, kredi, bulunan.size, firsatSayisi, notlar);
    return {
      taramaId,
      tamam: basarili,
      mesaj: basarili
        ? `Tarama bitti: ${cagri} arama, ~${kredi} kredi, ${bulunan.size} ürün fiyatı kaydedildi, ${firsatSayisi} yeni fırsat.${notlar.length ? " Not: " + notlar.join(" ") : ""}`
        : `Tarama başarısız: ${notlar.join(" ") || "hiçbir arama yanıt vermedi."}`,
    };
  } catch (e) {
    const mesaj = e instanceof Error ? e.message : "Beklenmeyen hata";
    await bitir(taramaId, "hata", cagri, kredi, bulunan.size, firsatSayisi, [...notlar, mesaj]).catch(() => {});
    return { tamam: false, mesaj: `Tarama başarısız: ${mesaj}` };
  }
}

async function bitir(id: number, durum: string, cagri: number, kredi: number, urun: number, firsat: number, notlar: string[]) {
  await sorgu(
    `UPDATE taramalar SET durum=$2, bitis=now(), su_an=NULL, cagri_sayisi=$3, harcanan_kredi=$4, urun_sayisi=$5, firsat_sayisi=$6, notlar=$7 WHERE id=$1`,
    [id, durum, cagri, kredi, urun, firsat, notlar.join("\n").slice(0, 4000) || null],
  );
}

/** Ürünleri ekler/günceller ve fiyatı geçmişe yazar; ürün kimliklerini döner */
async function kaydet(urunler: (BulunanUrun & { kategoriId: number | null })[], taramaId: number): Promise<{ id: number; fiyat: number }[]> {
  const sonuc: { id: number; fiyat: number }[] = [];
  for (const u of urunler) {
    const [{ id }] = await sorgu<{ id: number }>(
      `INSERT INTO urunler (platform, dis_id, baslik, marka, url, gorsel, kategori_id) VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (platform, dis_id) DO UPDATE SET baslik=EXCLUDED.baslik, marka=EXCLUDED.marka, url=EXCLUDED.url,
         gorsel=COALESCE(EXCLUDED.gorsel, urunler.gorsel), kategori_id=COALESCE(EXCLUDED.kategori_id, urunler.kategori_id), son_gorulme=now()
       RETURNING id`,
      [u.platform, u.disId, u.baslik, u.marka, u.url, u.gorsel, u.kategoriId],
    );
    await sorgu("INSERT INTO fiyatlar (urun_id, fiyat, liste_fiyati, tarama_id) VALUES ($1, $2, $3, $4)", [id, u.fiyat, u.listeFiyati, taramaId]);
    sonuc.push({ id: Number(id), fiyat: u.fiyat });
  }
  return sonuc;
}

/** Günlük fiyat geçmişi (İstanbul günü, o günün en düşük fiyatı) */
export async function gunlukGecmis(urunIdleri: number[]): Promise<Map<number, GunFiyat[]>> {
  const satirlar = await sorgu<{ urun_id: string; gun: string; fiyat: string }>(
    `SELECT urun_id, to_char((zaman AT TIME ZONE 'Europe/Istanbul')::date, 'YYYY-MM-DD') AS gun, min(fiyat) AS fiyat
     FROM fiyatlar WHERE urun_id = ANY($1::bigint[]) AND zaman > now() - interval '366 days' GROUP BY 1, 2`,
    [urunIdleri],
  );
  const m = new Map<number, GunFiyat[]>();
  for (const s of satirlar) {
    const id = Number(s.urun_id);
    if (!m.has(id)) m.set(id, []);
    m.get(id)!.push({ gun: s.gun, fiyat: Number(s.fiyat) });
  }
  return m;
}

async function firsatlariBul(urunler: { id: number; fiyat: number }[], enAzIndirim: number): Promise<number> {
  if (!urunler.length) return 0;
  const bugun = bugunIstanbul();
  const ids = urunler.map((u) => u.id);
  const gecmis = await gunlukGecmis(ids);
  const sonBildirim = new Map(
    (await sorgu<{ urun_id: string; fiyat: string }>(
      `SELECT DISTINCT ON (urun_id) urun_id, fiyat FROM firsatlar
       WHERE urun_id = ANY($1::bigint[]) AND gun < $2::date AND gun >= $2::date - 7 ORDER BY urun_id, gun DESC`,
      [ids, bugun],
    )).map((s) => [Number(s.urun_id), Number(s.fiyat)]),
  );
  let yeni = 0;
  for (const u of urunler) {
    const k = firsatKontrol(gecmis.get(u.id) ?? [], bugun, u.fiyat, enAzIndirim);
    if (k.durum !== "firsat" || tekrarMi(sonBildirim.get(u.id) ?? null, u.fiyat)) continue;
    const r = await sorgu(
      `INSERT INTO firsatlar (urun_id, gun, fiyat, referans_fiyat, indirim_orani) VALUES ($1, $2::date, $3, $4, $5)
       ON CONFLICT (urun_id, gun) DO UPDATE SET fiyat=EXCLUDED.fiyat, referans_fiyat=EXCLUDED.referans_fiyat, indirim_orani=EXCLUDED.indirim_orani
       WHERE EXCLUDED.fiyat < firsatlar.fiyat RETURNING (xmax = 0) AS yeni`,
      [u.id, bugun, u.fiyat, k.referans.toFixed(2), k.indirimOrani.toFixed(4)],
    );
    if ((r[0] as { yeni?: boolean } | undefined)?.yeni) yeni++;
  }
  return yeni;
}

export type FirsatSatiri = {
  id: number; urun_id: number; baslik: string; platform: Platform; url: string; fiyat: string; referans_fiyat: string; indirim_orani: string; paylasildi: boolean; kategori: string | null;
};

export async function bugununFirsatlari(): Promise<FirsatSatiri[]> {
  return sorgu<FirsatSatiri>(
    `SELECT f.id, f.urun_id, u.baslik, u.platform, u.url, f.fiyat, f.referans_fiyat, f.indirim_orani, f.paylasildi, k.ad AS kategori
     FROM firsatlar f JOIN urunler u ON u.id = f.urun_id LEFT JOIN kategoriler k ON k.id = u.kategori_id
     WHERE f.gun = $1::date ORDER BY f.paylasildi DESC, f.indirim_orani DESC LIMIT 100`,
    [bugunIstanbul()],
  );
}

const tl = (n: number | string) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Number(n));

/** Bugünün paylaşılmamış en iyi fırsatlarını, günlük sınırı aşmadan e-postayla gönderir */
export async function firsatlariPaylas(gunlukSinir: number): Promise<string> {
  if (!epostaAnahtariVar()) return "E-posta anahtarı yok, fırsat e-postası gönderilmedi.";
  const { alicilar, gonderen } = await bildirimAyarlari();
  if (!alicilar.length) return "Alıcı yok, fırsat e-postası gönderilmedi.";
  const bugun = bugunIstanbul();
  const [{ n }] = await sorgu<{ n: string }>("SELECT count(*) AS n FROM firsatlar WHERE gun = $1::date AND paylasildi", [bugun]);
  const kalan = gunlukSinir - Number(n);
  if (kalan <= 0) return "Bugünün paylaşım sınırı dolu.";
  const secilen = (await bugununFirsatlari()).filter((f) => !f.paylasildi).slice(0, kalan);
  if (!secilen.length) return "";
  const metin = [
    `Sepetfy bugün ${secilen.length} fırsat buldu:`, "",
    ...secilen.map((f, i) =>
      `${i + 1}. ${f.baslik}\n   ${PLATFORM_ADI[f.platform]} · ${tl(f.fiyat)} (son 30 gün ortası ${tl(f.referans_fiyat)}, %${Math.round(Number(f.indirim_orani) * 100)} düşük)\n   ${f.url}`),
    "", "İndirim, Sepetfy'ın kendi kaydettiği fiyat geçmişine göre hesaplandı; mağazanın üstü çizili fiyatı kullanılmadı.",
    "Fiyatlar her an değişebilir; satın almadan önce sayfadan kontrol edin.",
  ].join("\n");
  const sonuc = await epostaGonder({ gonderen, alicilar, konu: `Sepetfy: bugünün ${secilen.length} fırsatı`, metin });
  if (!sonuc.ok) return `Fırsat e-postası gönderilemedi: ${sonuc.hata ?? ""}`;
  await sorgu("UPDATE firsatlar SET paylasildi = true WHERE id = ANY($1::bigint[])", [secilen.map((f) => f.id)]);
  return `${secilen.length} fırsat e-postayla paylaşıldı.`;
}

/** Sunucu dolmasın: eski kayıtları siler (fiyat geçmişi 1 yıl + pay tutulur) */
export async function temizlik() {
  await sorgu("DELETE FROM taramalar WHERE baslangic < now() - interval '30 days'");
  await sorgu("DELETE FROM fiyatlar WHERE zaman < now() - interval '400 days'");
  await sorgu("DELETE FROM firsatlar WHERE gun < (now() - interval '400 days')::date");
  await sorgu("DELETE FROM paylasimlar WHERE zaman < now() - interval '400 days'");
  await sorgu("DELETE FROM urunler WHERE son_gorulme < now() - interval '400 days'");
}

/** Otomatik tarama zamanı geldi mi? (günde N tarama → en az 24/N saat arayla) */
export async function otomatikZamaniGeldi(gunlukTarama: number): Promise<boolean> {
  if (gunlukTarama <= 0) return false;
  const [s] = await sorgu<{ baslangic: Date }>(
    "SELECT baslangic FROM taramalar WHERE tetikleyen = 'otomatik' AND durum <> 'hata' ORDER BY baslangic DESC LIMIT 1",
  );
  if (!s) return true;
  const aralik = (24 / gunlukTarama) * 3_600_000 - 10 * 60_000; // 10 dk tolerans
  return Date.now() - new Date(s.baslangic).getTime() >= aralik;
}

export type TaramaDurumu = {
  id: number; durum: string; baslangic: string; bitis: string | null; toplam_arama: number; cagri_sayisi: number; hata_sayisi: number;
  urun_sayisi: number; harcanan_kredi: number; firsat_sayisi: number; su_an: string | null; siteler: string[];
};

export async function sonTaramaDurumu(): Promise<TaramaDurumu | null> {
  const [t] = await sorgu<TaramaDurumu>(
    `SELECT id, durum, baslangic, bitis, toplam_arama, cagri_sayisi, hata_sayisi, urun_sayisi, harcanan_kredi, firsat_sayisi, su_an, siteler
     FROM taramalar ORDER BY baslangic DESC LIMIT 1`);
  return t ?? null;
}


export type SiteIndirimi = {
  urun_id: number; baslik: string; platform: Platform; url: string; kategori: string | null; amazon_firsati: boolean;
  fiyat: number; liste_fiyati: number; site_indirimi: number; durum: SiteIndirimDurumu;
};

export type TaramaOzet = {
  id: number; baslangic: Date; tetikleyen: string; durum: string; cagri_sayisi: number; harcanan_kredi: number;
  urun_sayisi: number; firsat_sayisi: number; notlar: string | null; indirimli: number;
};

/** Son taramalar ve her birinde eşiği geçen site indirimi sayısı */
export async function taramaListesi(esik: number, limit = 20): Promise<TaramaOzet[]> {
  return sorgu<TaramaOzet>(
    `SELECT t.id, t.baslangic, t.tetikleyen, t.durum, t.cagri_sayisi, t.harcanan_kredi, t.urun_sayisi, t.firsat_sayisi, t.notlar,
            (SELECT count(*)::int FROM fiyatlar f WHERE f.tarama_id = t.id AND f.liste_fiyati IS NOT NULL AND 1 - f.fiyat / f.liste_fiyati >= $1) AS indirimli
     FROM taramalar t ORDER BY t.baslangic DESC LIMIT $2`,
    [esik, limit],
  );
}

export async function taramaBilgisi(id: number): Promise<TaramaOzet | null> {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const [t] = await sorgu<TaramaOzet>(
    `SELECT id, baslangic, tetikleyen, durum, cagri_sayisi, harcanan_kredi, urun_sayisi, firsat_sayisi, notlar, 0 AS indirimli
     FROM taramalar WHERE id = $1`, [id]);
  return t ?? null;
}

const taramaGunu = (t: { baslangic: Date }) => bugunIstanbul(new Date(t.baslangic));

/** Bir taramada sitede indirimli görünen ürünler; kendi geçmişimizle işaretlenmiş, her siteden en fazla limit/3 */
export async function taramaSiteIndirimleri(t: TaramaOzet, esik: number, enAzIndirim: number, limit = 45): Promise<SiteIndirimi[]> {
  const satirlar = await sorgu<{ urun_id: string; baslik: string; platform: Platform; url: string; kategori: string | null; fiyat: string; liste_fiyati: string }>(
    `SELECT DISTINCT ON (f.urun_id) f.urun_id, u.baslik, u.platform, u.url, k.ad AS kategori, f.fiyat, f.liste_fiyati
     FROM fiyatlar f JOIN urunler u ON u.id = f.urun_id LEFT JOIN kategoriler k ON k.id = u.kategori_id
     WHERE f.tarama_id = $1 AND f.liste_fiyati IS NOT NULL
     ORDER BY f.urun_id, f.zaman DESC`,
    [t.id],
  );
  const adaylar = satirlar
    .map((s) => ({ ...s, urun_id: Number(s.urun_id), fiyat: Number(s.fiyat), liste_fiyati: Number(s.liste_fiyati) }))
    .map((s) => ({ ...s, site_indirimi: 1 - s.fiyat / s.liste_fiyati }))
    .filter((s) => s.site_indirimi >= esik && s.site_indirimi < 0.95)
    .sort((a, b) => b.site_indirimi - a.site_indirimi)
    .filter(((sayac: Record<string, number>) => (a: { platform: string }) =>
      (sayac[a.platform] = (sayac[a.platform] ?? 0) + 1) <= Math.ceil(limit / 3))({}))
    .slice(0, limit);
  if (!adaylar.length) return [];
  const gun = taramaGunu(t);
  const gecmis = await gunlukGecmis(adaylar.map((a) => a.urun_id));
  return adaylar.map((a) => ({
    ...a,
    amazon_firsati: a.platform === "amazon" && !a.kategori,
    durum: siteIndirimiDegerlendir(gecmis.get(a.urun_id) ?? [], gun, a.fiyat, enAzIndirim),
  }));
}

export type PlatformOzeti = { platform: Platform; urun: number; eskiFiyatli: number; esikUstu: number };

/** Bir taramada her siteden kaç ürün geldi, kaçında eski fiyat var, kaçı eşiği geçti */
export async function taramaPlatformOzeti(taramaId: number, esik: number): Promise<PlatformOzeti[]> {
  const satirlar = await sorgu<{ platform: Platform; urun: string; eski: string; esik: string }>(
    `SELECT u.platform, count(*) AS urun, count(f.liste_fiyati) AS eski,
            count(*) FILTER (WHERE f.liste_fiyati IS NOT NULL AND 1 - f.fiyat / f.liste_fiyati >= $2) AS esik
     FROM fiyatlar f JOIN urunler u ON u.id = f.urun_id WHERE f.tarama_id = $1 GROUP BY u.platform`,
    [taramaId, esik],
  );
  // Ana üç site her zaman gösterilir; diğerleri yalnızca o taramada ürün geldiyse
  return PLATFORMLAR.filter((p) => VARSAYILAN_PLATFORMLAR.includes(p) || satirlar.some((x) => x.platform === p)).map((p) => {
    const s = satirlar.find((x) => x.platform === p);
    return { platform: p, urun: Number(s?.urun ?? 0), eskiFiyatli: Number(s?.eski ?? 0), esikUstu: Number(s?.esik ?? 0) };
  });
}

/** Taramada fiyatı alınan ürünlerden o gün doğrulanmış fırsat olanlar */
export async function taramaFirsatlari(t: TaramaOzet): Promise<FirsatSatiri[]> {
  return sorgu<FirsatSatiri>(
    `SELECT f.id, f.urun_id, u.baslik, u.platform, u.url, f.fiyat, f.referans_fiyat, f.indirim_orani, f.paylasildi, k.ad AS kategori
     FROM firsatlar f JOIN urunler u ON u.id = f.urun_id LEFT JOIN kategoriler k ON k.id = u.kategori_id
     WHERE f.gun = $2::date AND f.urun_id IN (SELECT urun_id FROM fiyatlar WHERE tarama_id = $1)
     ORDER BY f.indirim_orani DESC LIMIT 100`,
    [t.id, taramaGunu(t)],
  );
}
