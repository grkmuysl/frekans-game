# FREKANS: Zihin Okuyucu

İki zıt kavram arasındaki bir kadranda gizli hedefin yerini, tek bir ipucuyla
takıma buldurmaya dayanan çok oyunculu bir parti oyunu.

Bir kişi mobil uygulamayı açar ve **Ana Ekran** olur. Diğer oyuncular
telefonlarının tarayıcısından oda koduyla katılır ve telefonlarını **kumanda**
olarak kullanır.

> **Durum:** v0.1 (MVP, co-op). Herkes aynı takımda oynar ve turlar boyunca
> puan toplar.

## Nasıl oynanır?

1. Host uygulamayı açar ve ekranda 4 karakterlik bir **oda kodu** görünür.
2. Oyuncular kumanda sayfasında kodu ve isimlerini girip lobiye katılır.
3. Her turda iki zıt kavram gelir (ör. *En Kötü Hediye ↔ En İyi Hediye*).
4. **İpucu Veren** gizli hedefi yalnızca kendi telefonunda görür ve bir ipucu
   yazar. İpucunu gönderdikten sonra konuşamaz (bu kural sunucuda zorlanır).
5. Oyuncular tartışarak ibreyi hedefe doğru çekiştirir.
6. **Kaptan** son kararı verip ibreyi kilitler.
7. Gizli hedef açıklanır ve ibrenin hedefe uzaklığına göre puan verilir:

| Hedefe uzaklık (0–100 ölçek) | Puan |
|------------------------------|------|
| ≤ 4                          | 4    |
| ≤ 8                          | 3    |
| ≤ 12                         | 2    |
| > 12                         | 0    |

İpucu veren ve kaptan rolleri her turda sırayla el değiştirir. Varsayılan oyun
6 tur sürer.

## Proje yapısı

```
frekans/
├─ server/       # Colyseus + TypeScript, otoriter oyun sunucusu
├─ host/         # React Native (Android/iOS), Ana Ekran uygulaması
├─ controller/   # Vite + React, tarayıcıda çalışan kumanda
└─ TASARIM.md    # Ayrıntılı sistem tasarımı (state machine, mesajlar, şema)
```

| Bileşen      | Teknoloji                                   | Port |
|--------------|---------------------------------------------|------|
| `server`     | Node.js, Colyseus 0.15, Express, TypeScript | 2567 |
| `host`       | React Native, react-native-svg, colyseus.js | —    |
| `controller` | Vite, React 19, colyseus.js                 | 5173 |

**Hileye karşı koruma:** Gizli hedef paylaşılan oyun durumunda tutulmaz. Hedef
yalnızca sunucunun belleğinde durur ve sadece ipucu verenin cihazına gönderilir.
Tarayıcı konsolundan bakarak hedefi görmek mümkün değildir.

## Kurulum ve çalıştırma

Gereksinimler: Node.js 20+. Host uygulaması için Android Studio (emülatör veya
cihaz) ya da Xcode da gerekir.

### 1. Sunucu

```bash
cd server
npm install
npm run dev        # ws://localhost:2567
```

### 2. Kumanda (web)

```bash
cd controller
npm install
npm run dev -- --host   # http://localhost:5173
```

Kumanda, açıldığı adresin hostname'ini kullanarak `ws://<hostname>:2567`
adresindeki sunucuya bağlanır. Başka bir sunucu kullanmak için `.env` dosyasına
`VITE_SERVER_URL` değerini yazın.

### 3. Host (Ana Ekran)

```bash
cd host
npm install
npm start          # Metro bundler
```

Ayrı bir terminalde:

```bash
npm run android    # Windows'ta: cd android && .\gradlew.bat app:installDebug
# veya
npm run ios
```

Sunucu adresi [host/src/config.ts](host/src/config.ts) dosyasında tanımlıdır.
Android emülatörü `10.0.2.2`, iOS simülatörü `localhost` kullanır. Gerçek
cihazda test ederken buraya bilgisayarın yerel ağ IP'sini yazın.

### Aynı ağdan telefonla katılmak

Bilgisayarın yerel ağ IP'sini öğrenin (ör. `192.168.1.20`). Ardından
telefonun tarayıcısında `http://192.168.1.20:5173` adresini açın, oda kodunu
ve isminizi girin.

## Yol haritası

- **v0.2:** İki takımlı rekabet modu ve karşı takımın "sol mu, sağ mı" tahmini
- **v0.3:** Türkçe kategori paketleri, kendi kartını yazma
- **v0.4:** Faz sayacı, ses ve titreşim, temalar
- **v0.5:** Skor tablosu, oyun geçmişi
- Gerçek ortama yayın (sunucu: Railway/Render, kumanda: Vercel/Netlify)

Ayrıntılar için [TASARIM.md](TASARIM.md) dosyasına bakın.
