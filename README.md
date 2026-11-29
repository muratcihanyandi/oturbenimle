# oturbenimle (Self-Hosted Docker Edition)

Kayıt ve şifre gerektirmeyen, Three.js tabanlı low-poly 3D sosyal sohbet ve buluşma platformu.

## Özellikler
- **4 Farklı 3D Ortam:**
  - 🔥 **Gece Kamp Ateşi** *(8 kişilik odalar)*: Ateş başı sohbet, odun atma, mangal yelleme, ateşten atlama, ortak YouTube perdesi, menü ve 1'e 1 ateş daveti.
  - ☕ **Kafe** *(1'e 1 eşleşme)*: Loş kafe masası, ikram menüsü ve ortak çizim yapılabilen kara tahta.
  - 🌊 **Sahilde Bank** *(1'e 1 eşleşme)*: Kız Kulesi & Boğaz manzarası, serbest yürüyüş, balık tutma, martıya simit atma ve ikram menüsü.
  - 🪩 **Gece Kulübü** *(8 kişilik odalar)*: Neon dans pisti, joystick/WASD hareket, dans kontrolü ve ortak YouTube Kulüp DJ oynatıcı.
- **Gizlilik Odaklı:** Genel sohbetler veritabanına kaydedilmez, yalnızca bellek içi tutulur ve oda boşaldığında silinir. Sadece şikâyet edilen sohbetlerin son 20 mesajı `DATA_DIR/reports.ndjson` dosyasına yazılır.

## Raspberry Pi 5 / Docker ile Çalıştırma

```bash
git clone https://github.com/muratcihanyandi/oturbenimle.git
cd oturbenimle
docker compose up -d --build
```

Uygulama varsayılan olarak **`3050`** portundan yayın yapar:
- Sağlık kontrolü: `http://localhost:3050/health`
- Lobi istatistikleri: `http://localhost:3050/api/lobby-state`

## Cloudflare Tunnel Ayarı
Cloudflare Zero Trust → Tunnels → Public Hostname ayarında hedef servis olarak şunu tanımlayın:
- **Type:** `HTTP`
- **URL:** `http://localhost:3050` (tünel host üzerinde çalışıyorsa) veya `http://192.168.2.170:3050`

WebSocket desteği Cloudflare Tunnel üzerinden otomatik olarak (`wss://`) çalışır.

## Geliştirme Komutları
```bash
npm install
npm test
npm run build
```
