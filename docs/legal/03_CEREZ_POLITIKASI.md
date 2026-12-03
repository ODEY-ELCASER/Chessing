# HOCHESS.COM ÇEREZ (COOKIE) POLİTİKASI

**Son Güncelleme Tarihi:** 16 Kasım 2026  
**Yürürlük Tarihi:** 16 Kasım 2026  
**Sürüm:** 1.0.0

---

## 1. ÇEREZ NEDİR VE NEDEN KULLANILIR?
Çerezler (Cookies), bir internet sitesini ziyaret ettiğinizde tarayıcınız aracılığıyla cihazınıza (bilgisayar, tablet veya akıllı telefon) kaydedilen küçük metin dosyalarıdır. Çerezler, web sitesinin verimli çalışmasını sağlamak, kullanıcı tercihlerini hatırlamak ve kullanıcı deneyimini iyileştirmek amacıyla yaygın olarak kullanılır.

HOChess.com olarak çerezleri; oturumunuzu açık tutmak, satranç tahtası tercihlerinizi (tema, taş seti, ses ayarları) hatırlamak, ağ gecikmenizi (ping) ölçerek en yakın oyun sunucusuna bağlamak ve siber güvenliği sağlamak amacıyla kullanmaktayız.

---

## 2. KULLANILAN ÇEREZ TÜRLERİ VE DETAYLI ÇEREZ ENVANTERİ

Platformumuzda kullanılan çerezler işlevlerine ve saklama sürelerine göre aşağıda sınıflandırılmıştır:

### 2.1. Zorunlu Çerezler (Strictly Necessary Cookies)
Bu çerezler web sitesinin temel fonksiyonlarını yerine getirebilmesi ve güvenliğin temini için teknik olarak zorunludur. Bu çerezlerin kapatılması durumunda siteye giriş yapılamaz veya satranç maçları oynanamaz.

| Çerez Adı | Hizmet Sağlayıcı | Amacı | Saklama Süresi | Türü |
| :--- | :--- | :--- | :--- | :--- |
| `hochess_session` | HOChess | Kullanıcının oturumunun kimlik doğrulamasını (JWT token) güvenli şekilde saklar. | Oturum Boyunca (veya "Beni Hatırla" ile 30 gün) | Birinci Taraf / HTTPOnly, Secure |
| `csrf_token` | HOChess | Siteler Arası İstek Sahteciliği (Cross-Site Request Forgery) saldırılarını engeller. | Oturum Boyunca | Birinci Taraf / SameSite=Strict |
| `ws_conn_id` | HOChess | Gerçek zamanlı WebSocket bağlantısının doğru oyun odasına yönlendirilmesini sağlar. | Oturum Boyunca | Birinci Taraf / Geçici |
| `__cf_bm` / `cf_clearance` | Cloudflare | Bot trafiğini ve DDoS saldırılarını ayırt etmek amacıyla kullanılır. | 30 dakika ile 1 yıl arası | Üçüncü Taraf / Güvenlik |

### 2.2. Tercih ve İşlevsellik Çerezleri (Functional Cookies)
Kullanıcının platformdaki kişiselleştirilmiş ayarlarını hatırlamak için kullanılır. Bu çerezler kapatılırsa her ziyarette tahta ayarlarının yeniden yapılması gerekir.

| Çerez Adı | Hizmet Sağlayıcı | Amacı | Saklama Süresi | Türü |
| :--- | :--- | :--- | :--- | :--- |
| `board_theme` | HOChess | Seçilen satranç tahtası temasını (Ahşap, Yeşil, Koyu, Mavi vb.) saklar. | 1 Yıl | Birinci Taraf |
| `piece_set` | HOChess | Seçilen satranç taş takımını (Neo, Classic, Alpha, cburnett vb.) saklar. | 1 Yıl | Birinci Taraf |
| `sound_enabled` | HOChess | Hamle ve saat ses efektlerinin açık/kapalı durumunu saklar. | 1 Yıl | Birinci Taraf |
| `board_coords` | HOChess | Tahta kenarındaki satranç koordinatlarının (1-8, a-h) görünürlüğünü saklar. | 1 Yıl | Birinci Taraf |
| `ui_lang` | HOChess | Arayüz dil tercihini (Türkçe, İngilizce vb.) saklar. | 1 Yıl | Birinci Taraf |

### 2.3. Performans ve Analitik Çerezleri (Performance & Analytics)
Web sitesinin nasıl kullanıldığını, hangi sayfaların daha çok ziyaret edildiğini ve ağ gecikmelerini analiz ederek platformu geliştirmemize yardımcı olur. Toplanan tüm veriler toplu ve anonimdir.

| Çerez Adı | Hizmet Sağlayıcı | Amacı | Saklama Süresi | Türü |
| :--- | :--- | :--- | :--- | :--- |
| `ping_latency` | HOChess | Kullanıcının sunucuya olan gecikmesini (Round-Trip Time) hesaplar ve lag göstergesini günceller. | Oturum Boyunca | Birinci Taraf |
| `_plausible` / `_ga` | Plausible / Google | Ziyaretçi trafiğini IP'yi anonimleştirerek analiz eder. | 30 gün - 13 ay | İsteğe Bağlı / Analitik |

### 2.4. Pazarlama ve Reklam Çerezleri
HOChess.com üzerinde **üçüncü taraf reklam ağları (Google AdSense, programmatic reklamlar vb.) kesinlikle kullanılmamaktadır**. Bu sebeple kullanıcı profilini reklam amaçlı takip eden pazarlama çerezleri yer almamaktadır.

---

## 3. ÇEREZ TERCİHLERİNİN YÖNETİLMESİ VE REDDEDİLMESİ
Kullanıcılar web sitemize ilk giriş yaptıklarında karşılarına çıkan **"Çerez Tercih Paneli"** üzerinden zorunlu olmayan (analitik ve tercih) çerezleri diledikleri zaman kabul edebilir veya reddedebilirler.

Ayrıca tarayıcı ayarlarınız üzerinden de çerezleri tamamen silebilir veya engelleyebilirsiniz:
- **Google Chrome:** Ayarlar > Gizlilik ve Güvenlik > Çerezler ve Diğer Site Verileri.
- **Mozilla Firefox:** Seçenekler > Gizlilik ve Güvenlik > Çerezler ve Site Verileri.
- **Apple Safari:** Tercihler > Gizlilik > Çerezleri ve Web Sitesi Verilerini Engelle.
- **Microsoft Edge:** Ayarlar > Tanımlama Bilgileri ve Site İzinleri.

*Not: Zorunlu çerezlerin tarayıcı ayarlarından tamamen engellenmesi halinde HOChess.com üzerinde oturum açılamayacak ve gerçek zamanlı satranç maçlarına katılım sağlanamayacaktır.*
