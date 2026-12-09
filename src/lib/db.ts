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
