# Teknik Vibrasyon, 3D ve AR sayfası

[Teknik Vibrasyon](https://teknikvibrasyon.com/) için hazırlanmış tek sayfalık statik site. Çalışan bir yuvarlak vibrasyon makinesini tarayıcıda 3D gösterir, telefonda gerçek boyutuyla (1:1) bulunduğunuz yere yerleştirir. Sayfa Türkçe ve İngilizcedir. Ziyaretçi QR kodu okutur; uygulama kurmaz.

- **Android:** Chrome, AR destekli telefon (WebXR veya Scene Viewer)
- **iPhone / iPad:** Safari (AR Quick Look)
- **Bilgisayar:** 3D görünüm ve telefona geçmek için QR kodu

## Dosyalar

| Yol | Ne işe yarar |
| --- | --- |
| `index.html`, `style.css`, `main.js` | Sayfa |
| `logo.png`, `favicon.png` | Firma logosu ve sekme simgesi | Web ve Android modeli |
| `models/teknik-vibrasyon.usdz` | iPhone / iPad modeli |
| `models/poster.webp` | Model inene kadar görünen ilk kare |
| `qr.svg` | Sayfanın bilgisayarda gösterdiği QR kodu |
| `qr/make_qr.mjs` | QR kodunu üreten betik |
| `.github/workflows/pages.yml` | GitHub Pages yayını |

## Metinler ve dil

- Türkçe metinler `index.html` içinde, İngilizceleri `main.js` başındaki `EN` sözlüğündedir. İkisi `data-t` anahtarıyla eşleşir; birini değiştirince diğerini de güncelleyin.
- Duruma göre değişen metinler (yükleme, hata, AR desteği) iki dilde `main.js` içindeki `DURUM` bölümündedir.
- Sayfa Türkçe açılır. Ziyaretçinin seçimi tarayıcısında saklanır. Doğrudan İngilizce bağlantı için adrese `?lang=en` ekleyin.

## Modeli değiştirmek

1. Yeni dosyaları aynı adlarla `models/` klasörüne koyun. `.glb` ve `.usdz` aynı modelin iki biçimidir, ikisini birlikte değiştirin.
2. Ölçü birimi metre, zemin `y = 0` olmalı. AR'da boyut değiştirilemez, dosyadaki ölçü neyse o görünür.
3. `poster.webp` saydam arka planlı ve `index.html` içindeki `camera-orbit` açısından alınmış olmalı; yoksa model açılırken görüntü sıçrar.
4. Ölçüler değiştiyse iki dildeki `genelMetin` ve `arAciklama` metinlerini, `index.html` içindeki görünüm düğmelerinin kamera değerlerini (`data-orbit`, `data-target`, `data-fov`) de güncelleyin.
5. Çalışma animasyonu `.glb` içinde tek klip (`Calisma`, 3 sn döngü) olmalı; sayfa ilk klibi `autoplay` ile oynatır. `.usdz` aynı hareketi taşır, iPhone kendiliğinden oynatır.

## QR kodu

Sayfanın adresi belli olunca bir kez çalıştırın (Node 18 veya üstü, ek paket gerekmez):

```
node qr/make_qr.mjs https://KULLANICI.github.io/DEPO/
```

`qr.svg` dosyasını ve baskı için `qr/qr-baski.png` dosyasını yazar. Hata düzeltme düzeyi H'dir; `--ec Q` daha seyrek bir kod verir. Bastırmadan önce kodu bir telefonla okutun.

## Yayın

`main` dalına her gönderimde GitHub Actions sayfayı yayınlar. Depoda bir kez **Settings → Pages → Source: GitHub Actions** seçilmelidir. Özel (private) depodan Pages yayını ücretli GitHub planı ister; yayınlanan sayfa her durumda herkese açıktır.

## Yerelde denemek

Sayfa `file://` ile açılmaz. Klasörü bir HTTP sunucusuyla açın, örneğin `python -m http.server`. AR yalnızca HTTPS adresinde ve gerçek telefonda denenebilir.

## Bağımlılıklar

[`<model-viewer>`](https://modelviewer.dev) 4.4.0 (Google CDN) ve Saira Extra Condensed ile Roboto yazı tipleri (Google Fonts). Sayfada çerez, analitik veya form yoktur; tarayıcıda yalnızca dil seçimi saklanır.
