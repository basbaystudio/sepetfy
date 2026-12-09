import { notFound } from "next/navigation";
import { girisGerekli } from "@/lib/oturum";
import { postAciklamasi, postVerisi } from "@/lib/post";
import { aciklama, baslik2, dugme, girdi, kart, kucukDugme, renk } from "../../ui";
import { KopyalaDugmesi } from "../KopyalaDugmesi";

export const dynamic = "force-dynamic";

/** Post önizleme: görsel ve açıklama her açılışta yeniden üretilir, hiçbir şey kaydedilmez. */
export default async function PostSayfasi({ params }: { params: Promise<{ id: string }> }) {
  await girisGerekli();
  const id = Number((await params).id);
  const v = await postVerisi(id);
  if (!v) notFound();
  const gorselUrl = `/api/post/${id}?t=${Date.now()}`;
  const metin = postAciklamasi(v);

  return (
    <main style={{ maxWidth: 520, margin: "0 auto", padding: "24px 16px 60px" }}>
      <a href="/" style={{ ...kucukDugme, textDecoration: "none", display: "inline-block", marginBottom: 14 }}>← Panele dön</a>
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
        <textarea readOnly defaultValue={metin} rows={11} style={{ ...girdi, fontSize: 15 }} aria-label="Post açıklaması" />
        <div style={{ marginTop: 12 }}><KopyalaDugmesi metin={metin} /></div>
      </section>
    </main>
  );
}
