/** Sepetfy panel görünümü: yumuşak pembe–lila tonlar, yuvarlak köşeler */
export const renk = {
  zemin: "#fff6f9",
  kart: "#ffffff",
  cizgi: "#fbd5e5",
  pembe: "#e8508b",
  pembeAcik: "#fde4ef",
  lila: "#a78bfa",
  lilaAcik: "#f1ecff",
  yazi: "#4a3441",
  soluk: "#8f7684",
};

export const kart: React.CSSProperties = {
  background: renk.kart, border: `1px solid ${renk.cizgi}`, borderRadius: 22, padding: 22, marginBottom: 18,
  boxShadow: "0 6px 20px rgba(232, 80, 139, 0.08)",
};
export const baslik2: React.CSSProperties = { fontSize: 19, marginTop: 0, marginBottom: 12, color: renk.yazi };
export const aciklama: React.CSSProperties = { margin: "0 0 10px", color: renk.soluk, fontSize: 14, lineHeight: 1.5 };
export const girdi: React.CSSProperties = {
  width: "100%", boxSizing: "border-box", padding: "11px 14px", border: `1.5px solid ${renk.cizgi}`, borderRadius: 14,
  fontSize: 16, fontFamily: "inherit", background: "#fffafc", color: renk.yazi, outlineColor: renk.pembe,
};
export const dugme: React.CSSProperties = {
  padding: "11px 20px", border: 0, borderRadius: 999, background: `linear-gradient(135deg, ${renk.pembe}, #f472b6)`,
  color: "#fff", fontSize: 15, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", boxShadow: "0 4px 12px rgba(232, 80, 139, 0.25)",
};
export const ikincilDugme: React.CSSProperties = {
  ...dugme, background: renk.lilaAcik, color: "#6d4fc2", boxShadow: "none", border: `1px solid #ddd2ff`,
};
export const kucukDugme: React.CSSProperties = { ...ikincilDugme, padding: "7px 14px", fontSize: 14 };
export const etiket: React.CSSProperties = {
  display: "inline-block", padding: "3px 10px", borderRadius: 999, background: renk.pembeAcik, color: "#b8336a", fontSize: 13, marginRight: 6, marginBottom: 4,
};

export function Mesaj({ ok, hata }: { ok?: string; hata?: string }) {
  if (!ok && !hata) return null;
  const r = ok
    ? { background: "#eefbf3", color: "#2f7a4f", border: "1px solid #c6ecd5" }
    : { background: "#fff0f1", color: "#b4233f", border: "1px solid #ffd0d8" };
  return <p role="status" style={{ ...r, padding: "12px 16px", borderRadius: 16, lineHeight: 1.5 }}>{ok ? "🌸 " : "🙈 "}{ok ?? hata}</p>;
}

export function Durum({ ad, tamam, aciklama: a }: { ad: string; tamam: boolean; aciklama: string }) {
  return (
    <li style={{ display: "flex", gap: 10, padding: "7px 0", alignItems: "baseline" }}>
      <span aria-hidden>{tamam ? "💚" : "🤍"}</span>
      <span><strong>{ad}:</strong> <span style={{ color: renk.soluk }}>{a}</span></span>
    </li>
  );
}
