import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sorgu } from "./db";

const CEREZ = "sepetfy_oturum";
const SURE_SN = 7 * 24 * 60 * 60;
export const KILIT_DENEME = 5;
export const KILIT_DAKIKA = 15;

function sifre(): string | undefined {
  const s = process.env.PANEL_SIFRESI;
  return s && s.length >= 8 ? s : undefined;
}

export function sifreTanimli(): boolean { return Boolean(sifre()); }

function imza(sifreDegeri: string, bitis: number): string {
  return createHmac("sha256", sifreDegeri).update(`sepetfy-oturum:${bitis}`).digest("base64url");
}

function esit(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function girisYapildi(): Promise<boolean> {
  const s = sifre();
  if (!s) return false;
  const deger = (await cookies()).get(CEREZ)?.value;
  if (!deger) return false;
  const [bitisStr, imzaDegeri] = deger.split(".");
  const bitis = Number(bitisStr);
  if (!Number.isFinite(bitis) || bitis < Date.now() / 1000 || !imzaDegeri) return false;
  return esit(imzaDegeri, imza(s, bitis));
}

export async function girisGerekli(): Promise<void> {
  if (!(await girisYapildi())) redirect("/giris");
}

/** Son KILIT_DAKIKA içinde KILIT_DENEME hatalı deneme varsa giriş kilitlenir */
export async function girisKilitli(): Promise<boolean> {
  const [r] = await sorgu<{ n: number }>(
    `SELECT count(*)::int AS n FROM giris_denemeleri
     WHERE NOT basarili AND zaman > now() - make_interval(mins => $1)`, [KILIT_DAKIKA],
  );
  return (r?.n ?? 0) >= KILIT_DENEME;
}

export type GirisSonucu = "tamam" | "hatali" | "kilitli" | "sifre-yok";

export async function girisDene(girilen: string): Promise<GirisSonucu> {
  const s = sifre();
  if (!s) return "sifre-yok";
  if (await girisKilitli()) return "kilitli";
  const dogru = esit(girilen, s);
  await sorgu("INSERT INTO giris_denemeleri (basarili) VALUES ($1)", [dogru]);
  await sorgu("DELETE FROM giris_denemeleri WHERE zaman < now() - interval '2 days'");
  if (!dogru) return "hatali";
  const bitis = Math.floor(Date.now() / 1000) + SURE_SN;
  (await cookies()).set(CEREZ, `${bitis}.${imza(s, bitis)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: SURE_SN, path: "/",
  });
  return "tamam";
}

export async function cikisYap(): Promise<void> {
  (await cookies()).delete(CEREZ);
}
