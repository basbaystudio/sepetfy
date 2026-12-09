import { bildirimAyarlari } from "@/lib/ayarlar";
import { epostaAnahtariVar } from "@/lib/eposta";
import { girisGerekli } from "@/lib/oturum";
import { bildirimKaydetAction, cikisAction, testEpostasiAction } from "./actions";
import { dugme, Durum, girdi, ikincilDugme, kart, Mesaj } from "./ui";

export const dynamic = "force-dynamic";

export default async function Panel({ searchParams }: { searchParams: Promise<{ ok?: string; hata?: string }> }) {
  await girisGerekli();
  const { ok, hata } = await searchParams;
  const ayar = await bildirimAyarlari();
  const anahtarVar = epostaAnahtariVar();
  const gonderenAdres = ayar.gonderen.match(/<([^>]+)>/)?.[1] ?? ayar.gonderen;

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "32px 16px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h1 style={{ fontSize: 24, margin: 0 }}>Sepetfy Paneli</h1>
        <form action={cikisAction}><button type="submit" style={ikincilDugme}>Çıkış</button></form>
      </header>
      <Mesaj ok={ok} hata={hata} />

      <section style={kart}>
        <h2 style={{ fontSize: 18, marginTop: 0 }}>Sistem durumu</h2>
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          <Durum ad="Veritabanı" tamam aciklama="Bağlı" />
          <Durum ad="E-posta anahtarı (Resend)" tamam={anahtarVar} aciklama={anahtarVar ? "Tanımlı (değeri gizli)" : "Tanımlı değil"} />
          <Durum ad="Alıcı adres" tamam={ayar.alicilar.length > 0} aciklama={ayar.alicilar.length ? `${ayar.alicilar.length} adres` : "Henüz eklenmedi"} />
          <Durum ad="Pazaryeri verisi" tamam={false} aciklama="Henüz bağlı değil. Fırsat bildirimi gönderilmez." />
        </ul>
      </section>

      <section style={kart}>
        <h2 style={{ fontSize: 18, marginTop: 0 }}>Bildirim ayarları</h2>
        <form action={bildirimKaydetAction}>
          <label htmlFor="alicilar" style={{ display: "block", marginBottom: 6 }}><strong>Bildirimler hangi e-postalara gelsin?</strong></label>
          <p style={{ margin: "0 0 8px", color: "#57534e", fontSize: 14 }}>Her satıra bir adres yazın (en fazla 10).</p>
          <textarea id="alicilar" name="alicilar" rows={4} defaultValue={ayar.alicilar.join("\n")} placeholder="ornek@gmail.com" style={girdi} />

          <label htmlFor="gonderen" style={{ display: "block", margin: "16px 0 6px" }}><strong>Gönderen adres</strong></label>
          <p style={{ margin: "0 0 8px", color: "#57534e", fontSize: 14 }}>Bu adresin alan adı Resend'de doğrulanmış olmalı.</p>
          <input id="gonderen" name="gonderen" type="email" defaultValue={gonderenAdres} style={girdi} />

          <button type="submit" style={{ ...dugme, marginTop: 16 }}>Kaydet</button>
        </form>
      </section>

      <section style={kart}>
        <h2 style={{ fontSize: 18, marginTop: 0 }}>Test e-postası</h2>
        <p style={{ color: "#57534e", fontSize: 14 }}>Kayıtlı alıcılara tek bir test e-postası gider. Yalnızca bu düğmeye bastığınızda gönderilir.</p>
        <form action={testEpostasiAction}>
          <button type="submit" style={ikincilDugme} disabled={!anahtarVar || ayar.alicilar.length === 0}>Test e-postası gönder</button>
        </form>
      </section>
    </main>
  );
}
