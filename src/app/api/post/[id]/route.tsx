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
  // Tam Nunito (Türkçe harflerin hepsi dahil), parça dosya değil
  const oku = (d: string) => readFile(join(process.cwd(), "assets/fonts", d));
  const [kalin, siyah] = await Promise.all([oku("Nunito_700Bold.ttf"), oku("Nunito_900Black.ttf")]);
  return [
    { name: "Nunito", data: kalin, weight: 700 as const, style: "normal" as const },
    { name: "Nunito", data: siyah, weight: 900 as const, style: "normal" as const },
  ];
})();

/** Metin uzunluğuna göre yazı boyutu: uzun fiyat/başlık taşmasın */
const boyut = (metin: string, enBuyuk: number, sigacakKarakter: number) =>
  Math.max(Math.round(enBuyuk * 0.5), Math.min(enBuyuk, Math.floor((enBuyuk * sigacakKarakter) / Math.max(metin.length, 1))));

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

  const yeniYazi = tl(v.fiyat);
  const eskiYazi = eski ? tl(eski) : null;
  const yeniBoyut = boyut(yeniYazi, 120, 11);   // ~11 karakter 120px'te sığar
  const eskiBoyut = eskiYazi ? boyut(eskiYazi, 64, 16) : 0;
  const baslikBoyut = baslik.length > 60 ? 38 : 44;

  return new ImageResponse(
    (
      <div style={{ width: 1080, height: 1920, display: "flex", flexDirection: "column", alignItems: "center", fontFamily: "Nunito",
        position: "relative", overflow: "hidden", color: "#fff",
        background: "linear-gradient(160deg, #3b0a7a 0%, #6d28d9 45%, #a855f7 100%)" }}>
        <div style={{ position: "absolute", top: -400, left: -300, width: 1700, height: 2800, display: "flex",
          backgroundImage: "repeating-linear-gradient(135deg, rgba(255,255,255,0.07) 0px, rgba(255,255,255,0.07) 60px, transparent 60px, transparent 140px)" }} />
        {konfeti.map(([x, y, r, c], i) => (
          <div key={i} style={{ position: "absolute", left: x, top: y, width: r, height: r, borderRadius: i % 3 === 0 ? 4 : 999,
            background: c, opacity: 0.9, transform: `rotate(${i * 25}deg)`, display: "flex" }} />
        ))}

        {/* Reklam etiketi: her zaman görünür, sol üst */}
        <div style={{ display: "flex", position: "absolute", top: 36, left: 36, background: "#fff", color: MOR, borderRadius: 999,
          padding: "8px 30px 12px", fontSize: 40, fontWeight: 900, lineHeight: 1.2, boxShadow: "0 8px 0 rgba(0,0,0,0.18)" }}>#reklam</div>

        {/* Üst: marka + bant (0–330) */}
        <div style={{ display: "flex", marginTop: 70, fontSize: 40, fontWeight: 900, letterSpacing: 10 }}>SEPETFY</div>
        <div style={{ display: "flex", marginTop: 22, background: SARI, color: MOR, fontSize: 92, fontWeight: 900, padding: "6px 48px 14px",
          borderRadius: 24, transform: "rotate(-3deg)", boxShadow: "0 12px 0 rgba(0,0,0,0.18)", lineHeight: 1.2 }}>SÜPER İNDİRİM</div>

        {/* Ürün kartı (380–1140) */}
        <div style={{ display: "flex", position: "absolute", top: 380, left: 160, width: 760, height: 760, borderRadius: 56, background: "#fff",
          alignItems: "center", justifyContent: "center", boxShadow: "0 30px 80px rgba(20,0,60,0.45)", border: `10px solid ${SARI}` }}>
          {foto
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={foto} width={640} height={640} style={{ objectFit: "contain" }} alt="" />
            : <div style={{ display: "flex", fontSize: 50, color: "#b9a4d6" }}>fotoğraf yok</div>}
        </div>
        {oran ? (
          <div style={{ position: "absolute", top: 320, left: 760, width: 270, height: 270, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ position: "absolute", left: 25, top: 25, width: 220, height: 220, background: PEMBE, borderRadius: 28, display: "flex" }} />
            <div style={{ position: "absolute", left: 25, top: 25, width: 220, height: 220, background: PEMBE, borderRadius: 28, transform: "rotate(45deg)", display: "flex" }} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", transform: "rotate(10deg)" }}>
              <div style={{ display: "flex", fontSize: 84, fontWeight: 900, lineHeight: 1.1 }}>%{Math.round(oran * 100)}</div>
              <div style={{ display: "flex", fontSize: 32, fontWeight: 900, lineHeight: 1.2 }}>İNDİRİM</div>
            </div>
          </div>
        ) : null}

        {/* Başlık (1170–1300) */}
        <div style={{ display: "flex", position: "absolute", top: 1170, left: 80, width: 920, height: 130, alignItems: "center", justifyContent: "center",
          textAlign: "center", fontSize: baslikBoyut, fontWeight: 700, lineHeight: 1.3, textShadow: "0 3px 10px rgba(0,0,0,0.25)" }}>{baslik}</div>

        {/* Fiyatlar alt alta (1320–1680) */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "absolute", top: 1325, left: 90, width: 900,
          background: "rgba(255,255,255,0.14)", border: "3px solid rgba(255,255,255,0.35)", borderRadius: 44, padding: "24px 30px 30px" }}>
          {eskiYazi ? (
            <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
              <div style={{ display: "flex", fontSize: 32, opacity: 0.85 }}>{eskiEtiket}:</div>
              <div style={{ display: "flex", fontSize: eskiBoyut, fontWeight: 700, opacity: 0.85, textDecoration: "line-through", lineHeight: 1.3 }}>{eskiYazi}</div>
            </div>
          ) : null}
          <div style={{ display: "flex", fontSize: 34, color: SARI, marginTop: eskiYazi ? 6 : 0 }}>Yeni fiyat</div>
          <div style={{ display: "flex", fontSize: yeniBoyut, fontWeight: 900, color: SARI, lineHeight: 1.3, paddingBottom: 6 }}>{yeniYazi}</div>
        </div>

        {/* Platform (1740–1840) */}
        <div style={{ display: "flex", position: "absolute", top: 1740, background: "#fff", color: MOR, borderRadius: 999,
          padding: "14px 60px 20px", fontSize: 50, fontWeight: 900, letterSpacing: 2, lineHeight: 1.2, boxShadow: "0 12px 0 rgba(0,0,0,0.18)" }}>
          {platform}
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts: await yaziTipleri, headers: { "cache-control": "private, no-store" } },
  );
}
