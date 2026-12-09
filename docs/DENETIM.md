# Sepetfy – Kurulum Denetimi ve Kararlar

Son güncelleme: 9 Aralık 2026

## Verilen kararlar

| Karar | Değer |
|---|---|
| Kod deposu | `basbaystudio/sepetfy` (ayrı depo; DijiSpark deposuna kod eklenmez) |
| Sunucu | Vercel (ayrı proje) |
| Panel adresi | `sepetfy.dijispark.com` (yazım onayı bekleniyor) |
| Yedekler | 2 günden eski yedekler otomatik silinir; sunucu doldurulmaz |
| Yapay zekâ | Claude API kullanılmaz |
| Yeni ücretli servis | Yok |

## Aşama 1 – Sistem

Geliştirme bulut makinesinde yapılıyor (kullanıcı Android'den çalışıyor; yerel bilgisayar bağlı değil).
Ubuntu 24.04, x86_64, 4 çekirdek, 15 GB RAM, 61 GB boş disk. Git, Python 3.13, pip, Node.js 22, npm 10 mevcut.
Claude Code 2.1.341, abonelikle oturum açık. Bu makine geçicidir; kalıcı çalışma Vercel üzerinde olacak.

## Aşama 2 – DijiSpark ile ilişki

- DijiSpark (`basbaystudio/dijispark`): Next.js 16 + TypeScript, Neon PostgreSQL, Vercel. **Değiştirilmedi.**
  Tip kontrolü bu makinede hatasız geçti.
- Sepetfy ayrı Vercel projesi olacak; `sepetfy.dijispark.com` alt alan adı doğrudan bu projeye bağlanır.
  Böylece DijiSpark kodunda değişiklik gerekmez.
- DijiSpark'tan örnek alınacak yapılar (kopyalanarak, bağımlılık kurmadan):
  - E-posta: Resend (`EMAIL_FROM`, `RESEND_API_KEY`)
  - Zamanlayıcı: dışarıdan cron-job.org (ücretsiz) + `CRON_SECRET`
  - DijiSpark Yönetim'e bağlanma: `GET /api/platform/v1/ozet` (Yönetim → Ayarlar → Bağlı uygulamalar)
- Vercel'de kalıcı disk olmadığı için SQLite kullanılamaz; ücretsiz bir PostgreSQL gerekir (Aşama 6'da karar).
- Önceki araştırma (`basbaystudio/urunbul`, Kasım 2026): Trendyol / Hepsiburada / Amazon TR fiyat verisine
  izinli erişim bulunamamış, çalışma durdurulmuş. Aşama 5'te yeniden doğrulanacak.

## Sıradaki

Aşama 3 – Domain ve hosting denetimi (yalnızca herkese açık DNS/HTTP ve Vercel'de okuma).
