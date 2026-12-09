import { girisYapildi } from "@/lib/oturum";
import { sonTaramaDurumu } from "@/lib/tarama";

export const dynamic = "force-dynamic";

/** Paneldeki ilerleme çubuğu için son taramanın durumu (yalnızca giriş yapmış kullanıcı) */
export async function GET() {
  if (!(await girisYapildi())) return Response.json({ ok: false }, { status: 401 });
  return Response.json({ ok: true, tarama: await sonTaramaDurumu() }, { headers: { "cache-control": "no-store" } });
}
