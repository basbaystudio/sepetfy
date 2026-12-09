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
