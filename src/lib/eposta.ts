import "server-only";

export function epostaAnahtariVar(): boolean { return Boolean(process.env.RESEND_API_KEY); }

/** Resend ile gönderir. Anahtar asla kayda veya ekrana yazılmaz. */
export async function epostaGonder(p: { gonderen: string; alicilar: string[]; konu: string; metin: string }): Promise<{ ok: boolean; hata?: string }> {
  const anahtar = process.env.RESEND_API_KEY;
  if (!anahtar) return { ok: false, hata: "RESEND_API_KEY tanımlı değil (Vercel ortam değişkenleri)." };
  if (p.alicilar.length === 0) return { ok: false, hata: "Alıcı adresi yok." };
  let res: Response;
  try {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${anahtar}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: p.gonderen, to: p.alicilar, subject: p.konu, text: p.metin }),
    });
  } catch {
    return { ok: false, hata: "E-posta servisine ulaşılamadı." };
  }
  if (res.ok) return { ok: true };
  const govde = await res.text().catch(() => "");
  let mesaj = govde;
  try { mesaj = (JSON.parse(govde) as { message?: string }).message ?? govde; } catch { /* düz metin */ }
  console.error("[e-posta] gönderilemedi", res.status);
  return { ok: false, hata: `E-posta servisi reddetti (${res.status}): ${mesaj.slice(0, 300)}` };
}
