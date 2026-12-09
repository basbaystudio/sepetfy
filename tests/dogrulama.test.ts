import { describe, expect, it } from "vitest";
import { alicilariAyir, epostaGecerli } from "../src/lib/dogrulama";

describe("e-posta doğrulama", () => {
  it("geçerli adresleri kabul eder", () => {
    expect(epostaGecerli("ali@gmail.com")).toBe(true);
    expect(epostaGecerli("sepetfy@dijispark.com")).toBe(true);
  });
  it("geçersiz adresleri reddeder", () => {
    for (const a of ["ali", "ali@", "@gmail.com", "ali@gmail", "a b@c.com", "a@b.com<script>"]) expect(epostaGecerli(a)).toBe(false);
  });
  it("satır/virgülle ayrılmış listeyi ayırır, tekrarları ve büyük harfleri temizler", () => {
    const r = alicilariAyir("Ali@Gmail.com\nveli@x.com, ali@gmail.com ; hatali");
    expect(r.gecerli).toEqual(["ali@gmail.com", "veli@x.com"]);
    expect(r.hatali).toEqual(["hatali"]);
  });
  it("boş metin boş liste verir", () => {
    expect(alicilariAyir("  \n ")).toEqual({ gecerli: [], hatali: [] });
  });
});
