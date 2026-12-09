"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ayarOku, ayarYaz, bildirimAyarlari } from "@/lib/ayarlar";
import { alicilariAyir, EN_FAZLA_ALICI, epostaGecerli } from "@/lib/dogrulama";
import { epostaGonder } from "@/lib/eposta";
import { cikisYap, girisDene, girisGerekli } from "@/lib/oturum";

const git = (mesaj: string, tur: "ok" | "hata") => redirect(`/?${tur}=${encodeURIComponent(mesaj)}`);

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
