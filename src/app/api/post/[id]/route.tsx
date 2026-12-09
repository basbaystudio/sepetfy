import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { girisYapildi } from "@/lib/oturum";
import { postVerisi } from "@/lib/post";
import { PLATFORM_ADI } from "@/lib/reefapi";

export const dynamic = "force-dynamic";

/** Yazı tipinde ₺ işareti yok; "1.499,90 TL" biçimi */
const tl = (n: number) =>
  new Intl.NumberFormat("tr-TR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n) + " TL";

const yaziTipleri = (async () => {
  const oku = (d: string) => readFile(join(process.cwd(), "assets/fonts", d));
  const [l7, e7, l9, e9] = await Promise.all([
    oku("nunito-latin-700-normal.woff"), oku("nunito-latin-ext-700-normal.woff"),
    oku("nunito-latin-900-normal.woff"), oku("nunito-latin-ext-900-normal.woff"),
  ]);
  return [
    { name: "Nunito", data: l7, weight: 700 as const, style: "normal" as const },
    { name: "Nunito", data: e7, weight: 700 as const, style: "normal" as const },
    { name: "Nunito", data: l9, weight: 900 as const, style: "normal" as const },
    { name: "Nunito", data: e9, weight: 900 as const, style: "normal" as const },
  ];
})();

/** Ürün fotoğrafını sunucuda indirip görsele gömer; olmazsa fotoğrafsız devam eder */
async function fotograf(url: string | null): Promise<string | null> {
  if (!url || !/^https:\/\//.test(url)) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const tur = r.headers.get("content-type") ?? "";
    if (!r.ok || !/^image\/(jpeg|png|webp|gif)/.test(tur)) return null;
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > 4_000_000) return null;
    return `data:${tur.split(";")[0]};base64,${b.toString("base64")}`;
  } catch { return null; }
}

/** 1080×1920 (9:16) hikâye/Reels post görseli. Her istekte anlık üretilir, hiçbir yere kaydedilmez. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await girisYapildi())) return new Response("Giriş gerekli", { status: 401 });
  const v = await postVerisi(Number((await params).id));
  if (!v) return new Response("Ürün bulunamadı", { status: 404 });
  const foto = await fotograf(v.gorsel);
  const baslik = v.baslik.length > 80 ? v.baslik.slice(0, 77) + "…" : v.baslik;
  // Eski fiyat: sitenin üstü çizili fiyatı; yoksa (doğrulanmış fırsatta) son 30 günün ortası
  const eski = v.listeFiyati ?? v.dogrulanmis?.referans ?? null;
  const eskiEtiket = v.listeFiyati ? "Eski fiyat" : "30 gün ortalaması";
  // Rozetteki oran her zaman görseldeki iki fiyattan hesaplanır, tutarsızlık olmaz
  const oran = eski && eski > v.fiyat ? 1 - v.fiyat / eski : null;
  const platform = PLATFORM_ADI[v.platform].toLocaleUpperCase("tr-TR");
  const SARI = "#ffd84d", PEMBE = "#ff4fa3", MOR = "#5b21b6";

  // Konfeti noktaları (sabit desen)
  const konfeti: [number, number, number, string][] = [
    [60, 120, 26, SARI], [980, 90, 34, PEMBE], [900, 330, 18, "#ffffff"], [120, 420, 20, PEMBE], [1010, 760, 24, SARI],
    [40, 900, 30, "#ffffff"], [990, 1180, 20, "#ffffff"], [70, 1320, 24, SARI], [1000, 1500, 30, PEMBE], [140, 1700, 18, "#ffffff"],
    [880, 1780, 22, SARI], [520, 60, 14, "#ffffff"], [300, 250, 16, SARI], [780, 210, 14, PEMBE],
  ];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", fontFamily: "Nunito",
        position: "relative", overflow: "hidden", color: "#fff",
        background: "linear-gradient(160deg, #3b0a7a 0%, #6d28d9 45%, #a855f7 100%)" }}>
        {/* çapraz ışık şeritleri */}
        <div style={{ position: "absolute", top: -400, left: -300, width: 1700, height: 2800, display: "flex",
          backgroundImage: "repeating-linear-gradient(135deg, rgba(255,255,255,0.07) 0px, rgba(255,255,255,0.07) 60px, transparent 60px, transparent 140px)" }} />
        {konfeti.map(([x, y, r, c], i) => (
          <div key={i} style={{ position: "absolute", left: x, top: y, width: r, height: r, borderRadius: i % 3 === 0 ? 4 : 999,
            background: c, opacity: 0.9, transform: `rotate(${i * 25}deg)`, display: "flex" }} />
        ))}

        <div style={{ display: "flex", marginTop: 80, fontSize: 40, fontWeight: 900, letterSpacing: 10, opacity: 0.95 }}>SEPETFY</div>
        <div style={{ display: "flex", marginTop: 20, background: SARI, color: MOR, fontSize: 96, fontWeight: 900, padding: "10px 50px",
          borderRadius: 24, transform: "rotate(-4deg)", boxShadow: "0 14px 0 rgba(0,0,0,0.18)" }}>SÜPER İNDİRİM</div>

        <div style={{ display: "flex", marginTop: 70, width: 840, height: 840, borderRadius: 60, background: "#fff", position: "relative",
          alignItems: "center", justifyContent: "center", boxShadow: "0 30px 80px rgba(20,0,60,0.45)", border: `10px solid ${SARI}` }}>
          {foto
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={foto} width={720} height={720} style={{ objectFit: "contain" }} alt="" />
            : <div style={{ display: "flex", fontSize: 54, color: "#b9a4d6" }}>fotoğraf yok</div>}
        </div>
        {oran ? (
          <div style={{ position: "absolute", top: 470, right: 50, width: 280, height: 280, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ position: "absolute", width: 230, height: 230, background: PEMBE, borderRadius: 30, display: "flex" }} />
            <div style={{ position: "absolute", width: 230, height: 230, background: PEMBE, borderRadius: 30, transform: "rotate(45deg)", display: "flex" }} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", transform: "rotate(12deg)" }}>
              <div style={{ display: "flex", fontSize: 92, fontWeight: 900, lineHeight: 1 }}>%{Math.round(oran * 100)}</div>
              <div style={{ display: "flex", fontSize: 34, fontWeight: 900 }}>İNDİRİM</div>
            </div>
          </div>
        ) : null}

        <div style={{ display: "flex", marginTop: 46, fontSize: 44, fontWeight: 700, textAlign: "center", lineHeight: 1.25, maxWidth: 940,
          justifyContent: "center", textShadow: "0 3px 10px rgba(0,0,0,0.25)" }}>{baslik}</div>

        <div style={{ display: "flex", marginTop: 44, alignItems: "center", gap: 36, background: "rgba(255,255,255,0.14)",
          border: "3px solid rgba(255,255,255,0.35)", borderRadius: 40, padding: "26px 44px" }}>
          {eski ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ display: "flex", fontSize: 30, opacity: 0.85 }}>{eskiEtiket}</div>
              <div style={{ display: "flex", fontSize: 62, fontWeight: 700, textDecoration: "line-through", opacity: 0.8 }}>{tl(eski)}</div>
            </div>
          ) : null}
          {eski ? <div style={{ display: "flex", fontSize: 70, fontWeight: 900, color: SARI }}>→</div> : null}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ display: "flex", fontSize: 30, color: SARI }}>Yeni fiyat</div>
            <div style={{ display: "flex", fontSize: 104, fontWeight: 900, color: SARI, lineHeight: 1.05 }}>{tl(v.fiyat)}</div>
          </div>
        </div>

        <div style={{ display: "flex", position: "absolute", bottom: 90, background: "#fff", color: MOR, borderRadius: 999,
          padding: "20px 60px", fontSize: 50, fontWeight: 900, letterSpacing: 2, boxShadow: "0 12px 0 rgba(0,0,0,0.18)" }}>
          {platform}
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts: await yaziTipleri, headers: { "cache-control": "private, no-store" } },
  );
}
