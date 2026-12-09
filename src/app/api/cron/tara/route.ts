import { timingSafeEqual } from "node:crypto";
import { taramaAyarlari } from "@/lib/ayarlar";
import { otomatikZamaniGeldi, taramaYap } from "@/lib/tarama";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Otomatik tarama için cron-job.org gibi ücretsiz bir zamanlayıcı bunu saatte bir çağırır.
 * Gerçek tarama yalnızca paneldeki "günde kaç tarama" ayarı izin verirse yapılır (0 = kapalı).
 * Koruma: "Authorization: Bearer <CRON_SECRET>" başlığı.
 */
export async function GET(req: Request) {
  const gizli = process.env.CRON_SECRET;
  if (!gizli || gizli.length < 16) return Response.json({ ok: false, hata: "CRON_SECRET tanımlı değil" }, { status: 503 });
  const gelen = Buffer.from(req.headers.get("authorization") ?? "");
  const beklenen = Buffer.from(`Bearer ${gizli}`);
  if (gelen.length !== beklenen.length || !timingSafeEqual(gelen, beklenen)) return Response.json({ ok: false }, { status: 401 });

  const ayar = await taramaAyarlari();
  if (ayar.gunlukTarama <= 0) return Response.json({ ok: true, tarandi: false, neden: "Otomatik tarama panelden kapalı." });
  if (!(await otomatikZamaniGeldi(ayar.gunlukTarama))) return Response.json({ ok: true, tarandi: false, neden: "Henüz zamanı gelmedi." });
  const s = await taramaYap("otomatik");
  return Response.json({ ok: s.tamam, tarandi: true, mesaj: s.mesaj }, { status: s.tamam ? 200 : 502 });
}
