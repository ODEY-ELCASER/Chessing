# HOCHESS.COM SİSTEM MİMARİSİ VE VERİTABANI ŞEMASI

**Proje:** HOChess.com  
**Versiyon:** 1.0.0  
**Tarih:** 16 Kasım 2026  
**Altyapı Sorumlusu:** Core Engineering & Infrastructure Group  

---

## 1. YÜKSEK SEVİYE SİSTEM MİMARİSİ (SYSTEM ARCHITECTURE)

HOChess.com, yüksek eşzamanlılığı (high concurrency) ve 10 ms altı sunucu içi yanıt süresini hedefleyen modüler bir mimari ile tasarlanmıştır.

```
       +-------------------------------------------------------------+
       |               Cloudflare Edge CDN & DDoS Shield             |
       +-------------------------------------------------------------+
                                      |
                      +---------------+---------------+
                      |                               |
       [HTTPS / REST API]                    [WSS / WebSockets]
                      |                               |
       +-----------------------------+ +-----------------------------+
       |   API Gateway / Auth Node   | |   Game Gateway WS Cluster   |
       |     (Fastify / Node.js)     | |  (Node.js / uWebSockets.js) |
       +-----------------------------+ +-----------------------------+
                      |                               |
                      +---------------+---------------+
                                      |
       +-------------------------------------------------------------+
       |         Redis 7.x Cluster (In-Memory State & Pub/Sub)       |
       |  - Active Game States (FEN)   - Player Clock Timers         |
       |  - Matchmaking Queues         - Cross-node broadcast bus    |
       +-------------------------------------------------------------+
               |                                             |
       +-----------------------------+               +---------------+
       | PostgreSQL 16 (Primary DB)  |               | Stockfish 16  |
       | - Users, Auth, Ratings      |               | Cloud Workers |
       | - Games Archive, Billing    |               | (Eval & Cheat)|
       +-----------------------------+               +---------------+
```

### Mimari Bileşenlerin Rolleri:
1. **Frontend:** Next.js (React 19), Tailwind CSS, Chessground (Lichess'in açık kaynaklı, donanım hızlandırmalı satranç tahtası motoru).
2. **Game Gateway (WebSockets):** `uWebSockets.js` tabanlı, bellek tüketimi minimum düzeyde olan çift yönlü gerçek zamanlı soket sunucuları.
3. **Redis Cluster:** Aktif maçların FEN durumları, saniyenin onda biri hassasiyetindeki saat sayaçları ve anlık eşleştirme kuyrukları RAM üzerinde yönetilir.
4. **PostgreSQL 16:** Kalıcı veriler, kullanıcı kimlikleri, oyunların PGN kayıtları, faturalar ve audit logları için ACID garantili ilişkisel veritabanı.
5. **Stockfish Analiz Kümesi:** Dockerize edilmiş ayrık CPU worker podları.

---

## 2. CANLI OYUN AKIŞI VE WEBSOCKET İLETİŞİM PROTOKOLÜ

Oyun esnasında istemci ile sunucu arasında JSON tabanlı ikili mesajlaşma protokolü yürütülür.

### 2.1. İstemciden Sunucuya Giden Mesajlar (Client -> Server)
```json
// 1. Hamle Yapma İsteği
{
  "action": "MAKE_MOVE",
  "gameId": "gm_98234a1b",
  "from": "e2",
  "to": "e4",
  "promotion": "q", // İsteğe bağlı: q, r, b, n
  "clientTimestamp": 1731789201502
}

// 2. Terk Etme (Resign)
{ "action": "RESIGN", "gameId": "gm_98234a1b" }

// 3. Beraberlik Teklifi / Kabulü
{ "action": "OFFER_DRAW", "gameId": "gm_98234a1b" }
{ "action": "ACCEPT_DRAW", "gameId": "gm_98234a1b" }
```

### 2.2. Sunucudan İstemciye Dönen Mesajlar (Server -> Client)
```json
// 1. Hamle Onayı ve Yeni Durum
{
  "event": "MOVE_CONFIRMED",
  "gameId": "gm_98234a1b",
  "san": "e4",
  "fen": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
  "whiteRemainingMs": 178450,
  "blackRemainingMs": 180000,
  "turn": "b",
  "isCheck": false
}

// 2. Kural Dışı Hamle Reddi (Security Alert)
{
  "event": "MOVE_REJECTED",
  "errorCode": "ILLEGAL_MOVE",
  "message": "King is in check or piece path blocked."
}

// 3. Oyun Sonu Bildirimi
{
  "event": "GAME_TERMINATED",
  "winner": "white",
  "reason": "CHECKMATE", // CHECKMATE, STALEMATE, RESIGNATION, TIMEOUT, INSUFFICIENT_MATERIAL
  "finalFen": "r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 4",
  "whiteRatingDelta": +12,
  "blackRatingDelta": -11
}
```

### 2.3. Sunucu Saat Yönetimi ve Gecikme Telafisi (Lag Compensation)
- Oyuncu saatleri **ASLA istemci tarayıcısında tutulmaz**. Sunucu, her hamle arasında geçen süreyi yüksek hassasiyetli `process.hrtime.bigint()` ile hesaplar.
- İstemcinin ağ gecikmesi düzenli aralıklarla gönderilen `PING/PONG` paketleriyle ölçülür (RTT - Round Trip Time).
- Ağ kaynaklı gecikmeler için oyuncuya hamle başına azami **150 ms** gecikme telafisi (lag compensation) hakkı tanınır; bu sınırın üzerindeki gecikmeler oyuncunun süresinden düşülür (sahte lag hilelerini engellemek amacıyla).

---

## 3. SUNUCU TARAFLI HAMLE DOĞRULAMASI (SERVER-SIDE VALIDATION)

Web güvenliğinin temel kuralı: **"İstemciye Asla Güvenme" (Zero Trust Client)**. Tarayıcıda JavaScript kodunun manipüle edilerek kural dışı hamle yapılması veya piyonun doğrudan vezire dönüştürülmesi gibi durumları engellemek için tüm kontroller sunucuda icra edilir.

### 3.1. Doğrulama Adımları (Validation Pipeline)
1. **Sıra Kontrolü:** Hamleyi gönderen kullanıcının token kimliği, o anki sıraya (`game.turn == 'w' ? game.whiteId : game.blackId`) uyuyor mu?
2. **Kural Uygunluğu:** Hamle sunucudaki sanal tahta kütüphanesinde (`chess.ts` / WASM engine) geçerli mi?
   - Taşın hareket yönü ve menzili doğru mu?
   - Yol üzerindeki kareler dolu mu?
   - Kendi taşını alma girişimi var mı?
   - Açmazdaki taş şahı açarak oynatıldı mı?
3. **Şah Tehdidi ve Özel Hamleler:**
   - Şah tehdidi altındayken yapılan hamle şahı kurtarıyor mu?
   - Rok hamlesi: Şah ve kale daha önce oynadı mı? Şahın geçtiği kareler tehdit altında mı?
   - Geçerken alma (En Passant): Rakip piyon iki kare sürdüğü hamlenin hemen ardındaki hamlede mi yapıldı?
4. **Oyun Sonu Algoritmaları:**
   - **Şah-Mat (Checkmate):** Şah tehdit altında ve hiçbir yasal hamle kalmamışsa.
   - **Pat (Stalemate):** Şah tehdit altında değil fakat hiçbir yasal hamle yoksa (Beraberlik).
   - **3 Konum Tekrarı (Threefold Repetition):** Aynı tahta konumu, aynı hamle sırası ve aynı rok haklarıyla 3 defa tekrar ettiyse (oyuncu talebiyle veya otomatik beraberlik).
   - **50 Hamle Kuralı:** Son 50 hamlede hiçbir piyon sürülmemiş ve hiçbir taş alınmamışsa.
   - **Yetersiz Materyal (Insufficient Material):** 
     - Şah vs Şah
     - Şah + Fil vs Şah
     - Şah + At vs Şah
     - Şah + Fil vs Şah + Fil (aynı renk karelerdeki filler)

---

## 4. DETAYLI VERİTABANI ŞEMASI (POSTGRESQL DDL)

Sistemin ilişkisel veri modeli PostgreSQL 16 standardına uygun olarak tasarlanmıştır:

```sql
-- 1. KULLANICILAR TABLOSU
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(32) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'USER' CHECK (role IN ('USER', 'MODERATOR', 'ADMIN', 'BOT')),
    is_verified BOOLEAN DEFAULT FALSE,
    is_banned BOOLEAN DEFAULT FALSE,
    ban_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. KULLANICI DERECELENDİRME (GLICKO-2) TABLOSU
CREATE TABLE user_ratings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category VARCHAR(20) NOT NULL CHECK (category IN ('BULLET', 'BLITZ', 'RAPID', 'CLASSICAL', 'PUZZLE')),
    rating DOUBLE PRECISION DEFAULT 1500.0,
    rating_deviation DOUBLE PRECISION DEFAULT 350.0,
    volatility DOUBLE PRECISION DEFAULT 0.06,
    games_played INTEGER DEFAULT 0,
    wins INTEGER DEFAULT 0,
    losses INTEGER DEFAULT 0,
    draws INTEGER DEFAULT 0,
    best_rating DOUBLE PRECISION DEFAULT 1500.0,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_user_category UNIQUE (user_id, category)
);

-- 3. OYUNLAR (GAMES) TABLOSU
CREATE TABLE games (
    id VARCHAR(32) PRIMARY KEY, -- Örn: 'gm_a7f932e1'
    white_user_id UUID REFERENCES users(id),
    black_user_id UUID REFERENCES users(id),
    category VARCHAR(20) NOT NULL,
    time_control VARCHAR(16) NOT NULL, -- Örn: '3+2', '10+0'
    is_rated BOOLEAN DEFAULT TRUE,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('WAITING', 'ACTIVE', 'FINISHED', 'ABORTED')),
    result VARCHAR(10) CHECK (result IN ('1-0', '0-1', '1/2-1/2', '*')),
    termination VARCHAR(30) CHECK (termination IN ('CHECKMATE', 'RESIGNATION', 'TIMEOUT', 'STALEMATE', 'DRAW_AGREED', 'THREEFOLD_REPETITION', '50_MOVE_RULE', 'INSUFFICIENT_MATERIAL', 'ABORTED')),
    start_time TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    end_time TIMESTAMP WITH TIME ZONE,
    white_rating_before DOUBLE PRECISION,
    black_rating_before DOUBLE PRECISION,
    white_rating_change DOUBLE PRECISION,
    black_rating_change DOUBLE PRECISION,
    initial_fen TEXT DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    final_fen TEXT,
    pgn TEXT, -- Standard Portable Game Notation
    acpl_white INTEGER, -- Average Centipawn Loss
    acpl_black INTEGER
);

-- 4. OYUN HAMLE LOGLARI TABLOSU (ANALİZ VE HİLE İNCELEMESİ İÇİN)
CREATE TABLE game_moves (
    id BIGSERIAL PRIMARY KEY,
    game_id VARCHAR(32) NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    ply INTEGER NOT NULL, -- Hamle yarımı: 1=Beyaz ilk, 2=Siyah ilk...
    move_number INTEGER NOT NULL,
    san VARCHAR(10) NOT NULL, -- Örn: 'Nf3', 'exd5', 'O-O'
    uci VARCHAR(6) NOT NULL,  -- Örn: 'g1f3', 'e4d5', 'e1g1'
    fen_after TEXT NOT NULL,
    time_spent_ms INTEGER NOT NULL,
    white_time_remaining_ms INTEGER NOT NULL,
    black_time_remaining_ms INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. ABONELİK VE DİJİTAL SATIŞLAR TABLOSU
CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_tier VARCHAR(20) NOT NULL CHECK (plan_tier IN ('GOLD', 'DIAMOND')),
    status VARCHAR(20) NOT NULL CHECK (status IN ('ACTIVE', 'CANCELED', 'PAST_DUE', 'EXPIRED')),
    current_period_start TIMESTAMP WITH TIME ZONE NOT NULL,
    current_period_end TIMESTAMP WITH TIME ZONE NOT NULL,
    payment_provider VARCHAR(30) NOT NULL, -- 'STRIPE' veya 'IYZICO'
    subscription_reference_id VARCHAR(100) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. HİLE VE ŞİKAYET BİLDİRİM TABLOSU (FAIR-PLAY REPORTS)
CREATE TABLE fair_play_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID REFERENCES users(id),
    suspect_id UUID NOT NULL REFERENCES users(id),
    game_id VARCHAR(32) REFERENCES games(id),
    category VARCHAR(30) NOT NULL CHECK (category IN ('ENGINE_CHEAT', 'SANDBAGGING', 'VERBAL_ABUSE', 'STALLING')),
    description TEXT,
    system_confidence_score DOUBLE PRECISION, -- Otomatik motor skoru (0.0 - 1.0)
    status VARCHAR(20) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'INVESTIGATING', 'BANNED', 'DISMISSED')),
    reviewed_by UUID REFERENCES users(id),
    reviewed_at TIMESTAMP WITH TIME ZONE
);

-- İNDEKS TANIMLAMALARI (YÜKSEK SORGULAMA PERFORMANSI İÇİN)
CREATE INDEX idx_games_white ON games(white_user_id);
CREATE INDEX idx_games_black ON games(black_user_id);
CREATE INDEX idx_game_moves_game_id ON game_moves(game_id);
CREATE INDEX idx_user_ratings_user ON user_ratings(user_id);
```
