/** Saf (veritabanısız) doğrulama işlevleri: testlerde de kullanılır */

const EPOSTA_RE = /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[a-z]{2,}$/i;
export const EN_FAZLA_ALICI = 10;

export function epostaGecerli(adres: string): boolean {
  return adres.length <= 254 && EPOSTA_RE.test(adres);
}

/** Virgül, noktalı virgül, boşluk veya satır ile ayrılmış adresleri ayırır, küçük harfe çevirir, tekrarları atar */
export function alicilariAyir(metin: string): { gecerli: string[]; hatali: string[] } {
  const parcalar = metin.split(/[\s,;]+/).map((p) => p.trim().toLowerCase()).filter(Boolean);
  const gecerli: string[] = [];
  const hatali: string[] = [];
  for (const p of parcalar) {
    if (!epostaGecerli(p)) hatali.push(p);
    else if (!gecerli.includes(p)) gecerli.push(p);
  }
  return { gecerli, hatali };
}
