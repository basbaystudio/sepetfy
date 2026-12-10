import "server-only";

/**
 * Telegram kanalına paylaşım (Telegram Bot API, ücretsiz).
 * Bot anahtarı Vercel'de TELEGRAM_BOT_TOKEN, kanal TELEGRAM_KANAL (@kanaladi ya da -100… kimliği).
 * Anahtar hiçbir zaman ekrana, hata mesajına ya da kayda yazılmaz.
 */
const TABAN = (() => {
  // Yalnızca yerel testte sahte sunucuya yönlendirmek için
  const t = process.env.TELEGRAM_TEST_TABAN;
  return t && /^http:\/\/127\.0\.0\.1:\d+$/.test(t) ? t : "https://api.telegram.org";
})();

/** Fotoğraf açıklaması için Telegram sınırı */
export const TELEGRAM_ACIKLAMA_SINIRI = 1024;

const anahtar = () => {
  const t = process.env.TELEGRAM_BOT_TOKEN?.trim();
  return t && /^\d{5,}:[A-Za-z0-9_-]{30,}$/.test(t) ? t : undefined;
};
export const telegramKanali = () => {
  const k = process.env.TELEGRAM_KANAL?.trim();
  return k && (/^@[A-Za-z][A-Za-z0-9_]{3,}$/.test(k) || /^-100\d{5,}$/.test(k)) ? k : undefined;
};
export const telegramAnahtariVar = () => Boolean(anahtar());
export const telegramHazir = () => Boolean(anahtar() && telegramKanali());

export class TelegramHatasi extends Error {}

/** Telegram'ın İngilizce hata açıklamasını Türkçe ve anlaşılır hale getirir */
function hataCevir(kod: number, aciklama: string): string {
  const a = aciklama.toLowerCase();
  if (kod === 401) return "Bot anahtarı geçersiz. Vercel'deki TELEGRAM_BOT_TOKEN değerini kontrol et.";
  if (a.includes("chat not found")) return "Kanal bulunamadı. TELEGRAM_KANAL doğru mu (@kanaladi) ve bot kanala eklendi mi?";
  if (a.includes("not enough rights") || a.includes("not a member") || a.includes("need administrator") || kod === 403)
    return "Bot kanalda yönetici değil ya da mesaj gönderme izni yok. Kanal ayarlarından botu yönetici yap ve “Mesaj gönder” iznini aç.";
  if (a.includes("caption is too long")) return `Açıklama çok uzun (Telegram sınırı ${TELEGRAM_ACIKLAMA_SINIRI} karakter).`;
  if (kod === 429) return "Telegram çok sık gönderim yapıldığını söyledi; biraz bekleyip tekrar dene.";
  return `Telegram hatası (${kod}).`;
}

async function cagir<T>(yontem: string, govde: FormData | Record<string, unknown>): Promise<T> {
  const a = anahtar();
  if (!a) throw new TelegramHatasi("Telegram bot anahtarı tanımlı değil (Vercel'de TELEGRAM_BOT_TOKEN).");
  let yanit: Response;
  try {
    yanit = await fetch(`${TABAN}/bot${a}/${yontem}`, {
      method: "POST",
      ...(govde instanceof FormData
        ? { body: govde }
        : { body: JSON.stringify(govde), headers: { "content-type": "application/json" } }),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    // Ağ hatasının ayrıntısı adresi (yani anahtarı) içerebilir; dışarı verilmez
    throw new TelegramHatasi("Telegram'a ulaşılamadı. Biraz sonra tekrar dene.");
  }
  let json: { ok?: boolean; result?: T; error_code?: number; description?: string };
  try { json = await yanit.json(); } catch { throw new TelegramHatasi(`Telegram beklenmeyen yanıt verdi (HTTP ${yanit.status}).`); }
  if (!json.ok) throw new TelegramHatasi(hataCevir(json.error_code ?? yanit.status, json.description ?? ""));
  return json.result as T;
}

export type TelegramDurumu = { bot: string; kanal: string; yonetici: boolean; gonderebilir: boolean };

/** Mesaj göndermeden bağlantıyı dener: bot geçerli mi, kanal var mı, bot yönetici mi */
export async function telegramKontrol(): Promise<TelegramDurumu> {
  const kanal = telegramKanali();
  if (!kanal) throw new TelegramHatasi("Telegram kanalı tanımlı değil ya da biçimi yanlış (Vercel'de TELEGRAM_KANAL, ör. @sepetfy).");
  const ben = await cagir<{ id: number; username?: string }>("getMe", {});
  const sohbet = await cagir<{ title?: string; username?: string }>("getChat", { chat_id: kanal });
  const uye = await cagir<{ status?: string; can_post_messages?: boolean }>("getChatMember", { chat_id: kanal, user_id: ben.id });
  const yonetici = uye.status === "administrator" || uye.status === "creator";
  return {
    bot: ben.username ? "@" + ben.username : "bot",
    kanal: sohbet.title ?? sohbet.username ?? kanal,
    yonetici,
    gonderebilir: uye.status === "creator" || (yonetici && uye.can_post_messages !== false),
  };
}

/** Görseli ve açıklamayı kanala gönderir; mesaj kimliğini döner */
export async function telegramFotoGonder(png: ArrayBuffer, aciklama: string, dosyaAdi = "sepetfy.png"): Promise<number> {
  const kanal = telegramKanali();
  if (!kanal) throw new TelegramHatasi("Telegram kanalı tanımlı değil ya da biçimi yanlış (Vercel'de TELEGRAM_KANAL, ör. @sepetfy).");
  if (aciklama.length > TELEGRAM_ACIKLAMA_SINIRI)
    throw new TelegramHatasi(`Açıklama ${aciklama.length} karakter; Telegram en fazla ${TELEGRAM_ACIKLAMA_SINIRI} karaktere izin veriyor. Biraz kısaltıp tekrar dene.`);
  const form = new FormData();
  form.set("chat_id", kanal);
  form.set("caption", aciklama);
  form.set("photo", new Blob([png], { type: "image/png" }), dosyaAdi);
  const sonuc = await cagir<{ message_id: number }>("sendPhoto", form);
  return sonuc.message_id;
}
