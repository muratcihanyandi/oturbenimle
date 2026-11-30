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

İmaj **GHCR**'den çekilir (`ghcr.io/muratcihanyandi/oturbenimle:latest`); hedef makinede build yapılmaz:

```bash
# Paket PRIVATE; pull için bir kez GHCR girişi gerekir (Pi'de zaten yapılı):
echo <GITHUB_PAT> | docker login ghcr.io -u muratcihanyandi --password-stdin

docker compose pull
docker compose up -d
```

İmaj **Pi üzerinde natively** (arm64) derlenip GHCR'ye gönderilir — `scripts/deploy-pi.sh`.
GitHub Actions (`.github/workflows/docker-build.yml`) yalnızca `linux/arm64` build'ini
doğrular, push etmez (paket private ve Actions `GITHUB_TOKEN`'ı mevcut pakete yazamıyor).
Belirli bir sürüme sabitlemek için: `OTURBENIMLE_IMAGE=ghcr.io/muratcihanyandi/oturbenimle:<sha>`.

Uygulama varsayılan olarak **`3050`** portundan yayın yapar:
- Sağlık kontrolü: `http://localhost:3050/health`
- Lobi istatistikleri: `http://localhost:3050/api/lobby-state`

## Cloudflare Tunnel Ayarı
Cloudflare Zero Trust → Tunnels → Public Hostname ayarında hedef servis olarak şunu tanımlayın:
- **Type:** `HTTP`
- **URL:** `http://localhost:3050` (tünel host üzerinde çalışıyorsa) veya `http://192.168.2.170:3050`

WebSocket desteği Cloudflare Tunnel üzerinden otomatik olarak (`wss://`) çalışır.

## Pi'ye Dağıtım (GHCR)
Pi üzerinde (`~/apps/oturbenimle`):

```bash
./scripts/deploy-pi.sh                 # derle + GHCR'ye gönder + oradan çekip yeniden başlat
./scripts/deploy-pi.sh --deploy-only   # sadece :latest'i çekip yeniden başlat
```

Windows'tan paramiko ile uzaktan komut/script çalıştırma: `python scripts/pi_ssh.py "<komut>"`
veya `python scripts/pi_ssh.py --script <dosya.sh>` (varsayılan hedef: `murat@192.168.2.170:22`).


## Geliştirme Komutları
```bash
npm install
npm test
npm run build
```
