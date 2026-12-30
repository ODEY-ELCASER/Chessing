# ♟️ Chessing — Gerçek Zamanlı 2D & 3D Çevrim İçi Satranç Platformu

**Canlı Çalışan Adres (Production):** 👉 [https://chessing-phi.vercel.app/](https://chessing-phi.vercel.app/)

Chessing; oyuncuların gerçek zamanlı olarak çevrim içi satranç oynayabildiği, 2D ve gerçekçi 3D tahta görünümleri arasında anlık geçiş yapabildiği, yapay zekaya karşı pratik yapabildiği, maç sonrasında **Stockfish 18 (WASM)** motoru ile hamle analizi ve doğruluk yüzdesi alabildiği, arkadaşlık ve sohbet sistemine sahip çok dilli bir web satranç platformudur.

---

## 📋 İçindekiler

- [Proje Ne Yapar? (Temel Özellikler)](#-proje-ne-yapar-temel-özellikler)
- [Nasıl Çalışır? (Sistem Mimarisi ve Akış)](#-nasıl-çalışır-sistem-mimarisi-ve-akış)
- [Proje Klasör Yapısı (Monorepo)](#-proje-klasör-yapısı-monorepo)
- [Kullanılan Teknolojiler](#-kullanılan-teknolojiler)
- [Yerel Kurulum ve Çalıştırma](#-yerel-kurulum-ve-çalıştırma)
- [Ekip Üyeleri ve Katkı Dağılımı](#-ekip-üyeleri-ve-katkı-dağılımı)

---

## 🎯 Proje Ne Yapar? (Temel Özellikler)

### 1. Oynanış, 2D & 3D Tahta Deneyimi
- **Özelleştirilebilir 2D Tahta:** 5 farklı taş stili (*Klasik Staunton, Modern Neo, Altın & Fildişi, Minimalist, Cam*) ve 6 farklı tahta teması (*Turnuva Yeşili, Ceviz Ahşap, Okyanus Mavi, Gece Zümrüt, Karbon Gri, Cam Tahta*).
- **Gerçekçi 3D Tahta (Three.js):** Maç içinde tek tıkla 2D ↔ 3D geçişi, yüksek kontrastlı ahşap/mermer malzeme ve çok parçalı özel yontulmuş 3D taş modelleri, Beyaz/Siyah/Serbest 3D kamera açıları.
- **Akıcı Satranç Kontrolleri:** Sıfır gecikmeli sürükle-bırak (drag & drop), tıklayarak hamle, ön hamle (*premove*), sağ tıkla ok çizme ve kare işaretleme, piyon terfi seçimi, ses efektleri (hamle, alış, şah, mat, süre uyarısı), Odak Modu ve maç içi ayar menüsü.

### 2. Çevrim İçi Eşleştirme, Arkadaşlık ve Sosyal Özellikler
- **ELO Tabanlı Otomatik Eşleştirme (Matchmaking):** Seçilen süre kontrolüne göre (Bullet, Blitz, Rapid) yakın ELO aralığındaki rakipleri gerçek zamanlı eşleştirme ve bekleme ekranı.
- **Özel Davet Odaları ve Arkadaş Maçları:** Oda kodu oluşturup paylaşarak arkadaşla oynama, arkadaş maçlarında **ELO'lu / ELO'suz** seçimi.
- **Canlı İzleyici Modu (Spectator) & Yeniden Bağlanma:** Devam eden maçları anlık izleme, maç içi sohbet (çok dilli küfür filtresi), bağlantı kopması durumunda geri sayımlı yeniden bağlanma koruması.
- **Arkadaş Listesi ve Gerçek Zamanlı Mesajlaşma:** Oyuncu arama, takipleşme, karşılıklı arkadaşlarla anlık sohbet, doğrudan maç daveti, kullanıcı adı değiştirme, profil fotoğrafı yükleme ve istatistik gizlilik ayarları.
- **Liderlik Tablosu:** Genel ve süre kategorilerine göre canlı ELO sıralaması.

### 3. Yapay Zeka (PvE) ve Stockfish 18 Maç Analizi
- **Yapay Zeka Antrenmanı (PvE):** Maç öncesi seçilen ve maç boyunca kilitlenen 3 zorluk seviyesi (*Başlangıç, Orta, Usta*), taraf seçimi (*Beyaz, Siyah, Rastgele*) ve arayüzü dondurmayan **Web Worker** üzerinde çalışan minimax motoru.
- **Stockfish 18 WASM Maç İnceleme:** Her tamamlanan maç sonrası tarayıcı içinde çalışan Stockfish 18 ile pozisyon değerlendirmesi, hamle sınıflandırması (*Kitap Hamlesi, En İyi, Mükemmel, İyi, Şüpheli, Hata, Büyük Hata*), oyuncu doğruluk yüzdesi (%), PGN kopyalama/indirme.
- **ECO Açılış Tanıma:** 54 tanımlı satranç açılışı ve varyantı; masaüstü maç ekranında canlı açılış şeridi (odak modunda otomatik gizlenir) ve kitap hamlesi tespiti.

### 4. Çok Dilli Destek (9 Dil)
Arayüzün tamamı ve 54 satranç açılış ismi aşağıdaki 9 dilde eksiksiz desteklenir (Arapça için otomatik `RTL` yön desteği dahil):
- **Türkçe (`TR`)**, **English (`EN`)**, **العربية (`AR`)**, **Русский (`RU`)**, **中文 (`ZH`)**, **Deutsch (`DE`)**, **Français (`FR`)**, **한국어 (`KO`)**, **Kurdî (`KU`)**.

### 5. Güvenlik ve Performans
- **Güvenlik:** Supabase JWT doğrulama (`jose`), PostgreSQL Row-Level Security (RLS), `helmet` + CSP/HSTS güvenlik başlıkları, `zod` girdi doğrulama, Upstash Redis tabanlı hız sınırlama (*rate limiting*), çok dilli küfür/uygunsuz içerik filtresi, dosya yükleme kısıtlamaları ve sunucu taraflı hamle doğrulama (anti-cheat).
- **Performans:** Vite vendor chunk bölme + `React.lazy` ile kod bölme (3D Three.js yalnızca 3D moda geçildiğinde yüklenir), izole maç saati bileşeni, `React.memo` tahta, API istekleri için SWR/TTL bellek önbelleği ve backend'de bloklamayan sıralı veritabanı hamle kaydı.

---

## ⚙️ Nasıl Çalışır? (Sistem Mimarisi ve Akış)

```mermaid
flowchart LR
  User["Kullanıcı Tarayıcısı\n(React 19 + Vite + Tailwind + Three.js)"]
  Worker["Web Worker\n(PvE Bot & Stockfish 18 WASM)"]
  Vercel["Vercel CDN\n(Frontend Statik Dağıtım)"]
  Railway["Railway Backend\n(Express 5 REST API + Socket.IO)"]
  Supabase["Supabase\n(Auth + PostgreSQL + Storage)"]
  Redis["Upstash Redis\n(Rate Limit & Socket.IO Adapter)"]

  User <-->|"HTTPS (Statik Dosyalar)"| Vercel
  User <-->|"Mesajlaşma (Ana Thread'i Bloklamaz)"| Worker
  User <-->|"REST API (JWT)"| Railway
  User <-->|"WebSocket (Hamle, Saat, Sohbet, Eşleştirme)"| Railway
  User <-->|"Google OAuth / E-posta Giriş"| Supabase
  Railway <-->|"Prisma ORM (PostgreSQL)"| Supabase
  Railway <-->|"Hız Sınırlama & Durum"| Redis
```

### Adım Adım Çalışma Mantığı
1. **Kimlik Doğrulama (Auth):** Kullanıcı e-posta/şifre (çift şifre doğrulamalı kayıt) veya **Google OAuth** ile Supabase Auth üzerinden giriş yapar. Tarayıcıda tutulan JWT, hem REST isteklerinde (`Authorization: Bearer`) hem de Socket.IO el sıkışmasında backend'e iletilir ve sunucuda `jose` ile doğrulanır.
2. **Eşleştirme ve Oda Kurulumu:** Kullanıcı lobide bir süre kontrolü seçip maç aradığında Socket.IO üzerinden eşleştirme kuyruğuna alınır. Uygun ELO aralığında rakip bulunduğunda sunucu yeni bir `GameSession` başlatır, iki oyuncuyu ortak odaya alır ve başlangıç durumunu yayınlar.
3. **Gerçek Zamanlı Hamle ve Saat Senkronizasyonu:**
   - Oyuncu 2D veya 3D tahtada hamle yaptığında arayüz hamleyi anında (iyimser / *optimistic*) gösterir ve `game:makeMove` olayını sunucuya yollar.
   - Backend, hamlenin kurallara uygunluğunu `chess.js` ile doğrular, sunucu saatinden geçen süreyi hesaplar ve `game:moveConfirmed` olayını her iki oyuncuya ve izleyicilere anında yayınlar.
   - Hamle kaydı (PostgreSQL `INSERT`), maç bazlı asenkron bir yazma kuyruğu üzerinden arka planda işlenir; böylece veritabanı gecikmesi oyun akışını yavaşlatmaz.
4. **Maç Sonu, ELO ve Analiz:** Şah mat, süre dolumu, terk veya beraberlik durumunda backend kuyruktaki hamlelerin yazılmasını tamamlar, maç ELO'lu ise yeni ELO puanlarını hesaplayıp veritabanına işler ve sonuç modalını tetikler. Kullanıcı "Maçı İncele" dediğinde tarayıcıdaki **Stockfish 18 WASM** motoru her hamleyi analiz ederek sınıflandırır.

---

## 📁 Proje Klasör Yapısı (Monorepo)

```text
Chessing/
├── apps/
│   ├── frontend/          # React 19 + Vite 6 + Tailwind 4 + Three.js + Stockfish 18 WASM
│   │   ├── public/stockfish/   # Stockfish 18 WASM motor dosyaları
│   │   └── src/
│   │       ├── components/     # Sayfalar (Home, Lobby, GameRoom, Practice, Review, Friends, Profile, Leaderboard) & 2D/3D Tahta
│   │       └── lib/            # API (SWR cache), Socket, i18n (9 dil), ECO openings, PvE bot worker, ses & tema
│   └── backend/           # Express 5 + Socket.IO 4 + Prisma 7 + Vitest
│       ├── prisma/             # PostgreSQL veritabanı şeması ve migration'lar
│       ├── src/                # REST rotaları, GameManager, Matchmaking, Auth, Security, Chat/Profanity
│       └── tests/              # 10 test dosyası / 37 otomatik backend testi
├── packages/
│   └── shared/            # Frontend ve Backend arasında paylaşılan TypeScript DTO & protokol tipleri
├── vercel.json            # Vercel dağıtım, SPA yönlendirme ve güvenlik başlıkları (CSP, HSTS)
└── railway.json           # Railway backend dağıtım yapılandırması
```

---

## 🛠️ Kullanılan Teknolojiler

| Katman | Teknolojiler |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS 4, Three.js, Socket.IO Client, `chess.js`, Lucide React, Stockfish 18 WASM |
| **Backend** | Node.js (≥22), Express 5, TypeScript, Socket.IO 4, `chess.js`, Prisma ORM 7, `zod`, `jose`, `helmet`, `pino` |
| **Veritabanı & Altyapı** | Supabase (PostgreSQL, Auth, Storage, RLS), Upstash Redis (`@upstash/ratelimit`, `@socket.io/redis-adapter`) |
| **Test & Kalite** | Vitest 5, Supertest, Prettier, TypeScript Strict Typecheck (37/37 backend testi) |
| **Canlı Yayın (Deployment)** | Vercel (Frontend — `https://chessing-phi.vercel.app/`), Railway (Backend) |

---

## 💻 Yerel Kurulum ve Çalıştırma

### Gereksinimler
- **Node.js** `>= 22.0.0` ve **npm**
- Supabase projesi (Auth + PostgreSQL) ve isteğe bağlı Upstash Redis bilgileri

### 1. Bağımlılıkları Yükleme
```bash
git clone https://github.com/ODEY-ELCASER/Chessing.git
cd Chessing
npm install
```

### 2. Ortam Değişkenlerini Ayarlama
- `apps/backend/.env` içine veritabanı (`DATABASE_URL`), Supabase JWT/URL ve CORS ayarlarını ekleyin.
- `apps/frontend/.env` içine `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` ve `VITE_API_URL` değerlerini ekleyin.

### 3. Geliştirme Sunucularını Başlatma
```bash
# Ortak tipleri derle
npm run build:shared

# Terminal 1: Backend (http://localhost:4000)
npm run dev:backend

# Terminal 2: Frontend (http://localhost:5173)
npm run dev:frontend
```

### 4. Test ve Tip Kontrolü
```bash
npm run typecheck      # Tüm çalışma alanlarında TypeScript doğrulaması
npm run test:backend   # 37 otomatik backend entegrasyon ve birim testi
npm run build:frontend # Production frontend derlemesi
```

---

## 👥 Ekip Üyeleri ve Katkı Dağılımı

> **Geliştirme Ortamı Notu:** Ekip üyemiz **Harun Yahya İlcihan**'ın kendi kişisel bilgisayarı bulunmadığı için, geliştirme sürecini **Odey El-Caser** ile aynı bilgisayar üzerinden ortaklaşa yürütmüştür. Bu nedenle GitHub üzerindeki commit geçmişi tek hesap (`ODEY-ELCASER`) altında görünmektedir; aşağıdaki tablo gerçek görev ve katkı dağılımını yansıtmaktadır.

| Ekip Üyesi | Sorumluluk Alanı | Sunulan Katkılar |
| :--- | :--- | :--- |
| **HARUN YAHYA İLCİHAN** | **Frontend Arayüzü & 3D Tasarım** | • Tüm web arayüzünün (Ana Sayfa, Lobi, Maç Odası, Yapay Zeka Pratiği, Maç İnceleme, Arkadaşlar/Sohbet, Liderlik Tablosu, Profil ve Giriş/Kayıt ekranları) React & Tailwind CSS ile tasarlanması ve geliştirilmesi<br>• Özelleştirilebilir 2D satranç taş stilleri (Staunton, Neo, Altın & Fildişi, Minimalist, Cam) ve 2D tahta temaları<br>• Three.js tabanlı 3D satranç tahtası, gerçekçi malzeme/kontrast ayarları ve çok parçalı 3D taş tasarımı<br>• Sürükle-bırak (drag & drop), ön hamle (*premove*), sağ tık ok/kare işaretleme, Odak Modu, maç içi ayar menüsü ve responsive kullanıcı deneyimi |
| **ODEY EL-CASER** (`@ODEY-ELCASER`) | **Backend, Veritabanı, Güvenlik, Yapay Zeka, Performans & DevOps** | • Express 5 REST API ve Socket.IO 4 gerçek zamanlı oyun, eşleştirme (matchmaking), arkadaşlık, sohbet ve izleyici sunucusu mimarisi<br>• Sunucu taraflı satranç kural/saat motoru (`GameManager`), ELO derecelendirme sistemi ve bloklamayan asenkron hamle kayıt kuyruğu<br>• Prisma ORM şeması, Supabase (PostgreSQL, Google OAuth & E-posta Auth, Storage, RLS) ve Upstash Redis entegrasyonu<br>• Güvenlik sıkılaştırması (JWT doğrulama, CSP/HSTS başlıkları, `zod` doğrulama, rate limiting, çok dilli küfür filtresi)<br>• Stockfish 18 WASM maç analizi, ECO açılış veritabanı, Web Worker PvE motoru, 9 dilli `i18n` altyapısı, paket/önbellek performans optimizasyonları<br>• 37 otomatik backend testi (Vitest + Supertest) ile Vercel & Railway canlı yayın süreçleri |
