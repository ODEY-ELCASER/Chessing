# HOCHESS.COM ADİL OYUN (ANTI-CHEAT) VE GÜVENLİK SPESİFİKASYONU

**Proje:** HOChess.com  
**Versiyon:** 1.0.0  
**Tarih:** 16 Kasım 2026  
**Güvenlik Seviyesi:** Kritik / Üretim Standardı  

---

## 1. HİLE TESPİT SİSTEMİ MİMARİSİ (FAIR-PLAY DETECTION PIPELINE)

HOChess.com, hile tespitinde tek bir veriye bağımlı kalmayan, çok katmanlı (multi-layered) bir istatistiksel ve yapay zeka analiz motoru kullanır. Sistem, oyuncuların hamlelerini arka planda asenkron kuyruklar (RabbitMQ / BullMQ) vasıtasıyla Stockfish 16+ motoruyla kıyaslar.

```
[Bitmiş Oyun PGN] 
       │
       ▼
[RabbitMQ / Redis Queue] 
       │
       ▼
[Stockfish Worker Pods (Depth 18-22)]
       │
       ├─► 1. Centipawn Loss (ACPL) Analizi
       ├─► 2. T1/T2/T3 Hamle Eşleşme Oranı
       ├─► 3. Hamle Süresi Standart Sapması (Time Variance)
       └─► 4. Sekme / Tarayıcı Odağı Telemetrisi (Client Telemetry)
       │
       ▼
[Kombine Hile Şüphe Skoru (Risk Score: 0.0 - 1.0)]
       │
       ├─► Skor > 0.85: Otomatik Karantina / Ban + Reyting İadesi
       ├─► 0.65 < Skor <= 0.85: Şüpheli Havuz (Human Mod Review Queue)
       └─► Skor <= 0.65: Temiz (Clean)
```

---

## 2. TEMEL HİLE TESPİT METRİKLERİ

### 2.1. Ortalama Santipiyon Kaybı (ACPL - Average Centipawn Loss)
Satranç motorunun her hamle için belirlediği "en iyi hamle" ile oyuncunun yaptığı hamle arasındaki puan farkına santipiyon kaybı (CPL) denir ($1 \text{ Piyon} = 100 \text{ Santipiyon}$).
- **İnsan Oyuncu Referans Skoru:**
  - 1000 - 1400 Reyting: 60 - 90 ACPL
  - 1500 - 1900 Reyting: 35 - 55 ACPL
  - 2000 - 2400 Reyting (Usta Seviyesi): 20 - 35 ACPL
  - 2700+ Büyükusta (Carlsen, Nakamura): 12 - 20 ACPL
- **Şüphe Eşiği:** 1500 reytinge sahip bir oyuncunun birden fazla maçta ardı ardına **8 - 14 ACPL** seviyesinde oynaması matematiksel olarak imkansıza yakındır ve sistem tarafından derhal yüksek öncelikli alarma geçirilir.

### 2.2. T1 ve T2/T3 Hamle Eşleşme Oranları (Engine Move Match Rate)
- **T1:** Motorun seçtiği 1. en iyi hamle ile birebir aynı oynama yüzdesi.
- **T2 / T3:** Motorun 2. veya 3. sıradaki tercihiyle örtüşme yüzdesi.
- **Kritik Eşik:** Taktik ve karmaşık taş değişimlerinin olduğu 30+ hamlelik bir oyunda T1 eşleşmesinin %88'in üzerinde olması (özellikle kritik savunma veya sessiz hamlelerde) hile karinesidir.

### 2.3. Hamle Süresi Dağılımı (Move Time Variance & Standard Deviation)
- **Doğal İnsan Hamle Ritmi:** İnsanlar tek yasal hamle olan konumlarda (örn. zorunlu şah kaçışı veya taş geri alma) 0.3 - 1 saniyede oynarken; karmaşık taktik açmazlarda 20 - 45 saniye düşünür. Standart sapma ($\sigma_t$) çok yüksektir.
- **Yapay / Bot Hamle Ritmi:** İkinci bir ekrandan veya harici motordan hamle kopyalayan oyuncular, zorunlu hamlelerde dahi pozisyonu motora girmek ve çıktıyı okumak için neredeyse sabit bir gecikmeyle (örn. 2.8 sn $\pm 0.4$ sn) oynarlar. Sabit süreli hamle ritmi en güçlü hile indikatörlerindendir.

### 2.4. İstemci Sekme ve Odak Telemetrisi (Client Focus Telemetry)
Web tarayıcısında çalışan HOChess istemcisi, W3C standartlarındaki `document.visibilityState` ve `window.onblur` / `window.onfocus` olaylarını dinler:
- Oyuncunun hamle sırası kendisine geçtiğinde düzenli olarak başka bir sekme/uygulamaya geçmesi (Stockfish veya analiz arayüzüne bakılması) ve hamleden 1 saniye önce sayfaya geri dönmesi kaydedilir.
- Bu davranışın tek bir maçta 5 defadan fazla tekrarlanması telemetri şüphe katsayısını 3 katına çıkarır.

---

## 3. ADİL İADE MEKANİZMASI (AUTOMATED RATING RESTITUTION)

Bir hesabın hile nedeniyle banlanması durumunda mağdur olan oyuncuların hakları şu algoritma ile telafi edilir:
1. Hileli kullanıcının son **30 gün** içinde oynadığı tüm dereceli maçlar taranır.
2. Hileli kullanıcıya yenilen veya berabere kalan tüm temiz rakipler tespit edilir.
3. Rakiplerin o maçlarda kaybettikleri puanlar, güncel reytinglerine otomatik olarak eklenir.
4. İlgili kullanıcılara otomatik sistem bildirimi gönderilir:
   > *"Son maçlarınızdan birindeki rakibinizin Fair-Play kurallarını ihlal ettiği tespit edilmiş ve hesabınıza +14 puan iade edilmiştir."*

---

## 4. ALTYAPI VE AĞ GÜVENLİĞİ ÖNLEMLERİ

- **DDoS ve Flood Koruması:** Cloudflare WAF kuralları + Nginx / Fastify rate limiting. İstemci başına saniyede en fazla 20 WebSocket mesajı kabul edilir.
- **Parola Koruması:** Argon2id (Memory-hard kriptografik hashleme).
- **CSRF Koruması:** Çift Gönderimli Çerez (Double-Submit Cookie) ve `SameSite=Strict` bayrakları.
- **SQL Injection & XSS Savunması:** Prisma / Drizzle ORM ile parametrik sorgulama; React tabanlı JSX otomatik XSS sanitizasyonu ve DOMPurify entegrasyonu.
