import { ayarOku, bildirimAyarlari, SINIRLAR, taramaAyarlari } from "@/lib/ayarlar";
import { sorgu } from "@/lib/db";
import { epostaAnahtariVar } from "@/lib/eposta";
import { girisGerekli } from "@/lib/oturum";
import { ARAMA_KREDISI, kaziyiciAnahtariVar, PLATFORM_ADI, PLATFORMLAR } from "@/lib/reefapi";
import { bugununFirsatlari, bugununPlatformOzeti, bugununSiteIndirimleri, isleriPlanla, kategoriler, type Kategori } from "@/lib/tarama";
import type { SiteIndirimDurumu } from "@/lib/fiyat";
import {
  bildirimKaydetAction, cikisAction, kategoriDurumAction, siteEsikAction, kategoriKaydetAction, kategoriSilAction, kaziyiciTestAction,
  simdiTaraAction, taramaAyarKaydetAction, testEpostasiAction,
} from "./actions";
import { TaramaFormu } from "./TaramaFormu";
import { aciklama, baslik2, dugme, Durum, etiket, girdi, ikincilDugme, kart, kucukDugme, Mesaj, renk } from "./ui";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // "Şimdi tara" bu sayfanın sunucu işlevinde çalışır

const tl = (n: number | string) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Number(n));
const zaman = (t: Date | string) => new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(new Date(t));
const TARAMA_ADI: Record<number, string> = { 0: "Kapalı (sadece “Şimdi tara”)", 1: "Günde 1 kez", 2: "Günde 2 kez", 3: "Günde 3 kez", 4: "Günde 4 kez", 6: "Günde 6 kez" };
const SITE_DURUM: Record<SiteIndirimDurumu, { yazi: string; arka: string; renk: string }> = {
  dogrulandi: { yazi: "✅ Doğrulandı", arka: "#e6f7ec", renk: "#2f7a4f" },
  kucuk: { yazi: "🔸 Gerçek düşüş az", arka: "#fff4e0", renk: "#9a5b00" },
  supheli: { yazi: "⚠️ Eski fiyat şişirilmiş olabilir", arka: "#fff0f1", renk: "#b4233f" },
  dogrulanmadi: { yazi: "⏳ Henüz doğrulanmadı", arka: "#f3eef1", renk: "#8f7684" },
};
const DURUM_ADI: Record<string, string> = { tamam: "✅ Tamam", hata: "⚠️ Hata", calisiyor: "⏳ Çalışıyor", "yarida-kaldi": "⏸️ Yarıda kaldı" };

type Tarama = { id: number; baslangic: Date; tetikleyen: string; durum: string; cagri_sayisi: number; harcanan_kredi: number; urun_sayisi: number; firsat_sayisi: number; notlar: string | null };

export default async function Panel({ searchParams }: { searchParams: Promise<{ ok?: string; hata?: string }> }) {
  await girisGerekli();
  const { ok, hata } = await searchParams;
  const [ayar, tarama, liste, firsatlar, taramalar, sayac, sonKrediHam] = await Promise.all([
    bildirimAyarlari(), taramaAyarlari(), kategoriler(), bugununFirsatlari(),
    sorgu<Tarama>("SELECT * FROM taramalar ORDER BY baslangic DESC LIMIT 8"),
    sorgu<{ urun: string; fiyat: string; gun: string | null }>(
      `SELECT (SELECT count(*) FROM urunler) AS urun, (SELECT count(*) FROM fiyatlar) AS fiyat,
              (SELECT count(DISTINCT (zaman AT TIME ZONE 'Europe/Istanbul')::date) FROM fiyatlar) AS gun`),
    ayarOku("son_kredi"),
  ]);
  const anahtarVar = epostaAnahtariVar();
  const kaziyiciVar = kaziyiciAnahtariVar();
  const gonderenAdres = ayar.gonderen.match(/<([^>]+)>/)?.[1] ?? ayar.gonderen;
  const plan = isleriPlanla(liste, tarama.taramaKrediSiniri, tarama.amazonFirsatlari);
  const [siteIndirimleri, platformOzeti] = await Promise.all([
    bugununSiteIndirimleri(tarama.siteIndirimEsigi, tarama.enAzIndirim),
    bugununPlatformOzeti(tarama.siteIndirimEsigi),
  ]);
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

      {/* ---------- Sitede indirimde ---------- */}
      <section style={kart} id="indirimler">
        <h2 style={baslik2}>🏷️ Sitede indirimde olanlar</h2>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
          <span style={{ fontSize: 14, color: renk.soluk }}>En az indirim:</span>
          {[5, 10, 20, 30].map((y) => {
            const secili = Math.round(tarama.siteIndirimEsigi * 100) === y;
            return (
              <form key={y} action={siteEsikAction}>
                <input type="hidden" name="yuzde" value={y} />
                <button type="submit" style={secili ? { ...dugme, padding: "7px 16px", fontSize: 14 } : kucukDugme}>%{y}</button>
              </form>
            );
          })}
        </div>
        <p style={aciklama}>
          Bugünkü taramada sitenin kendi üstü çizili fiyatına göre en az %{Math.round(tarama.siteIndirimEsigi * 100)} indirimli görünen ürünler.
          Bu indirimi site söylüyor; biz fiyat geçmişi biriktikçe doğruluyoruz (etiketlere bak).
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 14 }}>
          {platformOzeti.map((o) => (
            <div key={o.platform} style={{ background: renk.lilaAcik, borderRadius: 14, padding: "10px 12px", fontSize: 13, lineHeight: 1.5 }}>
              <strong style={{ color: "#6d4fc2" }}>{PLATFORM_ADI[o.platform]}</strong>
              <div>{o.urun} ürün geldi</div>
              <div>{o.eskiFiyatli} tanesinde eski fiyat</div>
              <div style={{ color: o.esikUstu ? renk.pembe : renk.soluk, fontWeight: o.esikUstu ? 700 : 400 }}>{o.esikUstu} tanesi %{Math.round(tarama.siteIndirimEsigi * 100)}+</div>
            </div>
          ))}
        </div>
        {siteIndirimleri.length === 0 ? (
          <p style={{ ...aciklama, background: renk.lilaAcik, padding: 14, borderRadius: 14, margin: 0 }}>
            Bugün henüz indirimli ürün yok. “Şimdi tara”ya basınca burada görünür.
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
                  <a href={`/post/${f.urun_id}`} style={{ ...kucukDugme, display: "inline-block", marginTop: 6, textDecoration: "none" }}>🖼️ Post görseli</a>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* ---------- Fırsatlar ---------- */}
      <section style={kart}>
        <h2 style={baslik2}>💝 Doğrulanmış fırsatlar</h2>
        <p style={aciklama}>
          Fırsat = bugünkü fiyat, ürünün <strong>son 30 gündeki kendi fiyatlarının</strong> ortasından en az %{Math.round(tarama.enAzIndirim * 100)} düşük
          ve son 30 günün en düşüğü. Mağazanın üstü çizili fiyatına bakılmaz. Günde en iyi {tarama.gunlukPaylasim} tanesi paylaşılır.
        </p>
        {firsatlar.length === 0 ? (
          <p style={{ ...aciklama, background: renk.lilaAcik, padding: 14, borderRadius: 14, margin: 0 }}>
            {veriGunu < 7 ? "🌱 Henüz yeterli fiyat geçmişi yok. Birkaç gün tarama yaptıkça gerçek fırsatlar burada görünecek." : "Bugün henüz fırsat bulunmadı."}
          </p>
        ) : (
          <ol style={{ paddingLeft: 20, margin: 0 }}>
            {firsatlar.map((f, i) => (
              <li key={f.id} style={{ padding: "8px 0", opacity: i < tarama.gunlukPaylasim || f.paylasildi ? 1 : 0.55 }}>
                <a href={f.url} target="_blank" rel="noopener noreferrer" style={{ color: renk.yazi, fontWeight: 600 }}>{f.baslik}</a>
                <div style={{ fontSize: 14, color: renk.soluk, marginTop: 2 }}>
                  <span style={etiket}>{PLATFORM_ADI[f.platform]}</span>
                  {f.kategori && <span style={{ ...etiket, background: renk.lilaAcik, color: "#6d4fc2" }}>{f.kategori}</span>}
                  <strong style={{ color: renk.pembe }}>{tl(f.fiyat)}</strong> · 30 gün ortası {tl(f.referans_fiyat)} · %{Math.round(Number(f.indirim_orani) * 100)} düşük
                  {f.paylasildi && " · 📧 paylaşıldı"}
                </div>
                <a href={`/post/${f.urun_id}`} style={{ ...kucukDugme, display: "inline-block", marginTop: 6, textDecoration: "none" }}>🖼️ Post görseli</a>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* ---------- Kategoriler ---------- */}
      <section style={kart}>
        <h2 style={baslik2}>🧺 Ürün türleri (kategoriler)</h2>
        <p style={aciklama}>
          Hangi türlerin taranacağını sen seç. Her türe arama kelimeleri yaz (her satıra bir tane). Kredi: her kelime için
          Trendyol {ARAMA_KREDISI.trendyol}, Hepsiburada {ARAMA_KREDISI.hepsiburada}, Amazon {ARAMA_KREDISI.amazon} kredi.
        </p>
        {liste.map((k) => <KategoriFormu key={k.id} k={k} />)}
        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: "pointer", color: renk.pembe, fontWeight: 600 }}>➕ Yeni tür ekle</summary>
          <div style={{ marginTop: 12 }}><KategoriFormu /></div>
        </details>
      </section>

      {/* ---------- Ayarlar ---------- */}
      <section style={kart}>
        <h2 style={baslik2}>⚙️ Tarama ayarları</h2>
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
      </section>

      {/* ---------- Son taramalar ---------- */}
      <section style={kart}>
        <h2 style={baslik2}>📒 Son taramalar</h2>
        {taramalar.length === 0 ? <p style={{ ...aciklama, margin: 0 }}>Henüz tarama yapılmadı.</p> : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {taramalar.map((t) => (
              <li key={t.id} style={{ padding: "8px 0", borderBottom: `1px dashed ${renk.cizgi}`, fontSize: 14 }}>
                <strong>{zaman(t.baslangic)}</strong> · {t.tetikleyen === "panel" ? "elle" : "otomatik"} · {DURUM_ADI[t.durum] ?? t.durum}
                <div style={{ color: renk.soluk }}>{t.cagri_sayisi} arama · ~{t.harcanan_kredi} kredi · {t.urun_sayisi} ürün · {t.firsat_sayisi} fırsat</div>
                {t.notlar && <div style={{ color: "#b4233f", whiteSpace: "pre-wrap" }}>{t.notlar}</div>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ---------- E-posta ---------- */}
      <section style={kart}>
        <h2 style={baslik2}>💌 Bildirim e-postaları</h2>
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
      </section>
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
  const kredi = k ? k.aramalar.length * k.platformlar.reduce((a, p) => a + (ARAMA_KREDISI[p] ?? 0), 0) : 0;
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
        <textarea name="aramalar" rows={3} defaultValue={k?.aramalar.join("\n")} placeholder={"bluetooth kulaklık\nakıllı saat"} aria-label="Arama kelimeleri" style={girdi} />
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          {PLATFORMLAR.map((p) => (
            <label key={p} style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" name={`p_${p}`} defaultChecked={k ? k.platformlar.includes(p) : true} style={{ width: 18, height: 18, accentColor: renk.lila }} />
              {PLATFORM_ADI[p]}
            </label>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button type="submit" style={kucukDugme}>{k ? "Kelimeleri kaydet" : "Ekle"}</button>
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
