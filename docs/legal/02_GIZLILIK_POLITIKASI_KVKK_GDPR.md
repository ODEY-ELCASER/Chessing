# HOCHESS.COM GİZLİLİK POLİTİKASI VE KİŞİSEL VERİLERİN KORUNMASI (KVKK & GDPR) AYDINLATMA METNİ

**Son Güncelleme Tarihi:** 16 Kasım 2026  
**Yürürlük Tarihi:** 16 Kasım 2026  
**Sürüm:** 1.0.0

---

## 1. GİRİŞ VE VERİ SORUMLUSUNUN KİMLİĞİ
HOChess Teknoloji Anonim Şirketi ("HOChess", "Şirket", "Biz") olarak, **hochess.com** web sitemizi ve bağlantılı hizmetlerimizi kullanan siz değerli kullanıcılarımızın ("Kullanıcı", "Veri Sahibi") kişisel verilerinin korunmasına, gizliliğine ve güvenliğine en üst düzeyde önem veriyoruz.

İşbu Gizlilik Politikası ve Aydınlatma Metni; 6698 sayılı **Kişisel Verilerin Korunması Kanunu ("KVKK")** ve Avrupa Birliği **Genel Veri Koruma Tüzüğü ("GDPR - General Data Protection Regulation")** başta olmak üzere ilgili tüm uluslararası veri koruma mevzuatına uygun olarak hazırlanmıştır.

**Veri Sorumlusu İletişim Bilgileri:**
- **Unvan:** HOChess Teknoloji Anonim Şirketi
- **Adres:** Maslak Mah. Büyükdere Cad. No: 124, Sarıyer / İstanbul, Türkiye
- **E-posta (Gizlilik & Veri Koruma):** `privacy@hochess.com` / `dpo@hochess.com`
- **Genel Destek:** `support@hochess.com`

---

## 2. TOPLANAN KİŞİSEL VERİLER VE VERİ KATEGORİLERİ
Platformumuz üzerinden hizmet sunabilmek ve platform güvenliğini temin etmek amacıyla aşağıdaki veri kategorileri toplanmakta ve işlenmektedir:

| Veri Kategorisi | Toplanan Veri Unsurları | Toplanma Amacı |
| :--- | :--- | :--- |
| **Kimlik Bilgileri** | Kullanıcı adı, Ad-Soyad (opsiyonel profil bilgisi), Doğum yılı/yaş grubu (yaş doğrulama için). | Hesap oluşturma, profil yönetimi ve yaş uygunluk denetimi. |
| **İletişim Bilgileri** | E-posta adresi. | Hesap aktivasyonu, parola sıfırlama, güvenlik bildirimleri ve yasal bildirimler. |
| **İşlem ve Ağ Güvenliği Verileri** | IP adresi, port bilgileri, bağlantı zaman damgaları, tarayıcı türü (User-Agent), işletim sistemi, cihaz parmak izi (fingerprint), oturum JWT tokenları, şifrelenmiş parola hash'i (Argon2id). | 5651 sayılı Kanun gereği trafik loglarının tutulması, oturum güvenliği, yetkisiz erişimlerin ve DDoS saldırılarının engellenmesi. |
| **Oyun ve İstatistik Verileri** | Oynanan hamleler, PGN (Portable Game Notation) ve FEN kayıtları, hamle süreleri (move times), Glicko-2 reyting geçmişi, maç sonuçları, turnuva istatistikleri, çözülen bulmaca skorları. | Eşleştirme (matchmaking), adil reyting hesaplaması, profil istatistiklerinin sunulması ve kamuya açık satranç arşivi. |
| **İletişim ve Topluluk Verileri** | Oyun içi sohbet kayıtları (chat logs), genel lobi mesajları, destek talepleri, kullanıcı raporlama (report) gerekçeleri. | Davranış kurallarına uyum denetimi, küfür/taciz tespiti, müşteri destek hizmeti. |
| **Adil Oyun (Fair-Play) Telemetrisi** | Hamle öncesi sekme/pencere odağı kaybı (`visibilitychange` / `blur`), fare/dokunmatik girdi ritmi, santipiyon kaybı korelasyonları. | Satranç motoru (Stockfish vb.) hilelerinin tespiti ve platformun adil oyun ortamının korunması. |
| **Finansal / Ödeme Verileri** | Fatura adı, adres, satın alınan paket, ödeme işlem referans no, kartın son 4 hanesi. (Kredi kartı numarası ve CVV sunucularımızda ASLA tutulmaz; doğrudan PCI-DSS Level 1 lisanslı ödeme kuruluşuna iletilir). | Mesafeli satış sözleşmesinin ifası, fatura düzenleme ve muhasebe yükümlülükleri. |

---

## 3. KİŞİSEL VERİ İŞLEMENİN HUKUKİ SEBEPLERİ
Kişisel verileriniz KVKK Madde 5 ve GDPR Madde 6 uyarınca aşağıdaki hukuki sebeplere dayanılarak işlenmektedir:
1. **Sözleşmenin Kurulması veya İfası (KVKK m.5/2-c, GDPR m.6/1-b):** Kullanıcı hesabının açılması, satranç oyununun oynatılması, reyting hesaplaması, eşleştirme yapılması ve premium üyeliklerin tanımlanması.
2. **Hukuki Yükümlülüğün Yerine Getirilmesi (KVKK m.5/2-ç, GDPR m.6/1-c):** 5651 sayılı İnternet Ortamında Yapılan Yayınların Düzenlenmesi Hakkında Kanun uyarınca IP ve erişim loglarının 2 yıl süreyle saklanması, vergi mevzuatı gereği fatura saklama.
3. **Meşru Menfaat (KVKK m.5/2-f, GDPR m.6/1-f):** Platformun siber güvenliğinin sağlanması, Fair-Play kurallarının işletilmesi, hilelerin engellenmesi, sistem performansının optimize edilmesi.
4. **Açık Rıza (KVKK m.5/1, GDPR m.6/1-a):** İsteğe bağlı pazarlama bültenleri gönderimi veya zorunlu olmayan analitik/pazarlama çerezlerinin kullanımı.

---

## 4. VERİLERİN BARINDIRILDIĞI YER VE ULUSLARARASI AKTARIM
Platformumuz küresel ölçekte kesintisiz ve düşük gecikmeli (low-latency) hizmet sunmak üzere modern bulut altyapısı kullanmaktadır:
- **Bulut Sunucu Sağlayıcısı:** Amazon Web Services (AWS) - **Frankfurt (eu-central-1), Almanya Veri Merkezi**. Verileriniz Avrupa Birliği sınırları içerisindeki ISO 27001, SOC 2 ve GDPR uyumlu yüksek güvenlikli veri merkezlerinde barındırılmaktadır.
- **İçerik Dağıtım ve Güvenlik (CDN):** Cloudflare Inc. (DDoS koruması ve küresel önbellekleme amacıyla).
- **Yurtdışı Veri Aktarımı (KVKK m.9 Uyumu):** Türkiye'deki kullanıcılarımızın verilerinin AWS Frankfurt sunucularında barındırılması hususunda; KVKK 9. maddesinde öngörülen Standart Sözleşmeler (SCC) akdedilmiş olup veri güvenliği en üst seviyede temin edilmektedir.

---

## 5. ÜÇÜNCÜ TARAFLARLA VERİ PAYLAŞIMI
HOChess, kişisel verilerinizi hiçbir surette reklam şirketlerine satmaz veya kiralamaz. Verileriniz yalnızca hizmetin ifası için zorunlu olan aşağıdaki iş ortakları ve resmi kurumlarla paylaşılır:

1. **Altyapı ve Veritabanı:** AWS (Frankfurt), Redis Labs.
2. **E-posta Servis Sağlayıcıları:** SendGrid / Postmark (Kullanıcı doğrulama ve bildirim e-postaları gönderimi için).
3. **Ödeme Altyapısı Sağlayıcıları:** Stripe Inc. ve Iyzico Ödeme Hizmetleri A.Ş. (Ödeme işlemlerinin güvenli gerçekleştirilmesi).
4. **Hata ve Performans Takibi:** Sentry.io (Uygulama çökmelerinin giderilmesi amacıyla anonimleştirilmiş hata raporları).
5. **Yasal Merciler:** Yetkili mahkemeler, savcılıklar ve kolluk kuvvetlerinin kanuna uygun yazılı talepleri doğrultusunda.

---

## 6. VERİ SAKLAMA SÜRELERİ (DATA RETENTION)
- **Hesap Bilgileri:** Kullanıcı hesabı aktif olduğu sürece ve hesap silindikten sonra yasal zamanaşımı süresi boyunca (azami 10 yıl).
- **Trafik ve IP Logları:** 5651 sayılı Kanun gereği 2 yıl boyunca saklanır ve süre sonunda kriptografik olarak imha edilir.
- **Oyun ve Hamle Kayıtları (PGN):** Kamuya açık satranç arşivi ve istatistiklerin tutarlılığı açısından süresiz olarak anonim şekilde saklanır.
- **Sohbet (Chat) Logları:** Güvenlik ve raporlama amacıyla azami 90 gün saklanır; raporlanmayan sohbetler periyodik olarak temizlenir.

---

## 7. VERİ GÜVENLİĞİ ÖNLEMLERİ
- **Şifreleme (Encryption):** Tüm veri transferleri uçtan uca TLS 1.3 protokolü ile şifrelenir. Veritabanındaki hassas alanlar AES-256 ile şifreli (at-rest) olarak depolanır.
- **Parola Güvenliği:** Parolalar ASLA açık metin olarak tutulmaz; Argon2id ve bcrypt tuzlanmış hash algoritmalarıyla korunur.
- **Erişim Yetkilendirmesi:** Sunucu ve verilere erişim, en az yetki prensibi (Principle of Least Privilege) ve çok faktörlü kimlik doğrulama (2FA) ile sınırlandırılmıştır.

---

## 8. KULLANICI HAKLARI (KVKK VE GDPR KAPSAMINDA)
Veri sahipleri; KVKK Madde 11 ve GDPR Madde 15-22 hükümleri uyarınca aşağıdaki haklara sahiptir:
1. Kişisel verilerinin işlenip işlenmediğini öğrenme,
2. İşlenmişse buna ilişkin bilgi talep etme ve verilerin kopyasını alma (Erişim Hakkı),
3. Amacına uygun kullanılıp kullanılmadığını öğrenme,
4. Eksik veya yanlış işlenmişse düzeltilmesini isteme (Düzeltme Hakkı),
5. Şartlar oluştuğunda verilerin silinmesini veya yok edilmesini talep etme (**Unutulma Hakkı / Right to Erasure**),
6. Verilerin yapılandırılmış, yaygın kullanılan makinece okunabilir bir formatta başka bir veri sorumlusuna aktarılmasını talep etme (**Veri Taşınabilirliği / Data Portability**),
7. Yalnızca otomatik sistemler vasıtasıyla analiz edilmesi suretiyle aleyhe bir sonucun ortaya çıkmasına itiraz etme.

### Hakların Kullanımı ve Başvuru Prosedürü
Haklarınızı kullanmak için Platforma kayıtlı e-posta adresinizden `privacy@hochess.com` adresine kimliğinizi tevsik edici bilgilerle birlikte yazılı talepte bulunabilirsiniz. Başvurularınız en geç **30 gün** içerisinde ücretsiz olarak sonuçlandırılacaktır.
