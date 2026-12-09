import { redirect } from "next/navigation";
import { girisAction } from "../actions";
import { girisYapildi, KILIT_DAKIKA, sifreTanimli } from "@/lib/oturum";
import { veritabaniCalisiyor } from "@/lib/db";
import { dugme, girdi, kart, Mesaj } from "../ui";

export const dynamic = "force-dynamic";

const MESAJLAR: Record<string, string> = {
  hatali: "Şifre hatalı.",
  kilitli: `Çok fazla hatalı deneme. ${KILIT_DAKIKA} dakika sonra tekrar deneyin.`,
  "sifre-yok": "Panel şifresi henüz tanımlanmamış.",
};

export default async function Giris({ searchParams }: { searchParams: Promise<{ durum?: string }> }) {
  if (await girisYapildi()) redirect("/");
  const { durum } = await searchParams;
  const sifreVar = sifreTanimli();
  const dbVar = await veritabaniCalisiyor();
  return (
    <main style={{ maxWidth: 420, margin: "0 auto", padding: "64px 16px" }}>
      <div style={{ textAlign: "center", marginBottom: 20 }}>
        <div style={{ fontSize: 44 }} aria-hidden>🛍️</div>
        <h1 style={{ fontSize: 28, margin: "8px 0 4px", color: "#e8508b" }}>Sepetfy</h1>
        <p style={{ margin: 0, color: "#8f7684" }}>Fırsat avcısı panelin 💖</p>
      </div>
      <Mesaj hata={durum ? MESAJLAR[durum] : undefined} />
      {!sifreVar || !dbVar ? (
        <div style={kart}>
          <p style={{ marginTop: 0 }}><strong>Panel henüz hazır değil.</strong></p>
          <ul style={{ paddingLeft: 18 }}>
            {!sifreVar && <li>Vercel → sepetfy → Settings → Environment Variables bölümüne <code>PANEL_SIFRESI</code> (en az 8 karakter, Sensitive) eklenmeli.</li>}
            {!dbVar && <li>Vercel → sepetfy → Storage bölümünden ücretsiz veritabanı bağlanmalı.</li>}
          </ul>
          <p style={{ marginBottom: 0, color: "#8f7684" }}>Ekledikten sonra projeyi yeniden yayınlayın (Redeploy).</p>
        </div>
      ) : (
        <form action={girisAction} style={kart}>
          <label htmlFor="sifre" style={{ display: "block", marginBottom: 8 }}>Şifre</label>
          <input id="sifre" name="sifre" type="password" required autoComplete="current-password" style={girdi} />
          <button type="submit" style={{ ...dugme, marginTop: 12, width: "100%" }}>Giriş yap</button>
        </form>
      )}
    </main>
  );
}
