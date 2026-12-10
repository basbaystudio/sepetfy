import { ayarOku, bildirimAyarlari, SINIRLAR, taramaAyarlari } from "@/lib/ayarlar";
import { sorgu } from "@/lib/db";
import { epostaAnahtariVar } from "@/lib/eposta";
import { girisGerekli } from "@/lib/oturum";
import { ARAMA_KREDISI, kaziyiciAnahtariVar, PLATFORM_ADI, PLATFORMLAR, VARSAYILAN_PLATFORMLAR } from "@/lib/reefapi";
import { telegramAnahtariVar, telegramHazir, telegramKanali } from "@/lib/telegram";
import { aramaKelimeleri, isleriPlanla, kategoriler, taramaListesi, type Kategori } from "@/lib/tarama";
import {
  bildirimKaydetAction, cikisAction, kategoriDurumAction, kategoriKaydetAction, kategoriSilAction, kaziyiciTestAction,
  simdiTaraAction, taramaAyarKaydetAction, telegramTestAction, testEpostasiAction,
} from "./actions";
import { TaramaFormu } from "./TaramaFormu";
import { aciklama, baslik2, dugme, Durum, etiket, girdi, ikincilDugme, kart, kucukDugme, Mesaj, renk } from "./ui";

export const dynamic = "force-dynamic";

const katlanir: React.CSSProperties = { cursor: "pointer", color: "#4a3441" };
export const maxDuration = 60; // "Şimdi tara" bu sayfanın sunucu işlevinde çalışır

const zaman = (t: Date | string) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(new Date(t));
const TARAMA_ADI: Record<number, string> = { 0: "Kapalı (sadece “Şimdi tara”)", 1: "Günde 1 kez", 2: "Günde 2 kez", 3: "Günde 3 kez", 4: "Günde 4 kez", 6: "Günde 6 kez" };
const DURUM_ADI: Record<string, string> = { tamam: "✅ Tamam", hata: "⚠️ Hata", calisiyor: "⏳ Çalışıyor", "yarida-kaldi": "⏸️ Yarıda kaldı" };


export default async function Panel({ searchParams }: { searchParams: Promise<{ ok?: string; hata?: string }> }) {
  await girisGerekli();
  const { ok, hata } = await searchParams;
  const [ayar, tarama, liste, sayac, sonKrediHam] = await Promise.all([
    bildirimAyarlari(), taramaAyarlari(), kategoriler(),
    sorgu<{ urun: string; fiyat: string; gun: string | null }>(
      `SELECT (SELECT count(*) FROM urunler) AS urun, (SELECT count(*) FROM fiyatlar) AS fiyat,
              (SELECT count(DISTINCT (zaman AT TIME ZONE 'Europe/Istanbul')::date) FROM fiyatlar) AS gun`),
    ayarOku("son_kredi"),
  ]);
  const anahtarVar = epostaAnahtariVar();
  const kaziyiciVar = kaziyiciAnahtariVar();
  const gonderenAdres = ayar.gonderen.match(/<([^>]+)>/)?.[1] ?? ayar.gonderen;
  const plan = isleriPlanla(liste, tarama.taramaKrediSiniri, tarama.amazonFirsatlari);
  const taramalar = await taramaListesi(tarama.siteIndirimEsigi, 15);
  const sonKredi = sonKrediHam ? (JSON.parse(sonKrediHam) as { kalan: number | null; zaman: number }) : null;
  const veriGunu = Number(sayac[0]?.gun ?? 0);
  const aylikTahmin = plan.tahminiKredi * Math.max(tarama.gunlukTarama, 0) * 30;

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "28px 16px 60px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 28, margin: 0, color: renk.pembe }}>🛍️ Sepetfy</h1>
          <p style={{ margin: "2px 0 0", color: renk.soluk, fontSize: 14 }}>Gerçek fırsatları birlikte yakalayalım 💖</p>
        </div>
        <form action={cikisAction}><button type="submit" style={kucukDugme}>Çıkış</button></form>
      </header>
      <Mesaj ok={ok} hata={hata} />

      {/* ---------- Tarama ---------- */}
      <section style={{ ...kart, background: "linear-gradient(135deg, #fff 0%, #fff0f6 100%)" }}>
        <h2 style={baslik2}>✨ Tarama</h2>
        <p style={aciklama}>
          Seçtiğin türlerdeki arama kelimeleri, seçtiğin pazaryerlerinde ilk sayfadan taranır (Trendyol: en çok satanlar, Hepsiburada: en çok indirimliler, Amazon: popüler){tarama.amazonFirsatlari ? " + Amazon Günün Fırsatları" : ""}; tüm site taranmaz.
          Bu tarama yaklaşık <strong>{plan.tahminiKredi} kredi</strong> harcar
          ({plan.secilen.length} arama{plan.atlanan ? `, kredi sınırı yüzünden ${plan.atlanan} arama atlanır` : ""}).
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <TaramaFormu action={simdiTaraAction} />
          <form action={kaziyiciTestAction}>
            <button type="submit" style={ikincilDugme}>Bağlantıyı test et (kredi harcamaz)</button>
          </form>
        </div>
        {!plan.secilen.length && (
          <p style={{ ...aciklama, marginTop: 12, background: renk.pembeAcik, color: "#b8336a", padding: 12, borderRadius: 14 }}>
            👉 Şu an taranacak tür yok. Aşağıdaki <strong>Ürün türleri</strong> bölümünde bir türün <strong>“➕ Taramaya ekle”</strong> düğmesine bas.
          </p>
        )}
        <ul style={{ listStyle: "none", padding: 0, margin: "14px 0 0" }}>
          <Durum ad="ReefAPI anahtarı" tamam={kaziyiciVar} aciklama={kaziyiciVar ? "Tanımlı (değeri gizli)" : "Vercel'de SCRAPPER_API_KEY yok"} />
          <Durum ad="Kalan kredi" tamam={sonKredi?.kalan != null}
            aciklama={sonKredi ? `${sonKredi.kalan ?? "bilinmiyor"} (son kontrol ${zaman(new Date(sonKredi.zaman))})` : "Henüz kontrol edilmedi — “Bağlantıyı test et”e bas"} />
          <Durum ad="Otomatik tarama" tamam={tarama.gunlukTarama > 0}
            aciklama={tarama.gunlukTarama > 0
              ? `${TARAMA_ADI[tarama.gunlukTarama]} · aylık ~${aylikTahmin} kredi${process.env.CRON_SECRET ? "" : " · zamanlayıcı henüz kurulmadı"}`
              : "Kapalı. Sadece “Şimdi tara” ile taranır."} />
          <Durum ad="Fiyat geçmişi" tamam={veriGunu >= 7}
            aciklama={`${sayac[0]?.urun ?? 0} ürün, ${sayac[0]?.fiyat ?? 0} fiyat kaydı, ${veriGunu} farklı gün${veriGunu < 7 ? " — fırsat hesabı için en az 7 günlük geçmiş gerekiyor" : ""}`} />
        </ul>
      </section>

      {/* ---------- Taramalar ---------- */}
      <section style={kart}>
        <h2 style={baslik2}>📅 Taramalar</h2>
        <p style={aciklama}>Bir taramaya dokun, o taramada bulunan indirimli ürünler ve fırsatlar açılsın.</p>
        {taramalar.length === 0 ? <p style={{ ...aciklama, margin: 0 }}>Henüz tarama yapılmadı.</p> : (
          <div style={{ display: "grid", gap: 10 }}>
            {taramalar.map((t) => (
              <a key={t.id} href={`/tarama/${t.id}`} style={{ display: "block", textDecoration: "none", color: renk.yazi,
                background: renk.lilaAcik, border: "1px solid #ddd2ff", borderRadius: 16, padding: "12px 16px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
                  <strong>📅 {zaman(t.baslangic)} taraması</strong>
                  <span style={{ color: "#6d4fc2", fontWeight: 700, whiteSpace: "nowrap" }}>Ürünleri gör →</span>
                </div>
                <div style={{ fontSize: 14, color: renk.soluk, marginTop: 4 }}>
                  {DURUM_ADI[t.durum] ?? t.durum} · {t.tetikleyen === "panel" ? "elle" : "otomatik"} · {t.urun_sayisi} ürün ·{" "}
                  <strong style={{ color: t.indirimli ? renk.pembe : renk.soluk }}>{t.indirimli} indirimli</strong>
                  {t.firsat_sayisi ? ` · ${t.firsat_sayisi} doğrulanmış fırsat` : ""} · ~{t.harcanan_kredi} kredi
                </div>
              </a>
            ))}
          </div>
        )}
      </section>

      {/* ---------- Kategoriler ---------- */}
      <details style={kart}>
        <summary style={katlanir}><span style={{ fontSize: 19, fontWeight: 700 }}>🧺 Ürün türleri</span><span style={{ display: "block", fontSize: 13, color: renk.soluk, fontWeight: 400, margin: "2px 0 0 18px" }}>{liste.filter((k) => k.aktif).length ? `${liste.filter((k) => k.aktif).map((k) => k.ad).join(", ")} taranıyor` : "Taranan tür yok"}</span></summary>
        <div style={{ marginTop: 14 }}>
        <p style={aciklama}>
          Hangi türlerin taranacağını sen seç. Her türe arama kelimeleri yaz (her satıra bir tane); boş bırakırsan türün adıyla (ör. “Teknoloji”) genel arama yapılır. Kredi: her kelime için
          {" "}{PLATFORMLAR.map((p) => `${PLATFORM_ADI[p]} ${ARAMA_KREDISI[p]}`).join(", ")} kredi. Seçtiğin site arttıkça kredi de artar.
        </p>
        {liste.map((k) => <KategoriFormu key={k.id} k={k} />)}
        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: "pointer", color: renk.pembe, fontWeight: 600 }}>➕ Yeni tür ekle</summary>
          <div style={{ marginTop: 12 }}><KategoriFormu /></div>
        </details>
        </div>
      </details>

      {/* ---------- Ayarlar ---------- */}
      <details style={kart}>
        <summary style={katlanir}><span style={{ fontSize: 19, fontWeight: 700 }}>⚙️ Tarama ayarları</span><span style={{ display: "block", fontSize: 13, color: renk.soluk, fontWeight: 400, margin: "2px 0 0 18px" }}>{`${TARAMA_ADI[tarama.gunlukTarama]} · eşik %${Math.round(tarama.siteIndirimEsigi * 100)} · en fazla ${tarama.taramaKrediSiniri} kredi`}</span></summary>
        <div style={{ marginTop: 14 }}>
        <form action={taramaAyarKaydetAction} style={{ display: "grid", gap: 14 }}>
          <Alan ad="gunlukTarama" baslik="Otomatik tarama sıklığı">
            <select id="gunlukTarama" name="gunlukTarama" defaultValue={tarama.gunlukTarama} style={girdi}>
              {SINIRLAR.gunlukTarama.map((n) => <option key={n} value={n}>{TARAMA_ADI[n]}</option>)}
            </select>
          </Alan>
          <Alan ad="gunlukPaylasim" baslik="Günde kaç fırsat paylaşılsın?">
            <input id="gunlukPaylasim" name="gunlukPaylasim" type="number" min={1} max={50} defaultValue={tarama.gunlukPaylasim} style={girdi} />
          </Alan>
          <Alan ad="enAzIndirim" baslik="Fırsat sayılması için en az indirim (%)">
            <input id="enAzIndirim" name="enAzIndirim" type="number" min={5} max={80} defaultValue={Math.round(tarama.enAzIndirim * 100)} style={girdi} />
          </Alan>
          <Alan ad="taramaKrediSiniri" baslik="Bir taramada en fazla kaç kredi harcansın?">
            <input id="taramaKrediSiniri" name="taramaKrediSiniri" type="number" min={1} max={500} defaultValue={tarama.taramaKrediSiniri} style={girdi} />
          </Alan>
          <Alan ad="siteIndirimEsigi" baslik="“Sitede indirimde” listesi için en az site indirimi (%)">
            <input id="siteIndirimEsigi" name="siteIndirimEsigi" type="number" min={5} max={90} defaultValue={Math.round(tarama.siteIndirimEsigi * 100)} style={girdi} />
          </Alan>
          <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input type="checkbox" name="amazonFirsatlari" defaultChecked={tarama.amazonFirsatlari} style={{ width: 20, height: 20, accentColor: renk.pembe }} />
            <span>Her taramada Amazon TR “Günün Fırsatları”nı da getir <span style={{ color: renk.soluk, fontSize: 14 }}>(1 kredi, tüm kategoriler)</span></span>
          </label>
          <label style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input type="checkbox" name="firsatEpostasi" defaultChecked={tarama.firsatEpostasi} style={{ width: 20, height: 20, accentColor: renk.pembe }} />
            <span>Bulunan fırsatları e-postayla gönder <span style={{ color: renk.soluk, fontSize: 14 }}>(kapalıyken sadece burada görünür)</span></span>
          </label>
          <div><button type="submit" style={dugme}>Kaydet</button></div>
        </form>
        </div>
      </details>

      {/* ---------- E-posta ---------- */}
      <details style={kart}>
        <summary style={katlanir}><span style={{ fontSize: 19, fontWeight: 700 }}>💌 Bildirim e-postaları</span><span style={{ display: "block", fontSize: 13, color: renk.soluk, fontWeight: 400, margin: "2px 0 0 18px" }}>{ayar.alicilar.length ? `${ayar.alicilar.length} alıcı` : "Alıcı yok"}</span></summary>
        <div style={{ marginTop: 14 }}>
        <form action={bildirimKaydetAction}>
          <label htmlFor="alicilar" style={{ display: "block", marginBottom: 6 }}><strong>Bildirimler hangi e-postalara gelsin?</strong></label>
          <p style={aciklama}>Her satıra bir adres yaz (en fazla 10).</p>
          <textarea id="alicilar" name="alicilar" rows={3} defaultValue={ayar.alicilar.join("\n")} placeholder="ornek@gmail.com" style={girdi} />
          <label htmlFor="gonderen" style={{ display: "block", margin: "16px 0 6px" }}><strong>Gönderen adres</strong></label>
          <p style={aciklama}>Bu adresin alan adı Resend'de doğrulanmış olmalı (dijispark.com doğrulandı).</p>
          <input id="gonderen" name="gonderen" type="email" defaultValue={gonderenAdres} style={girdi} />
          <button type="submit" style={{ ...dugme, marginTop: 16 }}>Kaydet</button>
        </form>
        <form action={testEpostasiAction} style={{ marginTop: 14 }}>
          <button type="submit" style={ikincilDugme}>Test e-postası gönder</button>
        </form>
        <ul style={{ listStyle: "none", padding: 0, margin: "14px 0 0" }}>
          <Durum ad="Veritabanı" tamam aciklama="Bağlı" />
          <Durum ad="E-posta anahtarı (Resend)" tamam={anahtarVar} aciklama={anahtarVar ? "Tanımlı (değeri gizli)" : "Tanımlı değil"} />
          <Durum ad="Alıcı" tamam={ayar.alicilar.length > 0} aciklama={ayar.alicilar.length ? `${ayar.alicilar.length} adres` : "Henüz eklenmedi"} />
        </ul>
        </div>
      </details>

      {/* ---------- Telegram ---------- */}
      <details style={kart}>
        <summary style={katlanir}><span style={{ fontSize: 19, fontWeight: 700 }}>📤 Telegram kanalı</span><span style={{ display: "block", fontSize: 13, color: renk.soluk, fontWeight: 400, margin: "2px 0 0 18px" }}>{telegramHazir() ? `Bağlı: ${telegramKanali()}` : "Henüz kurulmadı"}</span></summary>
        <div style={{ marginTop: 14 }}>
        <p style={aciklama}>
          Kurulunca her ürünün “🖼️ Post görseli” sayfasında <strong>📤 Telegram'a gönder</strong> düğmesi çıkar. Sen basmadıkça hiçbir şey paylaşılmaz.
        </p>
        <ol style={{ ...aciklama, paddingLeft: 20, lineHeight: 1.7 }}>
          <li>Telegram'da yeni bir <strong>herkese açık kanal</strong> aç ve kanal adresini (ör. <code>@sepetfy</code>) not et.</li>
          <li>Telegram'da <strong>@BotFather</strong>'ı aç, <code>/newbot</code> yaz; bota bir ad ve sonu <code>bot</code> ile biten bir kullanıcı adı ver. Sana bir <strong>bot anahtarı</strong> (token) verecek. Bu anahtarı kimseyle paylaşma, sohbete de yazma.</li>
          <li>Kanal ayarları → Yöneticiler → <strong>Yönetici ekle</strong> → botunu seç; “Mesaj gönder” izni açık olsun.</li>
          <li>Vercel'de sepetfy projesi → Settings → Environment Variables bölümüne iki değer ekle (Production):
            <br /><code>TELEGRAM_BOT_TOKEN</code> = bot anahtarı (Sensitive işaretle)
            <br /><code>TELEGRAM_KANAL</code> = kanal adresi (ör. <code>@sepetfy</code>)</li>
          <li>Vercel'de son yayını yeniden başlat (Redeploy), sonra aşağıdaki düğmeyle dene. Deneme kanala mesaj göndermez.</li>
        </ol>
        <form action={telegramTestAction}>
          <button type="submit" style={ikincilDugme}>Telegram bağlantısını test et (mesaj göndermez)</button>
        </form>
        <ul style={{ listStyle: "none", padding: 0, margin: "14px 0 0" }}>
          <Durum ad="Bot anahtarı" tamam={telegramAnahtariVar()} aciklama={telegramAnahtariVar() ? "Tanımlı (değeri gizli)" : "Vercel'de TELEGRAM_BOT_TOKEN yok ya da biçimi yanlış"} />
          <Durum ad="Kanal" tamam={Boolean(telegramKanali())} aciklama={telegramKanali() ?? "Vercel'de TELEGRAM_KANAL yok ya da biçimi yanlış (ör. @sepetfy)"} />
        </ul>
        </div>
      </details>
    </main>
  );
}

function Alan({ ad, baslik, children }: { ad: string; baslik: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={ad} style={{ display: "block", marginBottom: 6, fontWeight: 600 }}>{baslik}</label>
      {children}
    </div>
  );
}

function KategoriFormu({ k }: { k?: Kategori }) {
  const kredi = k ? aramaKelimeleri(k).length * k.platformlar.reduce((a, p) => a + (ARAMA_KREDISI[p] ?? 0), 0) : 0;
  return (
    <div style={{ border: `${k?.aktif ? 2 : 1}px solid ${k?.aktif ? renk.pembe : renk.cizgi}`, borderRadius: 18, padding: 16, marginBottom: 12, background: k?.aktif ? "#fff" : "#fffafc" }}>
      {k && (
        <form action={kategoriDurumAction} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
          <input type="hidden" name="id" value={k.id} />
          <input type="hidden" name="aktif" value={k.aktif ? "0" : "1"} />
          <span style={{ fontWeight: 700, fontSize: 17 }}>{k.ad}</span>
          <span style={k.aktif ? { ...etiket, background: "#e6f7ec", color: "#2f7a4f", margin: 0 } : { ...etiket, background: "#f3eef1", color: renk.soluk, margin: 0 }}>
            {k.aktif ? "✅ Taranıyor" : "Taranmıyor"}
          </span>
          <button type="submit" style={k.aktif ? kucukDugme : { ...dugme, padding: "7px 16px", fontSize: 14 }}>
            {k.aktif ? "Taramadan çıkar" : "➕ Taramaya ekle"}
          </button>
        </form>
      )}
      <form action={kategoriKaydetAction} style={{ display: "grid", gap: 10 }}>
        {k && <input type="hidden" name="id" value={k.id} />}
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <input name="ad" defaultValue={k?.ad} placeholder="Tür adı (ör. Kozmetik)" aria-label="Tür adı" required style={{ ...girdi, flex: "1 1 200px", fontWeight: 600 }} />
        </div>
        <textarea name="aramalar" rows={3} defaultValue={k?.aramalar.join("\n")} placeholder={"Boş bırakırsan türün adıyla genel arama yapılır.\nYa da kelime yaz: bluetooth kulaklık"} aria-label="Arama kelimeleri" style={girdi} />
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          {PLATFORMLAR.map((p) => (
            <label key={p} style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" name={`p_${p}`} defaultChecked={k ? k.platformlar.includes(p) : VARSAYILAN_PLATFORMLAR.includes(p)} style={{ width: 18, height: 18, accentColor: renk.lila }} />
              {PLATFORM_ADI[p]}
            </label>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button type="submit" style={kucukDugme}>{k ? "Kelimeleri ve siteleri kaydet" : "Ekle"}</button>
          {k && <span style={{ color: renk.soluk, fontSize: 13 }}>Tarama başına ~{kredi} kredi</span>}
        </div>
      </form>
      {k && (
        <form action={kategoriSilAction} style={{ marginTop: 8 }}>
          <input type="hidden" name="id" value={k.id} />
          <button type="submit" style={{ background: "none", border: 0, color: "#b4233f", cursor: "pointer", padding: 0, fontSize: 13, fontFamily: "inherit" }}>Bu türü sil</button>
        </form>
      )}
    </div>
  );
}
