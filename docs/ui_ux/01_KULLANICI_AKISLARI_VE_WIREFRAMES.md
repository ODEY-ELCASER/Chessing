# HOCHESS.COM KULLANICI DENEYİMİ (UI/UX) BELGELERİ, KULLANICI AKIŞLARI VE WİREFRAME TASLAKLARI

**Proje:** HOChess.com  
**Versiyon:** 1.0.0  
**Tarih:** 16 Kasım 2026  
**Tasarım Dili:** Dark Slate & Emerald Accent / Modern Chess UI  

---

## 1. KULLANICI AKIŞ ŞEMASI (USER FLOW DIAGRAM)

Aşağıdaki akış, bir oyuncunun platforma girişinden oyun sonu analizine kadar olan tüm yolculuğunu modeller:

```
[Ziyaretçi Ana Sayfaya Gelir]
           │
           ├─► [Kayıt Ol / Giriş Yap] ──► [E-posta / 2FA Doğrulama]
           │                                      │
           └─► [Misafir Olarak Devam Et] ◄────────┘
                           │
                           ▼
                  [LOBİ / DASHBOARD]
                           │
       ┌───────────────────┼───────────────────┐
       │                   │                   │
[Hızlı Eşleşme (1,3,10)] [Açık Meydan Oku]   [Günlük Bulmaca]
       │                   │                   │
       └─────────┬─────────┘                   ▼
                 │                      [Bulmaca Ekranı]
                 ▼
       [Eşleştirme Kuyruğu] (Matchmaking Queue)
                 │
                 ▼
       [OYUN ODASI (GAME ROOM)]
                 │
                 ├─► Hamle Yapma & Zamanlayıcı Geri Sayımı
                 ├─► Oyun İçi Chat / Emoji Tepkileri
                 ├─► Beraberlik Teklifi / Çekilme (Resign)
                 │
                 ▼
       [OYUN SONU MODALI] (Game Over Dialog)
                 │
       ┌─────────┴─────────┐
       │                   │
[Rövanş Teklifi]   [ANALİZ TAHTASINA GİT]
                           │
                           ▼
                 [DERİN ANALİZ EKRANI]
                 - Stockfish Eval Bar (+2.4)
                 - Doğruluk Skoru (%86.2)
                 - Hata / Blunder Raporu
```

---

## 2. DETAYLI WİREFRAME TASLAKLARI

### 2.1. Ekran 1: Lobi ve Hızlı Eşleşme (Lobby / Quick Match Wireframe)

Lobi ekranı; kullanıcının en fazla 2 tıkla maç bulabilmesini sağlayacak şekilde, dikkat dağıtmayan bir grid yapısıyla kurgulanmıştır.

```
+----------------------------------------------------------------------------------------------------+
|  [H] HOChess.com    [Oyna v]   [Bulmacalar]   [Turnuvalar]   [Analiz]        [@Grandmaster_TR] (1842) |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|  +----------------------------------------------------+  +--------------------------------------+  |
|  |                HIZLI EŞLEŞME (QUICK PAIRING)       |  |          GÜNÜN BULMACASI             |  |
|  +----------------------------------------------------+  +--------------------------------------+  |
|  |  [ 1 + 0 ]       [ 1 + 1 ]       [ 2 + 1 ]         |  |   [   8x8 Mini Satranç Tahtası   ]   |  |
|  |   Bullet          Bullet          Bullet           |  |   Siyah oynar ve 2 hamlede mat eder  |  |
|  |                                                    |  |                                      |  |
|  |  [ 3 + 0 ]       [ 3 + 2 ]       [ 5 + 3 ]         |  |   Bulmaca Puanı: 1950                |  |
|  |    Blitz       (Popüler Blitz)    Blitz            |  |   [ Bulmacayı Çöz ]                  |  |
|  |                                                    |  +--------------------------------------+  |
|  |  [ 10 + 0 ]      [ 15 + 10 ]     [ 30 + 0 ]        |                                            |
|  |    Rapid           Rapid         Classical         |  +--------------------------------------+  |
|  |                                                    |  |         CANLI TURNUVALAR             |  |
|  |  [ + Özel Meydan Okuma Oluştur ]                   |  +--------------------------------------+  |
|  +----------------------------------------------------+  | * Cuma Akşamı Blitz Arenası (20:00)  |  |
|                                                          | * Hafta Sonu Rapid Kupası            |  |
|  +----------------------------------------------------+  +--------------------------------------+  |
|  |        AÇIK MEYDAN OKUMALAR (OPEN CHALLENGES)      |                                            |
|  +----------------------------------------------------+  +--------------------------------------+  |
|  | Oyuncu         | Reyting | Zaman  | Mod   | Katıl  |  |           LİDERLİK TABLOSU           |  |
|  |----------------|---------|--------|-------|--------|  +--------------------------------------+  |
|  | MagnusFan_99   | 1740    | 3+2    | Rated | [Katıl]|  | 1. GM_Magnus     2840                |  |
|  | ChessMasterTR  | 2105    | 5+0    | Rated | [Katıl]|  | 2. Hikaru_Style  2815                |  |
|  | RookieKnight   | 1350    | 10+0   | Cas.  | [Katıl]|  | 3. Anatoly_77    2790                |  |
|  +----------------------------------------------------+  +--------------------------------------+  |
+----------------------------------------------------------------------------------------------------+
```

---

### 2.2. Ekran 2: Canlı Oyun Ekranı (Live Game Board Wireframe)

Tahta ekranın merkezinde odak noktasıdır. Saatler, oyuncu avatarları, hamle notasyonu ve kontroller ergonomik olarak yerleştirilmiştir.

```
+----------------------------------------------------------------------------------------------------+
|  [H] HOChess.com               Oyun ID: #gm_78324a  (Blitz 3+2 Dereceli)                [Ses] [Ayar]|
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|    +-----------------------------+   +-----------------------------------------------------------+ |
|    | [Avatar] Rakip_Oyuncu (1820)|   | HAMLE GEÇMİŞİ (PGN)                 [Sohbet] [Notlar]     | |
|    | Bayrak: TR   Materyal: +1   |   +-----------------------------------------------------------+ |
|    +-----------------------------+   | 1. e4        e5                                           | |
|    | SAAT:  [  02 : 45  ]        |   | 2. Nf3       Nc6                                          | |
|    +-----------------------------+   | 3. Bb5       a6    (İspanyol Açılışı)                     | |
|    |                             |   | 4. Ba4       Nf6                                          | |
| 8  | r   .   b   q   k   b   .   r |   | 5. O-O       Be7                                          | |
| 7  | .   p   p   p   .   p   p   p |   | 6. Re1       b5                                           | |
| 6  | p   .   n   .   .   n   .   . |   | 7. Bb3       d6                                           | |
| 5  | .   p   .   .   p   .   .   . |   | 8. c3        O-O                                          | |
| 4  | B   .   .   .   P   .   .   . |   +-----------------------------------------------------------+ |
| 3  | .   .   P   .   .   N   .   . |   | OYUN KONTROLLERİ                                          | |
| 2  | P   P   .   P   .   P   P   P |   | [ 1/2 Beraberlik Teklif Et ]     [ FFF Terk Et (Resign) ] | |
| 1  | R   N   B   Q   .   R   K   . |   | [ +15s Süre Hediye Et ]                                   | |
|    | a   b   c   d   e   f   g   h |   +-----------------------------------------------------------+ |
|    +-----------------------------+   | CANLI OYUN SOHBETİ                                        | |
|    | SAAT:  [  01 : 18  ]        |   | Rakip: İyi şanslar!                                       | |
|    +-----------------------------+   | Sen: Teşekkürler, sana da!                                | |
|    | [Avatar] Sen: Grandmaster_TR|   | [Mesaj yazın...]                            [Gönder]      | |
|    | Reyting: 1842  Materyal: 0  |   +-----------------------------------------------------------+ |
|    +-----------------------------+                                                                 |
+----------------------------------------------------------------------------------------------------+
```

---

### 2.3. Ekran 3: Analiz Tahtası ve Değerlendirme Çubuğu (Analysis Board Wireframe)

Oyun sonrasında veya bağımsız analiz modunda Stockfish motorunun hamle hamle derin analizini sunar.

```
+----------------------------------------------------------------------------------------------------+
|  [H] HOChess.com                DERİN OYUN ANALİZİ (Stockfish 16 - Derinlik: 28)       [PGN İndir]  |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
| [EVAL] +-----------------------------+  +--------------------------------------------------------+ |
| |+3.2| | 8  r   .   .   q   .   r   k |  | DOĞRULUK SKORLARI (ACCURACY)                            | |
| |    | | 7  p   b   p   .   .   p   p |  | Sen (Beyaz):     %88.4  (Harika Oyun)              | |
| |    | | 6  .   p   .   .   p   .   . |  | Rakip (Siyah):   %71.2  (Tutarsız Oyun)            | |
| |    | | 5  .   .   .   .   .   .   . |  +--------------------------------------------------------+ |
| |====| | 4  .   .   B   P   n   .   . |  | HAMLE KALİTESİ SINIFLANDIRMASI (MOVE CLASSIFICATION)   | |
| |    | | 3  .   .   .   .   .   N   . |  | !! Mükemmel (Brilliant) :  1       0                | |
| |    | | 2  P   P   P   .   .   P   P |  | !  En İyi Hamle (Best)  : 18      12                | |
| |    | | 1  R   .   .   Q   .   R   K |  | ?! Belirsiz (Inaccuracy):  2       4                | |
| |-0.0| |    a   b   c   d   e   f   g |  | ?  Hata (Mistake)       :  1       3                | |
|        +-----------------------------+  | ?? Ağır Hata (Blunder)   :  0       2 (Kritik)       | |
|        (Tahtada En İyi Hamle Yeşil Ok)  +--------------------------------------------------------+ |
|        (Hatalı Hamle Kırmızı Ok İle)    | MOTOR ANALİZİ VE EN İYİ VARYANT                        | |
|                                         | 18. Bxf7+! Kxf7 19. Ng5+ Kg8 20. Qxg4 (+3.42)          | |
| [ |<< Başa ]  [ < Geri ]  [ İleri > ]   | "Fil fedası siyah şahın savunmasını tamamen yıkar."    | |
+----------------------------------------------------------------------------------------------------+
```

---

### 2.4. Ekran 4: Kullanıcı Profili ve İstatistik Paneli (User Profile Wireframe)

```
+----------------------------------------------------------------------------------------------------+
|  [H] HOChess.com / Profil / @Grandmaster_TR (Türkiye)             [Profili Düzenle] [Ayarlar]      |
+----------------------------------------------------------------------------------------------------+
|                                                                                                    |
|  +---------------------------------------+  +---------------------------------------------------+  |
|  | [Büyük Avatar]  Grandmaster_TR        |  | REYTİNG GEÇMİŞİ GRAFİĞİ (SON 90 GÜN)              |  |
|  | Katılım: Mart 2026   Rozet: [GOLD ÜYE] |  | 1900 |                  /\_/\                    |  |
|  | Fair-Play Durumu: %100 Temiz          |  | 1850 |           _/\_  /     \  /\                |  |
|  |---------------------------------------|  | 1800 |  /\_    _/    \/       \/  \               |  |
|  | Bullet : 1790 (RD: 45) - 420 Maç      |  | 1750 | /    \__/                    \             |  |
|  | Blitz  : 1842 (RD: 38) - 1.250 Maç    |  |      +------------------------------------------  |  |
|  | Rapid  : 1910 (RD: 60) - 180 Maç      |  |        Eylül          Ekim           Kasım         |  |
|  | Puzzle : 2150 (En Yüksek: 2210)       |  +---------------------------------------------------+  |
|  +---------------------------------------+                                                         |
|                                                                                                    |
|  +----------------------------------------------------------------------------------------------+  |
|  | SON OYNANAN MAÇLAR (RECENT GAMES)                                                            |  |
|  |----------------------------------------------------------------------------------------------|  |
|  | Sonuç | Rakip           | Mod   | Hamle | Tarih        | Puan Değişimi | İncele                  |  |
|  |-------|-----------------|-------|-------|--------------|---------------|-------------------------|  |
|  | [GAL] | ChessKnight_99  | 3+2   | 34    | Bugün 22:15  | +8 (1842)     | [Analiz Et] [PGN İndir] |  |
|  | [MAĞ] | Anatoly_Bot     | 5+0   | 42    | Dün 19:40    | -9 (1834)     | [Analiz Et] [PGN İndir] |  |
|  | [BER] | GM_Korkmaz      | 10+0  | 58    | 14.11.2026   | 0 (1843)      | [Analiz Et] [PGN İndir] |  |
|  +----------------------------------------------------------------------------------------------+  |
+----------------------------------------------------------------------------------------------------+
```

---

## 3. TASARIM SİSTEMİ (DESIGN SYSTEM SPECIFICATIONS)

- **Renk Paleti (Dark Theme / Slate & Chess Green):**
  - Arka Plan: `#0f172a` (Slate 900)
  - Kart ve Panel Zeminleri: `#1e293b` (Slate 800)
  - Kenarlıklar (Borders): `#334155` (Slate 700)
  - Açık Satranç Kareleri: `#eeeed2` (Krem / Warm Sand)
  - Koyu Satranç Kareleri: `#769656` (Klasik Satranç Yeşili)
  - Vurgu Rengi (Accent): `#10b981` (Emerald Green) ve `#3b82f6` (Blue Focus)
  - Kritik Hata (Blunder): `#ef4444` (Vibrant Red)
  - Mükemmel Hamle (Brilliant): `#06b6d4` (Cyan Spark)
- **Tipografi:**
  - Birincil Arayüz Fontu: `Inter`, `-apple-system`, `BlinkMacSystemFont`, `Segoe UI`, sans-serif.
  - Satranç Hamle Notasyonu ve Sayaç Fontu: `JetBrains Mono`, `Roboto Mono`, monospaced.
- **Duyarlı Tasarım (Responsive Breakpoints):**
  - Masaüstü ($>1200\text{px}$): Tahta solda 640x640px, sağda sekme paneli (380px).
  - Tablet ($768\text{px} - 1199\text{px}$): Tahta merkezde, alt tarafta yatay notasyon ve saatler.
  - Mobil ($<768\text{px}$): Tahta ekran genişliğine tam oturan (100vw), tek elle oynama ve tap-tap hamle yapma optimizasyonu.
