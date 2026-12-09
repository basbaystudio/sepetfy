"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { dugme, renk } from "./ui";

type Durum = {
  durum: string; toplam_arama: number; cagri_sayisi: number; hata_sayisi: number; urun_sayisi: number;
  harcanan_kredi: number; su_an: string | null; siteler: string[];
};
const SITE: Record<string, string> = { trendyol: "Trendyol", hepsiburada: "Hepsiburada", amazon: "Amazon TR" };

/** "Şimdi tara" düğmesi + tarama sürerken ekranın üstünde canlı ilerleme çubuğu */
export function TaramaFormu({ action }: { action: () => Promise<void> }) {
  return (
    <form action={action}>
      <Dugme />
      <Ilerleme />
    </form>
  );
}

function Dugme() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} style={{ ...dugme, opacity: pending ? 0.7 : 1, cursor: pending ? "wait" : "pointer" }}>
      {pending ? "⏳ Taranıyor…" : "🔎 Şimdi tara"}
    </button>
  );
}

function Ilerleme() {
  const { pending } = useFormStatus();
  const [d, setD] = useState<Durum | null>(null);
  const [calisiyor, setCalisiyor] = useState(false);

  useEffect(() => {
    let iptal = false;
    let zamanlayici: ReturnType<typeof setTimeout>;
    const sor = async () => {
      try {
        const r = await fetch("/api/tarama/durum", { cache: "no-store" });
        const j = await r.json();
        if (iptal) return;
        const t: Durum | null = j.tarama ?? null;
        setD(t);
        const suruyor = t?.durum === "calisiyor";
        setCalisiyor(suruyor);
        if (pending || suruyor) zamanlayici = setTimeout(sor, 1200);
      } catch {
        if (!iptal && pending) zamanlayici = setTimeout(sor, 2000);
      }
    };
    sor();
    return () => { iptal = true; clearTimeout(zamanlayici); };
  }, [pending]);

  if (!pending && !calisiyor) return null;
  const aktif = d?.durum === "calisiyor" ? d : null;
  const toplam = aktif?.toplam_arama ?? 0;
  const yapilan = (aktif?.cagri_sayisi ?? 0) + (aktif?.hata_sayisi ?? 0);
  const yuzde = toplam ? Math.min(100, Math.round((yapilan / toplam) * 100)) : 0;

  return (
    <div role="status" aria-live="polite" style={{
      position: "fixed", top: 0, left: 0, right: 0, zIndex: 50, background: "#fff", borderBottom: `2px solid ${renk.cizgi}`,
      boxShadow: "0 6px 20px rgba(232, 80, 139, 0.15)", padding: "12px 16px 14px",
    }}>
      <style>{`@keyframes sepetfy-kay { from { background-position: 0 0 } to { background-position: 40px 0 } }`}</style>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, color: renk.pembe, marginBottom: 8 }}>
          <span>🛍️ Taranıyor…</span>
          <span>{toplam ? `%${yuzde}` : "başlıyor"}</span>
        </div>
        <div style={{ height: 12, borderRadius: 999, background: renk.pembeAcik, overflow: "hidden" }}>
          <div style={{
            height: "100%", width: toplam ? `${Math.max(yuzde, 4)}%` : "100%", borderRadius: 999, transition: "width .5s ease",
            backgroundImage: `repeating-linear-gradient(45deg, ${renk.pembe} 0 10px, #f472b6 10px 20px)`, backgroundSize: "40px 100%",
            animation: "sepetfy-kay 1s linear infinite", opacity: toplam ? 1 : 0.5,
          }} />
        </div>
        <div style={{ fontSize: 14, color: renk.yazi, marginTop: 8, lineHeight: 1.5 }}>
          {aktif ? (
            <>
              <div><strong>{yapilan}/{toplam}</strong> arama · <strong>{aktif.urun_sayisi}</strong> ürün bulundu · ~{aktif.harcanan_kredi} kredi{aktif.hata_sayisi ? ` · ${aktif.hata_sayisi} hata` : ""}</div>
              <div style={{ color: renk.soluk }}>
                Taranan siteler: {aktif.siteler.length ? aktif.siteler.map((s) => `✓ ${SITE[s] ?? s}`).join("  ") : "henüz yok"}
              </div>
              {aktif.su_an && <div style={{ color: renk.soluk }}>Şu an: {aktif.su_an}</div>}
            </>
          ) : <div style={{ color: renk.soluk }}>Tarama hazırlanıyor…</div>}
        </div>
      </div>
    </div>
  );
}
