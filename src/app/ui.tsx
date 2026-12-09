export const kart: React.CSSProperties = { background: "#fff", border: "1px solid #e7e5e4", borderRadius: 12, padding: 20, marginBottom: 16 };
export const girdi: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "10px 12px", border: "1px solid #d6d3d1", borderRadius: 8, fontSize: 16, fontFamily: "inherit" };
export const dugme: React.CSSProperties = { padding: "10px 16px", border: 0, borderRadius: 8, background: "#1c1917", color: "#fff", fontSize: 15, cursor: "pointer" };
export const ikincilDugme: React.CSSProperties = { ...dugme, background: "#fff", color: "#1c1917", border: "1px solid #d6d3d1" };

export function Mesaj({ ok, hata }: { ok?: string; hata?: string }) {
  if (!ok && !hata) return null;
  const renk = ok ? { background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0" } : { background: "#fef2f2", color: "#991b1b", border: "1px solid #fecaca" };
  return <p role="status" style={{ ...renk, padding: 12, borderRadius: 8 }}>{ok ?? hata}</p>;
}

export function Durum({ ad, tamam, aciklama }: { ad: string; tamam: boolean; aciklama: string }) {
  return (
    <li style={{ display: "flex", gap: 8, padding: "6px 0" }}>
      <span aria-hidden>{tamam ? "✅" : "❌"}</span>
      <span><strong>{ad}:</strong> {aciklama}</span>
    </li>
  );
}
