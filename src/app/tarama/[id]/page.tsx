import { notFound } from "next/navigation";
import { taramaAyarlari } from "@/lib/ayarlar";
import type { SiteIndirimDurumu } from "@/lib/fiyat";
import { girisGerekli } from "@/lib/oturum";
import { PLATFORM_ADI } from "@/lib/reefapi";
import { taramaBilgisi, taramaFirsatlari, taramaPlatformOzeti, taramaSiteIndirimleri } from "@/lib/tarama";
import { siteEsikAction } from "../../actions";
import { aciklama, baslik2, dugme, etiket, kart, kucukDugme, Mesaj, renk } from "../../ui";

export const dynamic = "force-dynamic";

const tl = (n: number | string) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Number(n));
const zaman = (t: Date | string) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(new Date(t));
const SITE_DURUM: Record<SiteIndirimDurumu, { yazi: string; arka: string; renk: string }> = {
  dogrulandi: { yazi: "✅ Doğrulandı", arka: "#e6f7ec", renk: "#2f7a4f" },
  kucuk: { yazi: "🔸 Gerçek düşüş az", arka: "#fff4e0", renk: "#9a5b00" },
  supheli: { yazi: "⚠️ Eski fiyat şişirilmiş olabilir", arka: "#fff0f1", renk: "#b4233f" },
  dogrulanmadi: { yazi: "⏳ Henüz doğrulanmadı", arka: "#f3eef1", renk: "#8f7684" },
};
const postDugmesi = (id: number) => (
  <a href={`/post/${id}`} style={{ ...kucukDugme, display: "inline-block", marginTop: 6, textDecoration: "none" }}>🖼️ Post görseli</a>
);

/** Tek bir taramanın sonuçları */
export default async function TaramaSayfasi({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; hata?: string }>;
}) {
  await girisGerekli();
  const id = Number((await params).id);
  const { ok, hata } = await searchParams;
  const t = await taramaBilgisi(id);
  if (!t) notFound();
  const ayar = await taramaAyarlari();
  const [siteIndirimleri, ozet, firsatlar] = await Promise.all([
    taramaSiteIndirimleri(t, ayar.siteIndirimEsigi, ayar.enAzIndirim),
    taramaPlatformOzeti(t.id, ayar.siteIndirimEsigi),
    taramaFirsatlari(t),
  ]);
  const esik = Math.round(ayar.siteIndirimEsigi * 100);
  const eskiTarama = ozet.every((o) => o.urun === 0) && t.urun_sayisi > 0;

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "24px 16px 60px" }}>
      <a href="/" style={{ ...kucukDugme, textDecoration: "none", display: "inline-block", marginBottom: 14 }}>← Panele dön</a>
      <h1 style={{ fontSize: 24, margin: "0 0 4px", color: renk.pembe }}>📅 {zaman(t.baslangic)} taraması</h1>
      <p style={{ ...aciklama, marginBottom: 16 }}>
        {t.urun_sayisi} ürün · {t.cagri_sayisi} arama · ~{t.harcanan_kredi} kredi · {t.tetikleyen === "panel" ? "elle başlatıldı" : "otomatik"}
      </p>
      <Mesaj ok={ok} hata={hata} />
      {t.notlar && <p style={{ ...aciklama, color: "#b4233f", whiteSpace: "pre-wrap", background: "#fff0f1", padding: 12, borderRadius: 14 }}>{t.notlar}</p>}

      {/* ---------- Sitede indirimde ---------- */}
      <section style={kart}>
        <h2 style={baslik2}>🏷️ Sitede indirimde olanlar</h2>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
          <span style={{ fontSize: 14, color: renk.soluk }}>En az indirim:</span>
          {[5, 10, 20, 30].map((y) => (
            <form key={y} action={siteEsikAction}>
              <input type="hidden" name="yuzde" value={y} />
              <input type="hidden" name="geri" value={`/tarama/${t.id}`} />
              <button type="submit" style={esik === y ? { ...dugme, padding: "7px 16px", fontSize: 14 } : kucukDugme}>%{y}</button>
            </form>
          ))}
        </div>
        <p style={aciklama}>Sitenin kendi üstü çizili fiyatına göre en az %{esik} indirimli görünenler. Etiketler, kendi fiyat geçmişimize göre doğrulamayı gösterir.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 14 }}>
          {ozet.map((o) => (
            <div key={o.platform} style={{ background: renk.lilaAcik, borderRadius: 14, padding: "10px 12px", fontSize: 13, lineHeight: 1.5 }}>
              <strong style={{ color: "#6d4fc2" }}>{PLATFORM_ADI[o.platform]}</strong>
              <div>{o.urun} ürün geldi</div>
              <div>{o.eskiFiyatli} tanesinde eski fiyat</div>
              <div style={{ color: o.esikUstu ? renk.pembe : renk.soluk, fontWeight: o.esikUstu ? 700 : 400 }}>{o.esikUstu} tanesi %{esik}+</div>
            </div>
          ))}
        </div>
        {siteIndirimleri.length === 0 ? (
          <p style={{ ...aciklama, background: renk.lilaAcik, padding: 14, borderRadius: 14, margin: 0 }}>
            {eskiTarama
              ? "Bu tarama, ürünleri taramaya göre ayırma özelliğinden önce yapıldı; ürün listesi yeni taramalarda görünür."
              : `Bu taramada %${esik} ve üzeri indirimli ürün yok. Daha düşük bir eşik seçebilirsin.`}
          </p>
        ) : (
          <ol style={{ paddingLeft: 20, margin: 0 }}>
            {siteIndirimleri.map((f) => {
              const d = SITE_DURUM[f.durum];
              return (
                <li key={f.urun_id} style={{ padding: "8px 0", borderBottom: `1px dashed ${renk.cizgi}` }}>
                  <a href={f.url} target="_blank" rel="noopener noreferrer" style={{ color: renk.yazi, fontWeight: 600 }}>{f.baslik}</a>
                  <div style={{ fontSize: 14, color: renk.soluk, marginTop: 4 }}>
                    <span style={etiket}>{PLATFORM_ADI[f.platform]}</span>
                    {f.kategori && <span style={{ ...etiket, background: renk.lilaAcik, color: "#6d4fc2" }}>{f.kategori}</span>}
                    {f.amazon_firsati && <span style={{ ...etiket, background: "#fff4e0", color: "#9a5b00" }}>Günün Fırsatı</span>}
                    <span style={{ ...etiket, background: d.arka, color: d.renk }}>{d.yazi}</span>
                  </div>
                  <div style={{ fontSize: 14, marginTop: 2 }}>
                    <strong style={{ color: renk.pembe }}>{tl(f.fiyat)}</strong>{" "}
                    <span style={{ textDecoration: "line-through", color: renk.soluk }}>{tl(f.liste_fiyati)}</span>{" "}
                    · site indirimi %{Math.round(f.site_indirimi * 100)}
                  </div>
                  {postDugmesi(f.urun_id)}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* ---------- Doğrulanmış fırsatlar ---------- */}
      <section style={kart}>
        <h2 style={baslik2}>💝 Doğrulanmış fırsatlar</h2>
        <p style={aciklama}>
          Kendi fiyat geçmişimize göre gerçekten ucuzlayanlar: son 30 günün ortasından en az %{Math.round(ayar.enAzIndirim * 100)} düşük
          ve son 30 günün en düşüğü. En az 7 günlük geçmiş gerekir.
        </p>
        {firsatlar.length === 0 ? (
          <p style={{ ...aciklama, background: renk.lilaAcik, padding: 14, borderRadius: 14, margin: 0 }}>Bu taramada doğrulanmış fırsat yok.</p>
        ) : (
          <ol style={{ paddingLeft: 20, margin: 0 }}>
            {firsatlar.map((f) => (
              <li key={f.id} style={{ padding: "8px 0", borderBottom: `1px dashed ${renk.cizgi}` }}>
                <a href={f.url} target="_blank" rel="noopener noreferrer" style={{ color: renk.yazi, fontWeight: 600 }}>{f.baslik}</a>
                <div style={{ fontSize: 14, color: renk.soluk, marginTop: 2 }}>
                  <span style={etiket}>{PLATFORM_ADI[f.platform]}</span>
                  {f.kategori && <span style={{ ...etiket, background: renk.lilaAcik, color: "#6d4fc2" }}>{f.kategori}</span>}
                  <strong style={{ color: renk.pembe }}>{tl(f.fiyat)}</strong> · 30 gün ortası {tl(f.referans_fiyat)} · %{Math.round(Number(f.indirim_orani) * 100)} düşük
                  {f.paylasildi && " · 📧 paylaşıldı"}
                </div>
                {postDugmesi(f.urun_id)}
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
