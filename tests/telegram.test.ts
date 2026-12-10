import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// TEST: Telegram'a gerçek istek gitmez; fetch sahte. Anahtar uydurma biçimde, gerçek değil.
const SAHTE_ANAHTAR = "123456:" + "x".repeat(35);
let istekler: { url: string; govde: unknown }[] = [];

function sahteFetch(yanitlar: Record<string, object>) {
  return vi.fn(async (url: string, init: RequestInit) => {
    const yontem = url.split("/").pop()!;
    istekler.push({ url, govde: init.body });
    return new Response(JSON.stringify(yanitlar[yontem] ?? { ok: false, error_code: 404, description: "Not Found" }));
  });
}

beforeEach(() => {
  istekler = [];
  vi.resetModules();
  process.env.TELEGRAM_BOT_TOKEN = SAHTE_ANAHTAR;
  process.env.TELEGRAM_KANAL = "@sepetfy_test";
});
afterEach(() => { vi.unstubAllGlobals(); delete process.env.TELEGRAM_BOT_TOKEN; delete process.env.TELEGRAM_KANAL; });

describe("telegram", () => {
  it("anahtar ve kanal biçimini denetler", async () => {
    process.env.TELEGRAM_KANAL = "sepetfy"; // @ yok
    const t = await import("../src/lib/telegram");
    expect(t.telegramAnahtariVar()).toBe(true);
    expect(t.telegramHazir()).toBe(false);
    process.env.TELEGRAM_BOT_TOKEN = "yanlis";
    expect(t.telegramAnahtariVar()).toBe(false);
  });

  it("fotoğrafı açıklamasıyla gönderir", async () => {
    vi.stubGlobal("fetch", sahteFetch({ sendPhoto: { ok: true, result: { message_id: 42 } } }));
    const t = await import("../src/lib/telegram");
    const id = await t.telegramFotoGonder(new ArrayBuffer(8), "#reklam\nDeneme");
    expect(id).toBe(42);
    const f = istekler[0].govde as FormData;
    expect(f.get("chat_id")).toBe("@sepetfy_test");
    expect(f.get("caption")).toBe("#reklam\nDeneme");
    expect(f.get("photo")).toBeInstanceOf(Blob);
  });

  it("1024 karakterden uzun açıklamayı göndermeden reddeder", async () => {
    vi.stubGlobal("fetch", sahteFetch({}));
    const t = await import("../src/lib/telegram");
    await expect(t.telegramFotoGonder(new ArrayBuffer(1), "a".repeat(1025))).rejects.toThrow(/1024/);
    expect(istekler).toHaveLength(0);
  });

  it("hatalar Türkçe ve anahtarı içermez", async () => {
    vi.stubGlobal("fetch", sahteFetch({ sendPhoto: { ok: false, error_code: 400, description: "Bad Request: chat not found" } }));
    const t = await import("../src/lib/telegram");
    const hata = await t.telegramFotoGonder(new ArrayBuffer(1), "x").catch((e: Error) => e);
    expect((hata as Error).message).toMatch(/Kanal bulunamadı/);
    expect((hata as Error).message).not.toContain(SAHTE_ANAHTAR);
  });

  it("ağ hatasında anahtarı sızdırmaz", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { throw new Error("bağlanamadı: " + url); }));
    const t = await import("../src/lib/telegram");
    const hata = (await t.telegramFotoGonder(new ArrayBuffer(1), "x").catch((e: Error) => e)) as Error;
    expect(hata.message).not.toContain(SAHTE_ANAHTAR);
  });

  it("bağlantı denemesi: yönetici ve gönderme izni", async () => {
    vi.stubGlobal("fetch", sahteFetch({
      getMe: { ok: true, result: { id: 7, username: "sepetfy_bot" } },
      getChat: { ok: true, result: { title: "Sepetfy Fırsat" } },
      getChatMember: { ok: true, result: { status: "administrator", can_post_messages: true } },
    }));
    const t = await import("../src/lib/telegram");
    expect(await t.telegramKontrol()).toEqual({ bot: "@sepetfy_bot", kanal: "Sepetfy Fırsat", yonetici: true, gonderebilir: true });
  });
});

describe("paylaşım açıklaması", () => {
  it("#reklam başta, Tanıtım sonda; eski fiyat ve oran tutarlı", async () => {
    const { postAciklamasi } = await import("../src/lib/post");
    const m = postAciklamasi({ id: 1, baslik: "Deneme kupa", marka: null, platform: "amazon", url: "https://www.amazon.com.tr/dp/X",
      gorsel: null, fiyat: 75, listeFiyati: 100, siteIndirimi: 0.25, dogrulanmis: null });
    const satirlar = m.split("\n");
    expect(satirlar[0]).toBe("#reklam");
    expect(m).toContain("%25 indirim");
    expect(m).not.toContain("✅");
    expect(satirlar.at(-1)).toBe("Tanıtım #AmazonTR");
    expect(m.length).toBeLessThan(1024);
  });
});
