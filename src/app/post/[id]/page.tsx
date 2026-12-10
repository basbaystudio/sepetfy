import { notFound } from "next/navigation";
import { girisGerekli } from "@/lib/oturum";
import { sorgu } from "@/lib/db";
import { postAciklamasi, postVerisi } from "@/lib/post";
import { telegramHazir } from "@/lib/telegram";
import { aciklama, baslik2, dugme, kart, kucukDugme, Mesaj, renk } from "../../ui";
import { PaylasimFormu } from "../PaylasimFormu";

export const dynamic = "force-dynamic";

/** Post önizleme: görsel ve açıklama her açılışta yeniden üretilir, hiçbir şey kaydedilmez. */
export default async function PostSayfasi({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; hata?: string }> }) {
  await girisGerekli();
  const id = Number((await params).id);
  const v = await postVerisi(id);
  if (!v) notFound();
  const gorselUrl = `/api/post/${id}?t=${Date.now()}`;
  const metin = postAciklamasi(v);
  const { ok, hata } = await searchParams;
  const tgHazir = telegramHazir();
  const gecmis = await sorgu<{ zaman: string }>(
    "SELECT to_char(zaman AT TIME ZONE 'Europe/Istanbul', 'DD.MM.YYYY HH24:MI') AS zaman FROM paylasimlar WHERE urun_id = $1 AND kanal = 'telegram' ORDER BY zaman DESC LIMIT 5", [id]);

  return (
    <main style={{ maxWidth: 520, margin: "0 auto", padding: "24px 16px 60px" }}>
      <a href="/" style={{ ...kucukDugme, textDecoration: "none", display: "inline-block", marginBottom: 14 }}>← Panele dön</a>
      <Mesaj ok={ok} hata={hata} />
      <section style={kart}>
        <h2 style={baslik2}>🖼️ Hikâye / Reels görseli (9:16)</h2>
        <p style={aciklama}>Bu görsel şu an üretildi ve hiçbir yere kaydedilmedi. Sayfadan çıkınca kaybolur; istediğin zaman yeniden oluşturabilirsin.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={gorselUrl} alt={v.baslik} width={1080} height={1920}
          style={{ width: "100%", height: "auto", borderRadius: 18, border: `1px solid ${renk.cizgi}`, background: renk.pembeAcik }} />
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
          <a href={gorselUrl} download={`sepetfy-${id}.png`} style={{ ...dugme, textDecoration: "none" }}>⬇️ Görseli indir</a>
        </div>
        <p style={{ ...aciklama, marginTop: 10 }}>Telefonda indirme çalışmazsa görsele basılı tutup “Resmi kaydet”i seç.</p>
      </section>
      <section style={kart}>
        <h2 style={baslik2}>✍️ Açıklama</h2>
        <PaylasimFormu id={id} ilkMetin={metin} telegramHazir={tgHazir} />
        {!tgHazir && (
          <p style={{ ...aciklama, marginTop: 12 }}>
            📤 Telegram'a tek dokunuşla göndermek için önce panelde <strong>Telegram</strong> bölümündeki kurulumu tamamla.
          </p>
        )}
        {gecmis.length > 0 && (
          <p style={{ ...aciklama, marginTop: 12 }}>
            ✅ Bu ürün Telegram'a daha önce gönderildi: {gecmis.map((g) => g.zaman).join(", ")}
          </p>
        )}
      </section>
    </main>
  );
}
