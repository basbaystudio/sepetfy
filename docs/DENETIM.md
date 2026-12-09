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

## Aşama 3 – Domain ve hosting

Kaynak: Vercel hesabı (salt okuma). Bu bulut oturumunun ağ ayarı dijispark.com'a ve
herkese açık DNS servislerine doğrudan erişime izin vermediği için canlı HTTP testi yapılamadı.

- Vercel ekibi: Basbay Studio. Alan adı `dijispark.com` bu ekipte, doğrulanmış.
- Ad sunucuları: `ns1/ns2.vercel-dns.com` (DNS Vercel'de yönetiliyor). Alan adı başka bir firmadan alınmış;
  yenileme (süre) takibi o firmada yapılmalı.
- DNS kayıtları: kök ve `*` (joker) için ALIAS → Vercel; CAA: letsencrypt, sectigo, pki.goog. AAAA, CNAME, MX, TXT kaydı yok.
- Vercel projesi `salon-asistan` (DijiSpark): `dijispark.com` (→ www yönlendirme), `www`, `admin`, `yonetim`, `*.dijispark.com`.
- SSL: `dijispark.com`, `www`, `*.dijispark.com` için sertifika var, otomatik yenileme açık (bitiş ~Şubat 2027, kendiliğinden yenilenir).
- `sepetfy.dijispark.com`: şu an joker kayıt üzerinden DijiSpark uygulamasına gidiyor (orada "Hizmet kapalı" sayfası).
  Sepetfy için ayrı bir Vercel projesi yok.
- Plan: Sepetfy adında yeni Vercel projesi açılıp `sepetfy.dijispark.com` ona eklenecek. Belirli alt alan adı jokerden
  önceliklidir; DijiSpark'ta değişiklik gerekmez. DNS zaten Vercel'de olduğu için yeni DNS kaydı ve ek ücret gerekmez.

### Vercel projesi (9 Aralık 2026)

- Yeni proje: `sepetfy` (Basbay Studio ekibi), framework Next.js, bölge fra1, GitHub `basbaystudio/sepetfy` bağlı.
- Alan adları: `sepetfy.dijispark.com` (doğrulandı) ve `sepetfy.vercel.app`.
- DijiSpark projesi (`salon-asistan`) değiştirilmedi; alan adı listesi aynı kaldı.
- Canlı yayın, kod `main` dalına geldiğinde başlar. O zamana kadar adres Vercel'in "yayın yok" sayfasını gösterir.

## Panel – ilk sürüm (bildirim ayarları)

- `/giris`: `PANEL_SIFRESI` ile giriş. Oturum çerezi 7 gün, httpOnly, imzalı. 15 dakikada 5 hatalı denemede giriş kilitlenir.
  Giriş denemesi kayıtları 2 günden sonra silinir.
- `/`: Sistem durumu, bildirim alıcıları (en fazla 10), gönderen adres, "Test e-postası gönder" (yalnızca düğmeyle, dakikada 1).
- Ayarlar veritabanında (`ayarlar` tablosu) tutulur; tablolar ilk istekte otomatik oluşturulur.
- Testler: `npm test` (adres doğrulama, 4 test) + yerel PostgreSQL ile tarayıcı testi (12 adım: yönlendirme, hatalı/doğru şifre,
  hatalı adres reddi, kayıt, kalıcılık, varsayılan gönderen, anahtar yokken test düğmesinin kapalı olması, çıkış, sahte çerez, kilit). Hepsi geçti.
- E-posta gönderimi henüz denenmedi (canlıda düğmeyle yapılacak).

## Aşama 4 – E-posta (Resend)

- Sağlayıcı: Resend (DijiSpark ile aynı hesap). Sepetfy'nin kendi anahtarı: Vercel `RESEND_API_KEY` (Sensitive, Production).
- Gönderen: `sepetfy@dijispark.com` (panelden değiştirilebilir). Alıcılar panelden girilir.
- `dijispark.com` Resend'e eklendi (bölge: eu-west-1). Vercel DNS'e eklenen kayıtlar (9 Aralık 2026):
  `resend._domainkey` TXT (DKIM), `send` CNAME `send.forge.rmta.net.`, `rsend` CNAME `rsend-euw1.forge.rmta.net.`,
  `_dmarc` TXT `v=DMARC1; p=none;`. Mevcut kayıtlara dokunulmadı. E-posta alma (MX) kapalı.
- Durum: **Doğrulandı (9 Aralık 2026).** Resend'de dijispark.com "Verified"; panelden gönderilen test e-postası kullanıcıya ulaştı.

## Aşama 5 – Pazaryeri erişimi (9 Aralık 2026, web araştırması)

Bu oturumun ağı pazaryeri sitelerine doğrudan bağlanmaya izin vermiyor; bulgular web aramasına dayanır.
Hiçbir platformda CAPTCHA/engel aşma veya kazıma (scraping) yapılmadı ve yapılmayacak.

| Platform | Resmi API | Ne sağlıyor | Genel pazar fiyatı okunabilir mi | Durum |
|---|---|---|---|---|
| Trendyol | Var (developers.trendyol.com, satıcı entegrasyonu, Ürün V2) | Yalnızca satıcının **kendi** ürünleri: ürün, stok, fiyat yazma/okuma | Hayır | İzinli veri erişimi bulunamadı (satıcı hesabıyla yalnız kendi ürünleri) |
| Hepsiburada | Var (Marketplace/MPOP, satıcı paneli üzerinden) | Satıcının kendi listeleri, stok, fiyat | Hayır | İzinli veri erişimi bulunamadı (satıcı hesabıyla yalnız kendi ürünleri) |
| Amazon TR | Creators API (PA-API 5.0'ın yerine) | Ürün bilgisi, fiyat, görsel, satıcı/teklif bilgisi | Evet, kurallar içinde | Hesap onayı gerekiyor: Amazon Gelir Ortaklığı (TR) üyeliği + Creators API kaydı; üçüncü taraf kaynaklara göre son 30 günde ~10 nitelikli satış şartı (resmi olarak doğrulanmadı) |

- Fiyat geçmişini hiçbir platform API'si vermiyor; geçmiş, Sepetfy'nin kendi kayıtlarıyla oluşur.
- Üçüncü taraf "fiyat API" servisleri (ReefAPI, maviapi vb.) kazımaya dayanır ve ücretlidir: kurallar gereği kullanılmayacak.
- Trendyol ve Hepsiburada kullanım koşulları bu oturumdan okunamadı; kullanıcı kontrol etmeli.
- `urunbul` notlarıyla (Kasım 2026) aynı sonuç.

## Sıradaki

Kullanıcı kararı: veri kaynağı (Amazon başvurusu / panelden elle giriş).

## Karar: ücretli kazıyıcı (ReefAPI) — 9 Aralık 2026

- Kullanıcı ücretli kazıyıcı kullanmaya karar verdi; ReefAPI seçildi. Anahtar Vercel'de `SCRAPPER_API_KEY` (Sensitive, production). Değeri okunmadı.
- Tarama yalnızca panelde seçilen **ürün türlerinin** (kategoriler) arama kelimeleriyle, seçilen pazaryerlerinde, en çok satanların ilk sayfası üzerinden yapılır. Tüm site taranmaz.
- Örnek türler (Teknoloji, Züccaciye, Ev Tekstili) **kapalı** gelir; kullanıcı açar.
- Varsayılan: otomatik tarama **kapalı**, yalnızca paneldeki "Şimdi tara". Panelden günde 1/2/3/4/6 seçilebilir (zamanlayıcı ve `CRON_SECRET` kurulunca çalışır).
- Günlük paylaşım sayısı (varsayılan 5), en az indirim (%15), tarama başına kredi sınırı (40), fırsat e-postası (varsayılan kapalı) panelden değişir.
- Fırsat hesabı: mağazanın üstü çizili fiyatı kullanılmaz; ürünün kendi son 30 gün günlük fiyatlarının medyanı ve en düşüğü esas alınır; en az 7 günlük geçmiş gerekir.
- Kredi bedeli (arama başına): Trendyol 2, Hepsiburada 3, Amazon TR 1. Bakiye sorgusu ücretsiz.
- Testler: 19 test (yerel ayrı test veritabanında, uydurma test yanıtlarıyla). Canlı ReefAPI testi henüz yapılmadı (bu ortamdan api.reefapi.com'a erişim yok); panelden "Bağlantıyı test et" ile yapılacak.

## İki liste: site indirimi + doğrulanmış fırsat (9 Aralık 2026)

- Kullanıcı ilk günden indirimli ürün görmek istedi. Sitenin gösterdiği eski fiyat (Trendyol `list_price`, Hepsiburada `original_price`, Amazon fırsatlarında `list_price`/`savings_pct`) artık kaydediliyor.
- "🏷️ Sitede indirimde olanlar": sitenin dediği indirime göre (varsayılan en az %20). Etiketler: Doğrulandı / Gerçek düşüş az / Eski fiyat şişirilmiş olabilir / Henüz doğrulanmadı (kendi 30 günlük geçmişimize göre).
- "💝 Doğrulanmış fırsatlar": değişmedi; yalnız kendi geçmişimize göre.
- Hepsiburada aramaları artık "en çok indirimli" sırasıyla.
- Amazon TR "Günün Fırsatları" (`amazon/v1/deals`, 1 kredi/tarama) varsayılan açık; ayarlardan kapatılabilir. Kategoriye bağlı değil.
- Fırsat e-postası yalnızca doğrulanmış fırsatları gönderir.
