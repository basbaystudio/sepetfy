import { girisYapildi } from "@/lib/oturum";
import { postVerisi } from "@/lib/post";
import { postGorseli } from "@/lib/postGorseli";

export const dynamic = "force-dynamic";

/** Panelde önizleme ve indirme için post görseli (giriş gerekli) */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await girisYapildi())) return new Response("Giriş gerekli", { status: 401 });
  const v = await postVerisi(Number((await params).id));
  if (!v) return new Response("Ürün bulunamadı", { status: 404 });
  return postGorseli(v);
}
