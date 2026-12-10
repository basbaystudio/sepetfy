"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { telegramGonderAction } from "../actions";
import { dugme, girdi, ikincilDugme, renk } from "../ui";

const SINIR = 1024;

function GonderDugmesi({ kapali }: { kapali: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || kapali} style={{ ...dugme, opacity: pending || kapali ? 0.6 : 1 }}>
      {pending ? "⏳ Gönderiliyor…" : "📤 Telegram'a gönder"}
    </button>
  );
}

/** Açıklama düzenlenebilir; kopyalama ve Telegram'a gönderim aynı (düzenlenmiş) metni kullanır */
export function PaylasimFormu({ id, ilkMetin, telegramHazir }: { id: number; ilkMetin: string; telegramHazir: boolean }) {
  const [metin, setMetin] = useState(ilkMetin);
  const [kopyalandi, setKopyalandi] = useState(false);
  const uzun = metin.length > SINIR;
  return (
    <form action={telegramGonderAction}
      onSubmit={(e) => { if (!confirm("Bu ürün Telegram kanalına gönderilsin mi? Kanalı takip eden herkes görecek.")) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <textarea name="aciklama" value={metin} onChange={(e) => setMetin(e.target.value)} rows={14}
        style={{ ...girdi, fontSize: 15 }} aria-label="Post açıklaması" />
      <p style={{ margin: "6px 0 0", fontSize: 13, color: uzun ? "#b4233f" : renk.soluk }}>
        {metin.length} / {SINIR} karakter{uzun ? " — Telegram için kısaltman gerekiyor" : ""} · İstersen kendi yorumunu ekleyebilirsin.
      </p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
        <button type="button" style={ikincilDugme} onClick={async () => {
          try { await navigator.clipboard.writeText(metin); setKopyalandi(true); setTimeout(() => setKopyalandi(false), 2000); } catch { /* elle kopyalanabilir */ }
        }}>
          {kopyalandi ? "✅ Kopyalandı" : "📋 Açıklamayı kopyala"}
        </button>
        {telegramHazir && <GonderDugmesi kapali={uzun} />}
        <button type="button" style={{ ...ikincilDugme, padding: "10px 14px" }} onClick={() => setMetin(ilkMetin)}>↩️ İlk hâline döndür</button>
      </div>
    </form>
  );
}
