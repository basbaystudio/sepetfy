import "server-only";
import { sorgu } from "./db";

export const VARSAYILAN_GONDEREN = "Sepetfy <sepetfy@dijispark.com>";

export type BildirimAyarlari = { alicilar: string[]; gonderen: string };

export async function bildirimAyarlari(): Promise<BildirimAyarlari> {
  const satirlar = await sorgu<{ anahtar: string; deger: string }>(
    "SELECT anahtar, deger FROM ayarlar WHERE anahtar = ANY($1)", [["bildirim_alicilari", "bildirim_gonderen"]],
  );
  const al = (k: string) => satirlar.find((s) => s.anahtar === k)?.deger;
  const alicilar = al("bildirim_alicilari");
  return {
    alicilar: alicilar ? (JSON.parse(alicilar) as string[]) : [],
    gonderen: al("bildirim_gonderen") || VARSAYILAN_GONDEREN,
  };
}

export async function ayarYaz(anahtar: string, deger: string): Promise<void> {
  await sorgu(
    `INSERT INTO ayarlar (anahtar, deger) VALUES ($1, $2)
     ON CONFLICT (anahtar) DO UPDATE SET deger = EXCLUDED.deger, guncellendi = now()`,
    [anahtar, deger],
  );
}

export async function ayarOku(anahtar: string): Promise<string | undefined> {
  const [s] = await sorgu<{ deger: string }>("SELECT deger FROM ayarlar WHERE anahtar = $1", [anahtar]);
  return s?.deger;
}

/** Panelden değiştirilebilen tarama ayarları */
export type TaramaAyarlari = {
  /** Günde kaç otomatik tarama (0 = otomatik kapalı, yalnızca paneldeki "Şimdi tara") */
  gunlukTarama: number;
  /** Günde en fazla kaç fırsat paylaşılsın */
  gunlukPaylasim: number;
  /** Fırsat sayılması için 30 günlük medyana göre en az indirim (0.15 = %15) */
  enAzIndirim: number;
  /** Bir taramada harcanabilecek en fazla kredi */
  taramaKrediSiniri: number;
  /** Bulunan fırsatlar e-postayla gönderilsin mi (varsayılan kapalı) */
  firsatEpostasi: boolean;
  /** "Sitede indirimde" listesine girmek için sitenin gösterdiği en az indirim (0.2 = %20) */
  siteIndirimEsigi: number;
  /** Her taramada Amazon TR "Günün Fırsatları" da çekilsin mi (1 kredi) */
  amazonFirsatlari: boolean;
};

export const VARSAYILAN_TARAMA: TaramaAyarlari = {
  gunlukTarama: 0, gunlukPaylasim: 5, enAzIndirim: 0.15, taramaKrediSiniri: 40, firsatEpostasi: false,
  siteIndirimEsigi: 0.2, amazonFirsatlari: true,
};

export const SINIRLAR = {
  gunlukTarama: [0, 1, 2, 3, 4, 6],
  gunlukPaylasim: { min: 1, max: 50 },
  enAzIndirim: { min: 0.05, max: 0.8 },
  taramaKrediSiniri: { min: 1, max: 500 },
  siteIndirimEsigi: { min: 0.05, max: 0.9 },
} as const;

export async function taramaAyarlari(): Promise<TaramaAyarlari> {
  const ham = await ayarOku("tarama_ayarlari");
  if (!ham) return { ...VARSAYILAN_TARAMA };
  try { return { ...VARSAYILAN_TARAMA, ...(JSON.parse(ham) as Partial<TaramaAyarlari>) }; }
  catch { return { ...VARSAYILAN_TARAMA }; }
}
