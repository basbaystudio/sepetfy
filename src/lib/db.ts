import "server-only";
import { Pool } from "pg";

/** Veritabanı adresi: Vercel'in Neon bağlantısı SEPETFY_ önekiyle ekledi; diğer adlar yedek */
export function veritabaniAdresi(): string | undefined {
  return process.env.SEPETFY_DATABASE_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL || undefined;
}

let havuz: Pool | null = null;
let kuruldu: Promise<void> | null = null;

function pool(): Pool {
  const adres = veritabaniAdresi();
  if (!adres) throw new Error("Veritabanı bağlı değil (DATABASE_URL yok).");
  if (!havuz) {
    const yerel = /@(localhost|127\.0\.0\.1)[:/]/.test(adres);
    havuz = new Pool({ connectionString: adres, max: 3, ssl: yerel ? undefined : { rejectUnauthorized: true } });
  }
  return havuz;
}

/** Tablolar yoksa oluşturur (her soğuk başlangıçta bir kez) */
async function kur(): Promise<void> {
  await pool().query(`
    CREATE TABLE IF NOT EXISTS ayarlar (
      anahtar text PRIMARY KEY,
      deger text NOT NULL,
      guncellendi timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS giris_denemeleri (
      id bigserial PRIMARY KEY,
      zaman timestamptz NOT NULL DEFAULT now(),
      basarili boolean NOT NULL
    );
    CREATE TABLE IF NOT EXISTS kategoriler (
      id serial PRIMARY KEY,
      ad text NOT NULL UNIQUE,
      aramalar text[] NOT NULL DEFAULT '{}',
      platformlar text[] NOT NULL DEFAULT '{trendyol,hepsiburada,amazon}',
      aktif boolean NOT NULL DEFAULT true,
      olusturuldu timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS urunler (
      id bigserial PRIMARY KEY,
      platform text NOT NULL,
      dis_id text NOT NULL,
      baslik text NOT NULL,
      marka text,
      url text NOT NULL,
      gorsel text,
      kategori_id int REFERENCES kategoriler(id) ON DELETE SET NULL,
      ilk_gorulme timestamptz NOT NULL DEFAULT now(),
      son_gorulme timestamptz NOT NULL DEFAULT now(),
      UNIQUE (platform, dis_id)
    );
    CREATE TABLE IF NOT EXISTS fiyatlar (
      id bigserial PRIMARY KEY,
      urun_id bigint NOT NULL REFERENCES urunler(id) ON DELETE CASCADE,
      fiyat numeric(12,2) NOT NULL CHECK (fiyat > 0),
      zaman timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS fiyatlar_urun_zaman ON fiyatlar (urun_id, zaman);
    CREATE TABLE IF NOT EXISTS taramalar (
      id bigserial PRIMARY KEY,
      baslangic timestamptz NOT NULL DEFAULT now(),
      bitis timestamptz,
      tetikleyen text NOT NULL,
      durum text NOT NULL DEFAULT 'calisiyor',
      cagri_sayisi int NOT NULL DEFAULT 0,
      harcanan_kredi int NOT NULL DEFAULT 0,
      urun_sayisi int NOT NULL DEFAULT 0,
      firsat_sayisi int NOT NULL DEFAULT 0,
      notlar text
    );
    -- Örnek kategoriler bir kez eklenir, KAPALI gelir; kullanıcı panelden seçer ve kelimeleri düzenler
    INSERT INTO kategoriler (ad, aramalar, aktif)
      SELECT * FROM (VALUES
        ('Teknoloji', ARRAY['bluetooth kulaklık','akıllı saat'], false),
        ('Züccaciye', ARRAY['tencere seti','yemek takımı'], false),
        ('Ev Tekstili', ARRAY['nevresim takımı','havlu seti'], false)) v
      WHERE NOT EXISTS (SELECT 1 FROM ayarlar WHERE anahtar = 'kategoriler_tohumlandi')
      ON CONFLICT (ad) DO NOTHING;
    INSERT INTO ayarlar (anahtar, deger) VALUES ('kategoriler_tohumlandi', '1') ON CONFLICT DO NOTHING;
    ALTER TABLE taramalar ADD COLUMN IF NOT EXISTS toplam_arama int NOT NULL DEFAULT 0;
    ALTER TABLE taramalar ADD COLUMN IF NOT EXISTS hata_sayisi int NOT NULL DEFAULT 0;
    ALTER TABLE taramalar ADD COLUMN IF NOT EXISTS su_an text;
    ALTER TABLE taramalar ADD COLUMN IF NOT EXISTS siteler text[] NOT NULL DEFAULT '{}';
    ALTER TABLE fiyatlar ADD COLUMN IF NOT EXISTS liste_fiyati numeric(12,2);
    ALTER TABLE fiyatlar ADD COLUMN IF NOT EXISTS tarama_id bigint;
    CREATE INDEX IF NOT EXISTS fiyatlar_tarama ON fiyatlar (tarama_id);
    CREATE UNIQUE INDEX IF NOT EXISTS taramalar_tek_calisan ON taramalar ((true)) WHERE durum = 'calisiyor';
    CREATE TABLE IF NOT EXISTS firsatlar (
      id bigserial PRIMARY KEY,
      urun_id bigint NOT NULL REFERENCES urunler(id) ON DELETE CASCADE,
      gun date NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Istanbul')::date,
      fiyat numeric(12,2) NOT NULL,
      referans_fiyat numeric(12,2) NOT NULL,
      indirim_orani numeric(6,4) NOT NULL,
      paylasildi boolean NOT NULL DEFAULT false,
      olusturuldu timestamptz NOT NULL DEFAULT now(),
      UNIQUE (urun_id, gun)
    );
    CREATE TABLE IF NOT EXISTS paylasimlar (
      id bigserial PRIMARY KEY,
      urun_id bigint NOT NULL REFERENCES urunler(id) ON DELETE CASCADE,
      kanal text NOT NULL,
      mesaj_id bigint,
      zaman timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS paylasimlar_urun ON paylasimlar (urun_id, zaman);
  `);
}

export async function sorgu<T extends Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  kuruldu ??= kur().catch((e) => { kuruldu = null; throw e; });
  await kuruldu;
  const sonuc = await pool().query(sql, params);
  return sonuc.rows as T[];
}

export async function veritabaniCalisiyor(): Promise<boolean> {
  if (!veritabaniAdresi()) return false;
  try { await sorgu("SELECT 1 AS ok"); return true; } catch { return false; }
}
