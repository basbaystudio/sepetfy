"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ayarOku, ayarYaz, bildirimAyarlari, SINIRLAR, taramaAyarlari } from "@/lib/ayarlar";
import { sorgu } from "@/lib/db";
import { kaziyiciAnahtariVar, krediDurumu, PLATFORMLAR, ReefHatasi } from "@/lib/reefapi";
import { isleriPlanla, kategoriler, taramaYap } from "@/lib/tarama";
import { alicilariAyir, EN_FAZLA_ALICI, epostaGecerli } from "@/lib/dogrulama";
import { epostaGonder } from "@/lib/eposta";
import { cikisYap, girisDene, girisGerekli } from "@/lib/oturum";
import { postVerisi } from "@/lib/post";
import { postGorseli } from "@/lib/postGorseli";
import { telegramFotoGonder, TelegramHatasi, telegramKanali, telegramKontrol } from "@/lib/telegram";

const git = (mesaj: string, tur: "ok" | "hata") => redirect(`/?${tur}=${encodeURIComponent(mesaj.slice(0, 700))}`);

export async function girisAction(form: FormData) {
  const sonuc = await girisDene(String(form.get("sifre") ?? ""));
  if (sonuc === "tamam") redirect("/");
  redirect(`/giris?durum=${sonuc}`);
}

export async function cikisAction() {
  await cikisYap();
  redirect("/giris");
}

export async function bildirimKaydetAction(form: FormData) {
  await girisGerekli();
  const { gecerli, hatali } = alicilariAyir(String(form.get("alicilar") ?? ""));
  if (hatali.length) git(`Geçersiz adres: ${hatali.slice(0, 3).join(", ")}`, "hata");
  if (gecerli.length > EN_FAZLA_ALICI) git(`En fazla ${EN_FAZLA_ALICI} alıcı eklenebilir.`, "hata");

  const gonderenAdres = String(form.get("gonderen") ?? "").trim().toLowerCase();
  if (gonderenAdres && !epostaGecerli(gonderenAdres)) git("Gönderen adres geçersiz.", "hata");

  await ayarYaz("bildirim_alicilari", JSON.stringify(gecerli));
  if (gonderenAdres) await ayarYaz("bildirim_gonderen", `Sepetfy <${gonderenAdres}>`);
  revalidatePath("/");
  git(gecerli.length ? "Bildirim ayarları kaydedildi." : "Kaydedildi. Alıcı listesi boş: bildirim gönderilmeyecek.", "ok");
}

/** Yalnızca panelde düğmeye basılınca çalışır. Kötüye kullanıma karşı dakikada en fazla 1 test. */
export async function testEpostasiAction() {
  await girisGerekli();
  const son = Number(await ayarOku("son_test_epostasi")) || 0;
  if (Date.now() - son < 60_000) git("Lütfen 1 dakika bekleyip tekrar deneyin.", "hata");
  const { alicilar, gonderen } = await bildirimAyarlari();
  if (!alicilar.length) git("Önce en az bir alıcı adresi kaydedin.", "hata");
  await ayarYaz("son_test_epostasi", String(Date.now()));
  const sonuc = await epostaGonder({
    gonderen, alicilar,
    konu: "Sepetfy test e-postası",
    metin: "Bu bir test e-postasıdır. Sepetfy panelinden 'Test e-postası gönder' düğmesine basıldı.\nBu e-posta bir fırsat bildirimi değildir.",
  });
  if (sonuc.ok) git(`Test e-postası gönderildi: ${alicilar.join(", ")}. Gelen kutunuzu (ve spam klasörünü) kontrol edin.`, "ok");
  git(sonuc.hata ?? "Gönderilemedi.", "hata");
}

// ---------- Kategoriler, tarama ve kazıyıcı ----------

const kelimeleriAyir = (m: string) =>
  [...new Set(m.split(/[\n,;]+/).map((s) => s.trim().replace(/\s+/g, " ")).filter((s) => s.length >= 2 && s.length <= 60))];

function platformlariAl(form: FormData) {
  return PLATFORMLAR.filter((p) => form.get(`p_${p}`) === "on");
}

export async function kategoriKaydetAction(form: FormData) {
  await girisGerekli();
  const id = Number(form.get("id")) || null;
  const ad = String(form.get("ad") ?? "").trim().slice(0, 40);
  const aramalar = kelimeleriAyir(String(form.get("aramalar") ?? ""));
  const platformlar = platformlariAl(form);
  if (!ad) git("Kategori adı boş olamaz.", "hata");
  if (aramalar.length > 10) git("Bir kategoride en fazla 10 arama kelimesi olabilir.", "hata");
  if (!platformlar.length) git("En az bir pazaryeri seçin.", "hata");
  let cakisma = false;
  try {
    if (id) await sorgu("UPDATE kategoriler SET ad=$2, aramalar=$3, platformlar=$4 WHERE id=$1", [id, ad, aramalar, platformlar]);
    else await sorgu("INSERT INTO kategoriler (ad, aramalar, platformlar, aktif) VALUES ($1,$2,$3,true)", [ad, aramalar, platformlar]);
  } catch {
    cakisma = true;
  }
  if (cakisma) git("Bu adla bir kategori zaten var.", "hata");
  revalidatePath("/");
  git(`"${ad}" kaydedildi.`, "ok");
}

/** Tek dokunuşla türü taramaya ekler / çıkarır (ayrıca Kaydet gerekmez) */
export async function kategoriDurumAction(form: FormData) {
  await girisGerekli();
  const id = Number(form.get("id"));
  const aktif = form.get("aktif") === "1";
  const [k] = await sorgu<{ ad: string }>("UPDATE kategoriler SET aktif=$2 WHERE id=$1 RETURNING ad", [id, aktif]);
  revalidatePath("/");
  if (!k) git("Tür bulunamadı.", "hata");
  git(aktif ? `"${k.ad}" taramaya eklendi. Şimdi “Şimdi tara”ya basabilirsin.` : `"${k.ad}" taramadan çıkarıldı.`, "ok");
}

export async function kategoriSilAction(form: FormData) {
  await girisGerekli();
  await sorgu("DELETE FROM kategoriler WHERE id=$1", [Number(form.get("id"))]);
  revalidatePath("/");
  git("Kategori silindi.", "ok");
}

export async function taramaAyarKaydetAction(form: FormData) {
  await girisGerekli();
  const sayi = (k: string) => Number(String(form.get(k) ?? "").replace(",", "."));
  const gunlukTarama = sayi("gunlukTarama");
  const gunlukPaylasim = Math.round(sayi("gunlukPaylasim"));
  const enAzIndirim = sayi("enAzIndirim") / 100;
  const taramaKrediSiniri = Math.round(sayi("taramaKrediSiniri"));
  if (!(SINIRLAR.gunlukTarama as readonly number[]).includes(gunlukTarama)) git("Tarama sıklığı geçersiz.", "hata");
  if (!(gunlukPaylasim >= SINIRLAR.gunlukPaylasim.min && gunlukPaylasim <= SINIRLAR.gunlukPaylasim.max)) git("Günlük paylaşım 1–50 arası olmalı.", "hata");
  if (!(enAzIndirim >= SINIRLAR.enAzIndirim.min && enAzIndirim <= SINIRLAR.enAzIndirim.max)) git("En az indirim %5–%80 arası olmalı.", "hata");
  if (!(taramaKrediSiniri >= SINIRLAR.taramaKrediSiniri.min && taramaKrediSiniri <= SINIRLAR.taramaKrediSiniri.max)) git("Kredi sınırı 1–500 arası olmalı.", "hata");
  const siteIndirimEsigi = sayi("siteIndirimEsigi") / 100;
  if (!(siteIndirimEsigi >= SINIRLAR.siteIndirimEsigi.min && siteIndirimEsigi <= SINIRLAR.siteIndirimEsigi.max)) git("Site indirimi eşiği %5–%90 arası olmalı.", "hata");
  const firsatEpostasi = form.get("firsatEpostasi") === "on";
  const amazonFirsatlari = form.get("amazonFirsatlari") === "on";
  await ayarYaz("tarama_ayarlari", JSON.stringify({ gunlukTarama, gunlukPaylasim, enAzIndirim, taramaKrediSiniri, firsatEpostasi, siteIndirimEsigi, amazonFirsatlari }));
  revalidatePath("/");
  git("Tarama ayarları kaydedildi.", "ok");
}

/** Paneldeki "Şimdi tara" düğmesi. Dakikada en fazla 1 kez. */
export async function simdiTaraAction() {
  await girisGerekli();
  if (!kaziyiciAnahtariVar()) git("ReefAPI anahtarı (SCRAPPER_API_KEY) Vercel'de tanımlı değil.", "hata");
  const ta = await taramaAyarlari();
  const plan = isleriPlanla(await kategoriler(), ta.taramaKrediSiniri, ta.amazonFirsatlari);
  if (!plan.secilen.length)
    git(plan.tumKredi > 0
      ? "Kredi sınırı en ucuz aramaya bile yetmiyor. Tarama ayarlarından kredi sınırını artır."
      : "Taranacak bir şey yok. Bir türde “➕ Taramaya ekle”ye bas ya da ayarlardan Amazon Günün Fırsatları’nı aç.", "hata");
  const son = Number(await ayarOku("son_elle_tarama")) || 0;
  if (Date.now() - son < 60_000) git("Lütfen 1 dakika bekleyip tekrar deneyin.", "hata");
  await ayarYaz("son_elle_tarama", String(Date.now()));
  const s = await taramaYap("panel");
  revalidatePath("/");
  if (s.taramaId && s.tamam) redirect(`/tarama/${s.taramaId}?ok=${encodeURIComponent(s.mesaj.slice(0, 700))}`);
  git(s.mesaj, s.tamam ? "ok" : "hata");
}

/** Kredi harcamayan bağlantı testi: ReefAPI bakiyesini sorar */
export async function kaziyiciTestAction() {
  await girisGerekli();
  let mesaj: string, tur: "ok" | "hata";
  try {
    const k = await krediDurumu();
    await ayarYaz("son_kredi", JSON.stringify({ ...k, zaman: Date.now() }));
    mesaj = `ReefAPI bağlantısı çalışıyor. Kalan kredi: ${k.kalan ?? "bilinmiyor"}.`; tur = "ok";
  } catch (e) {
    mesaj = `ReefAPI bağlantısı başarısız: ${e instanceof ReefHatasi ? e.message : "bilinmeyen hata"}`; tur = "hata";
  }
  revalidatePath("/");
  git(mesaj, tur);
}


/** "Sitede indirimde" listesi için hızlı eşik seçimi (%5, %10, %20, %30) */
export async function siteEsikAction(form: FormData) {
  await girisGerekli();
  const yuzde = Number(form.get("yuzde"));
  if (![5, 10, 20, 30].includes(yuzde)) git("Geçersiz indirim eşiği.", "hata");
  const mevcut = await taramaAyarlari();
  await ayarYaz("tarama_ayarlari", JSON.stringify({ ...mevcut, siteIndirimEsigi: yuzde / 100 }));
  revalidatePath("/");
  const geri = String(form.get("geri") ?? "/");
  const hedef = /^\/tarama\/\d+$/.test(geri) ? geri : "/";
  redirect(`${hedef}?ok=` + encodeURIComponent(`Liste artık %${yuzde} ve üzeri indirimleri gösteriyor.`));
}

// ---------- Telegram ----------

/** Mesaj göndermeden Telegram bağlantısını dener */
export async function telegramTestAction() {
  await girisGerekli();
  let mesaj: string, tur: "ok" | "hata";
  try {
    const d = await telegramKontrol();
    if (d.gonderebilir) { mesaj = `Telegram hazır: ${d.bot}, “${d.kanal}” kanalına paylaşım yapabilir.`; tur = "ok"; }
    else { mesaj = `${d.bot} “${d.kanal}” kanalını görüyor ama ${d.yonetici ? "mesaj gönderme izni yok" : "yönetici değil"}. Kanal ayarlarından botu yönetici yap ve “Mesaj gönder” iznini aç.`; tur = "hata"; }
  } catch (e) {
    mesaj = e instanceof TelegramHatasi ? e.message : "Telegram denemesi başarısız oldu.";
    tur = "hata";
  }
  git(mesaj, tur);
}

/** Post görselini ve (düzenlenmiş) açıklamayı Telegram kanalına gönderir. Yalnızca düğmeye basılınca çalışır. */
export async function telegramGonderAction(form: FormData) {
  await girisGerekli();
  const id = Number(form.get("id"));
  const geri = (tur: "ok" | "hata", m: string) => redirect(`/post/${id}?${tur}=${encodeURIComponent(m.slice(0, 500))}`);
  const aciklama = String(form.get("aciklama") ?? "").replace(/\r\n/g, "\n").trim();
  const v = await postVerisi(id);
  if (!v) redirect("/?hata=" + encodeURIComponent("Ürün bulunamadı."));
  if (!aciklama) geri("hata", "Açıklama boş olamaz.");
  if (!aciklama.includes("#reklam")) geri("hata", "Açıklamada #reklam etiketi olmalı; silinmiş, geri ekleyip tekrar gönder.");
  // Aynı ürün kısa sürede iki kez gitmesin (çift dokunma vb.)
  const [son] = await sorgu<{ dk: number }>(
    "SELECT EXTRACT(EPOCH FROM now() - max(zaman)) / 60 AS dk FROM paylasimlar WHERE urun_id = $1 AND kanal = 'telegram'", [id]);
  if (son?.dk != null && Number(son.dk) < 2) geri("hata", "Bu ürün 2 dakikadan kısa süre önce gönderildi; tekrar göndermedim.");
  let sonuc: { tur: "ok" | "hata"; m: string };
  try {
    const png = await (await postGorseli(v!)).arrayBuffer();
    const mesajId = await telegramFotoGonder(png, aciklama, `sepetfy-${id}.png`);
    await sorgu("INSERT INTO paylasimlar (urun_id, kanal, mesaj_id) VALUES ($1, 'telegram', $2)", [id, mesajId]);
    await sorgu("UPDATE firsatlar SET paylasildi = true WHERE urun_id = $1 AND gun = (now() AT TIME ZONE 'Europe/Istanbul')::date", [id]);
    sonuc = { tur: "ok", m: `Telegram kanalına gönderildi (${telegramKanali()}).` };
  } catch (e) {
    sonuc = { tur: "hata", m: e instanceof TelegramHatasi ? e.message : "Gönderilemedi: görsel üretilemedi ya da beklenmeyen bir hata oldu." };
  }
  geri(sonuc.tur, sonuc.m);
}
