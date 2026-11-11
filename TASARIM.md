# FREKANS: Zihin Okuyucu — Sistem Tasarım Dokümanı

> Sürüm: 0.1 (MVP · Co-op mod) · Tarih: 2026-07-07
> Mimari: "Ana Ekran + Telefon Kumandaları" (Jackbox / Wavelength tarzı)

---

## 1. Genel Bakış

**FREKANS**, iki zıt kavramın bulunduğu bir kadranda gizli hedefin yerini tek
bir ipucuyla takıma buldurma oyunudur. Bir kişi (Host) mobil uygulamayı açar ve
"Ana Ekran" olur; diğerleri telefonlarının tarayıcısından (veya app'ten) oda
koduyla katılıp telefonlarını **akıllı kumandaya** çevirir.

### Roller (cihaz bazında)
| Rol | Cihaz | Görev |
|-----|-------|-------|
| **Host / Ana Ekran** | Mobil app | Odayı kurar, kodu ve kadranı gösterir. **Input almaz.** |
| **İpucu Veren (Psychic)** | Kumanda | Gizli hedefi sadece o görür, ipucu yazar. |
| **Kaptan (Locker)** | Kumanda | Tartışma sonrası ibreyi kilitler. |
| **Oyuncu** | Kumanda | İbreyi çekiştirir, tartışır. |

> **MVP = Co-op (tek takım):** Herkes aynı takım, tur tur puan biriktirip yüksek
> skora ulaşmaya çalışır. Karşı takım / sol-sağ tahmini bu sürümde **yok** (2.
> sürümde eklenecek — bkz. §8).

---

## 2. Teknoloji Yığını

| Katman | Seçim | Not |
|--------|-------|-----|
| Host + Kumanda | **Expo (React Native + RN Web)** | Tek kod tabanı; hem native hem tarayıcı kumanda. |
| Sunucu | **Node.js + Colyseus + TypeScript** | Oda mantığı, otoriter state, reconnection hazır. |
| Taşıma | Colyseus WebSocket | Otomatik state senkronizasyonu. |
| Deploy | Sunucu: Railway/Render/Fly · Web: Vercel/Netlify | |

### Neden otoriter sunucu?
Gizli hedef **asla** paylaşılan state'e (Colyseus `Schema`) konmaz. Sadece
sunucunun belleğinde durur ve **yalnızca ipucu verenin** cihazına `client.send`
ile gönderilir. Herkese açık olan tek şey ibrenin anlık konumudur. Böylece
tarayıcı konsolundan hile yapılması engellenir.

---

## 3. Tur State Machine (Co-op)

```
LOBBY
  │ (host "Başlat")
  ▼
ROUND_SETUP ──► CLUE_INPUT ──► DISCUSSION ──► LOCK ──► REVEAL ──► SCORING
      ▲                                                              │
      └──────────────── son tur değilse (yeni tur) ◄────────────────┤
                                                                     │ son tur ise
                                                                     ▼
                                                                 GAME_END
```

| Durum | Ne olur | Kim aktif |
|-------|---------|-----------|
| `LOBBY` | Oyuncular kodla girer, isim yazar. | Host + tüm oyuncular |
| `ROUND_SETUP` | Sunucu kart + gizli hedef (0–100) seçer; ipucu veren & kaptan atanır (sırayla döner). | Sunucu |
| `CLUE_INPUT` | İpucu veren hedefi görür, ipucu yazıp gönderir. Diğerleri "bekleniyor" görür. | İpucu veren |
| `DISCUSSION` | İpucu herkese düşer. Oyuncular ibreyi çekiştirir (canlı işaretçiler). İpucu veren **kilitli/sessiz**. | Oyuncular |
| `LOCK` | Kaptan "Kararı Onayla" ile ibreyi kilitler. | Kaptan |
| `REVEAL` | Gizli hedef açıklanır, animasyonla gösterilir. | Sunucu |
| `SCORING` | Mesafeye göre puan hesaplanır, toplama eklenir. | Sunucu |
| `GAME_END` | Toplam skor / özet gösterilir, tekrar oyna. | Host |

---

## 4. Veri Modeli (Colyseus Schema)

Paylaşılan (tüm istemcilere senkron) state — **gizli hedef burada YOK**:

```ts
class Player extends Schema {
  @type("string") id: string;
  @type("string") name: string;
  @type("boolean") connected: boolean = true;
  @type("string") role: "idle" | "clue" | "captain" = "idle";
  @type("number") needle: number = 50;   // oyuncunun anlık ibresi (0-100)
}

class RoomState extends Schema {
  @type("string") phase: string = "LOBBY";
  @type("number") roundNumber: number = 0;
  @type("number") totalRounds: number = 6;
  @type("string") leftLabel: string = "";     // ör. "En Kötü Hediye"
  @type("string") rightLabel: string = "";    // ör. "En İyi Hediye"
  @type("string") clueText: string = "";
  @type("string") clueGiverId: string = "";
  @type("string") captainId: string = "";
  @type("number") lockedNeedle: number = -1;  // kilitlenmeden önce -1
  @type("number") revealTarget: number = -1;  // REVEAL'e kadar -1 (gizli!)
  @type("number") lastRoundScore: number = 0;
  @type("number") totalScore: number = 0;
  @type({ map: Player }) players = new MapSchema<Player>();
}
```

Sunucu belleğinde (Schema DIŞINDA) tutulan gizli değerler:
```ts
private secretTarget: number;   // 0-100, gerçek hedef merkezi
private targetWidth = 8;        // hedef bandının yarı genişliği
```

---

## 5. Mesaj Protokolü (Client ↔ Server)

### İstemci → Sunucu
| Mesaj | Yük | Kim gönderir | Etki |
|-------|-----|--------------|------|
| `join` | `{ name }` | Oyuncu | Lobiye ekler. |
| `startGame` | `{ totalRounds? }` | Host | `LOBBY → ROUND_SETUP` |
| `submitClue` | `{ clue }` | İpucu veren | `CLUE_INPUT → DISCUSSION`, ipucu yayınlanır. |
| `moveNeedle` | `{ value }` | Oyuncu | Kendi `needle` değerini günceller (throttle ~20/sn). |
| `lockNeedle` | `{ value }` | Kaptan | `DISCUSSION → LOCK → REVEAL` |
| `nextRound` | `{}` | Host | `SCORING → ROUND_SETUP` veya `GAME_END` |
| `playAgain` | `{}` | Host | `GAME_END → LOBBY` |

### Sunucu → İstemci
| Mesaj | Hedef | Yük | Not |
|-------|-------|-----|-----|
| (state patch) | Tümü | `RoomState` | Colyseus otomatik senkron. |
| `secretTarget` | **Sadece ipucu veren** | `{ value }` | `client.send`, gizli. |
| `cluePosted` | Tümü | `{ clue }` | UI bildirimi. |
| `reveal` | Tümü | `{ target, needle, score }` | Animasyon tetikler. |
| `error` | İlgili | `{ code, msg }` | Geçersiz aksiyon. |

> **Sunucu doğrulaması:** Her mesaj `phase` ve `sender rolü`ne göre kontrol
> edilir. Örn. `submitClue` sadece `CLUE_INPUT` fazında ve `clueGiverId`den
> gelirse kabul edilir; `lockNeedle` sadece kaptandan. Böylece "Sessizlik
> Yemini" yazılımla zorlanır — ipucu veren `DISCUSSION`'da hiçbir aksiyon
> gönderemez.

---

## 6. Puanlama (Co-op)

Gizli hedef merkezi `T`, kilitlenen ibre `L` (ikisi de 0–100). Mesafe `d = |T - L|`.

| Mesafe `d` | Puan | Anlam |
|-----------|------|-------|
| `d ≤ 4`   | **4** | Tam isabet |
| `4 < d ≤ 8` | **3** | Çok yakın |
| `8 < d ≤ 12` | **2** | Yakın |
| `d > 12`  | **0** | Iska |

```ts
function scoreRound(target: number, needle: number): number {
  const d = Math.abs(target - needle);
  if (d <= 4) return 4;
  if (d <= 8) return 3;
  if (d <= 12) return 2;
  return 0;
}
```

**Co-op hedefi:** `totalRounds` (varsayılan 6) tur sonunda mümkün olan en yüksek
skoru toplamak. İleride "20 puana ulaş" gibi bir eşik hedefi de eklenebilir.

---

## 7. Oda Kodu & Bağlantı

- **Kod:** 4 karakter, karışması kolay olanlar ayıklanmış alfabe
  (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789` — `0/O`, `1/I` yok).
- Colyseus `roomId` yerine özel `roomCode` metadata → kısa ve okunur.
- **Web kumanda URL'i:** `frekans.app/?code=XXXX` (host ekranı QR kod da gösterir).
- **Reconnection:** Colyseus `allowReconnection(client, 30)` ile 30 sn içinde
  dönen oyuncu aynı `Player` slotuna (rolü ve skoruyla) geri bağlanır.

---

## 8. Yol Haritası (sonraki sürümler)

1. **v0.2 — 2 Takım Rekabet:** Karşı takımın "sol mu / sağ mı" tahmini (+1
   puan), takım sıraları, ayrı skorlar.
2. **v0.3 — İçerik:** Kadran kart destesi (JSON), Türkçe kategori paketleri,
   "kendi kartını yaz".
3. **v0.4 — UX:** Faz başına opsiyonel kum saati, ses/titreşim, tema.
4. **v0.5 — Kalıcılık:** Skor tablosu, oyun geçmişi, tekrar oynanabilir odalar.

---

## 9. Önerilen Proje Yapısı

```
frekans/
├─ apps/
│  ├─ host/            # Expo — Ana Ekran (native)
│  └─ controller/      # Expo RN Web — Kumanda (web + native)
├─ server/             # Colyseus + TypeScript
│  ├─ src/rooms/FrekansRoom.ts
│  └─ src/schema/RoomState.ts
├─ packages/
│  └─ shared/          # Ortak tipler, mesaj sabitleri, puanlama
└─ TASARIM.md
```
