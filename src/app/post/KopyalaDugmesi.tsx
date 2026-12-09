"use client";

import { useState } from "react";
import { ikincilDugme } from "../ui";

export function KopyalaDugmesi({ metin }: { metin: string }) {
  const [tamam, setTamam] = useState(false);
  return (
    <button type="button" style={ikincilDugme} onClick={async () => {
      try { await navigator.clipboard.writeText(metin); setTamam(true); setTimeout(() => setTamam(false), 2000); } catch { /* elle kopyalanabilir */ }
    }}>
      {tamam ? "✅ Kopyalandı" : "📋 Açıklamayı kopyala"}
    </button>
  );
}
