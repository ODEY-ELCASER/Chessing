# HOCHESS.COM ÜRÜN İHTİYAÇ DOKÜMANI (PRODUCT REQUIREMENTS DOCUMENT - PRD)

**Proje Adı:** HOChess.com  
**Versiyon:** 1.0.0  
**Tarih:** 16 Kasım 2026  
**Durum:** Onaylandı / Üretim Mimarisi  
**Yazar / Mimari:** HOChess Core Engineering & Product Team  

---

## 1. YÖNETİCİ ÖZETİ VE VİZYON
HOChess.com; küresel ölçekte herkese açık, ultra düşük gecikmeli (low-latency), modern, estetik ve tavizsiz bir hile karşıtı (fair-play) altyapıya sahip yeni nesil çevrimiçi satranç platformudur. 

Temel hedefler:
- Herhangi bir üçüncü parti eklentiye ihtiyaç duymadan modern web tarayıcılarında 60 FPS akıcı satranç deneyimi.
- Sunucu tarafında mutlak hamle doğrulaması (server-side move validation) ile manipülasyona kapalı mimari.
- Klasik ELO yerine zaman içindeki sapmaları ve volatiliteyi hesaplayan **Glicko-2** derecelendirme algoritması.
- Dinamik pencere genişletmeli (adaptive window) akıllı eşleştirme (matchmaking) motoru.

---

## 2. DESTEKLENEN ZAMAN KONTROLLERİ (TIME CONTROLS MATRIX)

Platformda standart olarak sunulacak zaman kontrolleri; başlangıç süresi (dakika) ve hamle başına artış süresi (saniye - Fischer Increment) parametreleriyle tanımlanır.

| Kategori | Zaman Kontrolü | Başlangıç Süresi | Hamle Artışı | Tahmini Maç Süresi | Açıklama / Hedef Kitle |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Bullet** | `1+0` | 60 sn | 0 sn | ~2 dakika | Ultra hızlı refleks oyuncuları |
| **Bullet** | `1+1` | 60 sn | 1 sn | ~3 dakika | Zaman sıkışmasını hafifleten bullet |
| **Bullet** | `2+1` | 120 sn | 1 sn | ~5 dakika | Taktik derinlikli bullet standardı |
| **Blitz** | `3+0` | 180 sn | 0 sn | ~6 dakika | En popüler gündelik yıldırım formatı |
| **Blitz** | `3+2` | 180 sn | 2 sn | ~8 dakika | FIDE resmi Blitz turnuva formatı |
| **Blitz** | `5+0` | 300 sn | 0 sn | ~10 dakika | Klasik blitz formatı |
| **Blitz** | `5+3` | 300 sn | 3 sn | ~14 dakika | Derin hesaplama gerektiren blitz |
| **Rapid** | `10+0` | 600 sn | 0 sn | ~20 dakika | En çok tercih edilen hızlı satranç |
| **Rapid** | `10+5` | 600 sn | 5 sn | ~25 dakika | Turnuva hazırlık formatı |
| **Rapid** | `15+10` | 900 sn | 10 sn | ~35 dakika | FIDE Rapid resmi standart formatı |
| **Classical**| `30+0` | 1800 sn | 0 sn | ~60 dakika | Pozisyonel derin çalışma maçları |
| **Custom** | Kullanıcı Tanımlı | 1-180 dk | 0-60 sn | Değişken | Özel meydan okumalar ve dostluk maçları |

---

## 3. DERECELENDİRME SİSTEMİ: GLICKO-2 MATEMATİĞİ

HOChess.com, klasik Arpad Elo sisteminin "oyuncunun form grafiğindeki belirsizliği" ve "uzun süre oynamamanın getirdiği reyting sapmasını" hesaba katamaması nedeniyle **Mark Glickman tarafından geliştirilen Glicko-2 sistemini** kullanır.

### 3.1. Temel Parametreler ve Anlamları
Her oyuncunun her kategori (Bullet, Blitz, Rapid, Classical) için üç temel değişkeni bulunur:
1. **Reyting ($R$):** Oyuncunun anlık satranç beceri seviyesi. Başlangıç: $R_0 = 1500$.
2. **Reyting Sapması ($RD$ - Rating Deviation):** Reytingin güvenilirlik aralığı. 
   - Düşük $RD$ (örn. 50-70): Oyuncunun gücünün çok kesin bilindiğini gösterir (az puan değişir).
   - Yüksek $RD$ (örn. 350): Yeni veya uzun süredir oynamayan oyuncu (puan hızla değişir).
   - Başlangıç: $RD_0 = 350$. Minimum sınır: $RD_{min} = 30$.
3. **Reyting Volatilitesi ($\sigma$ - Rating Volatility):** Oyuncunun performansındaki tutarlılık veya düzensizlik katsayısı. Başlangıç: $\sigma_0 = 0.06$. Sistem katsayısı: $\tau = 0.5$.

### 3.2. Zamanla Belirsizliğin Artması Formülü
Oyuncu aktif olmadığı her $t$ derecelendirme periyodunda $RD$ değeri şu formülle artarak 350 tavanına yaklaşır:
$$RD' = \min\left(\sqrt{RD^2 + c^2 \cdot t}, \; 350\right)$$
*(Burada $c$ katsayısı inaktivite hızını belirler; HOChess için $c = 63.2$)*

### 3.3. Adım Adım Hesaplama Algoritması
Bir maç tamamlandığında yeni reytinglerin hesaplanması şu adımlarla icra edilir:

**Adım 1: Glicko-2 Skalasına Dönüşüm**
$$\mu = \frac{R - 1500}{173.7178}, \quad \phi = \frac{RD}{173.7178}$$

**Adım 2: $g(\phi)$ ve Beklenen Skor $E(\mu, \mu_j, \phi_j)$ Fonksiyonları**
$$g(\phi_j) = \frac{1}{\sqrt{1 + \frac{3 \phi_j^2}{\pi^2}}}$$
$$E(\mu, \mu_j, \phi_j) = \frac{1}{1 + \exp\left(-g(\phi_j)(\mu - \mu_j)\right)}$$

**Adım 3: Varyans ($v$) ve Performans İyileşme Katsayısı ($\Delta$)**
$$v = \left[ g(\phi_j)^2 \cdot E(\mu, \mu_j, \phi_j) \cdot (1 - E(\mu, \mu_j, \phi_j)) \right]^{-1}$$
$$\Delta = v \cdot g(\phi_j) \cdot (s_j - E(\mu, \mu_j, \phi_j))$$
*(Burada $s_j \in \{1.0 \text{ (Galibiyet)}, 0.5 \text{ (Beraberlik)}, 0.0 \text{ (Mağlubiyet)}\}$)*

**Adım 4: Yeni Volatilite ($\sigma'$) Hesaplanması (Illinois / Newton-Raphson Metodu)**
$$f(x) = \frac{e^x (\Delta^2 - \phi^2 - v - e^x)}{2(\phi^2 + v + e^x)^2} - \frac{x - \ln(\sigma^2)}{\tau^2}$$
$f(x) = 0$ kökü bulunarak $\sigma' = e^{A/2}$ hesaplanır.

**Adım 5: Yeni $\phi'$ ve $\mu'$ Değerlerinin Standart Skalaya Geri Dönüşümü**
$$\phi^* = \sqrt{\phi^2 + {\sigma'}^2}$$
$$\phi' = \frac{1}{\sqrt{\frac{1}{{\phi^*}^2} + \frac{1}{v}}}$$
$$\mu' = \mu + {\phi'}^2 \cdot g(\phi_j) \cdot (s_j - E(\mu, \mu_j, \phi_j))$$
$$R_{yeni} = 173.7178 \cdot \mu' + 1500, \quad RD_{yeni} = 173.7178 \cdot \phi'$$

---

## 4. EŞLEŞTİRME (MATCHMAKING) ALGORİTMASI MANTIĞI

Eşleştirme kuyruğu (Matchmaking Queue), oyuncuların bekleme süresi ile maç kalitesi (yakın reyting) arasındaki dengeyi optimize eder.

### 4.1. Dinamik Tolerans Penceresi (Adaptive Rating Window)
Oyuncu sıraya girdiği andan ($t=0$) itibaren izin verilen azami reyting farkı ($\Delta R$) zamana bağlı olarak dinamik genişler:

```
[0 sn - 5 sn]   :  |R_kullanici - R_rakip| <= 50 puan
[5 sn - 15 sn]  :  |R_kullanici - R_rakip| <= 100 puan
[15 sn - 30 sn] :  |R_kullanici - R_rakip| <= 200 puan
[30 sn - 60 sn] :  |R_kullanici - R_rakip| <= 400 puan
[> 60 sn]       :  Havuzdaki en yakın adayla eşleştir veya bildirim göster.
```

### 4.2. Renk Dengesi Prensibi (Color Alternation Balancing)
Her oyuncunun profilinde son 10 maçının renk geçmişi tutulur:
$$\text{Color Balance} = N_{Beyaz} - N_{Siyah}$$
- Eğer $\text{Balance} > 0$ ise oyuncu Siyah renge önceliklendirilir.
- Eğer $\text{Balance} < 0$ ise oyuncu Beyaz renge önceliklendirilir.
- İki oyuncu eşleştiğinde renk dengesi daha bozuk olan tarafa uygun renk verilir.
- Her iki oyuncunun dengesi eşitse yazı-tura (kriptografik rastgelelik) atılır.
- Hiçbir oyuncuya üst üste 3 defadan fazla aynı renk verilmez.

### 4.3. Ağ Gecikmesi ve Güvenlik Filtresi
- **Maksimum Ağ Pingi Sınırı:** İki oyuncu arasındaki ağ gecikme farkı çok yüksekse (örn. biri 15ms, diğeri 450ms) lag eşitsizliğini önlemek için eşleştirme önceliği düşürülür.
- **Fair-Play Havuzu (Shadow Pooling):** Hakkında yoğun şüphe veya toksisite raporu bulunan oyuncular, normal havuz yerine arka planda yalnızca kendi benzeri şüpheli kullanıcılarla eşleştirilir.

---

## 5. BULMACA (TACTICAL PUZZLES) VE TURNUVA SİSTEMİ
1. **Bulmaca Motoru:** Kullanıcıların gerçek oyunlardaki kritik pozisyonlardan türetilen taktikleri çözdüğü ayrı bir Glicko-2 bulmaca reytingi barındırılır.
2. **Turnuva Formatları:**
   - **Arena Turnuvaları:** Belirli süre içinde (örn. 1 saat) kesintisiz maç arama, galibiyet serisi çarpanı (Win Streak: 2 puan, 3+ seri için 4 puan).
   - **İsviçre Sistemi (Swiss System):** FIDE resmi eşleştirme kurallarına uygun, puanı puana eşit rakiplerin tur usulü karşılaştığı resmi turnuvalar.
