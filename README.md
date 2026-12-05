# Behvio

Windows için geliştirdiğim ücretsiz oyun performans, yama ve sistem optimizasyon aracı. Tek bir arayüzden oyunlarını hızlandırabilir, Türkçe yamaları doğrudan oyun klasörüne kurabilir, DLSS/FSR/XeSS sürümlerini güncelleyebilir ve Behvio NetShield ile tek tıkla filtresiz internet açabilirsin.

## Neler Var?

- **Oyun Kütüphanesi & Tek Tık Hızlandırma (`Hızlandır & Oyna`)**: Steam, Epic, GOG, Xbox ve özel klasörlerdeki oyunları tarar. Tek tıkla güç planını ve sistem önceliklerini ayarlayıp oyunu başlatır; ayrıca Windows `compact.exe` ile oyun boyutunu kayıpsız sıkıştırır.
- **Yama Merkezi (Patch Hub)**: Unity (Mono / IL2CPP) oyunları için otomatik yama ve topluluk Türkçe yamalarını doğrudan uygulama içinden indirip oyun klasörüne kurar, kaldırmak istediğinde orijinal dosyaları geri yükler.
- **Upscaler & Frame Gen**: Oyunlardaki `DLSS`, `FSR` ve `XeSS` DLL dosyalarını yedekleyerek güncel sürümlerle değiştirir; `Ctrl+Alt+S` kısayoluyla pencere ölçekleme desteği sunar.
- **Sistem İyileştirici (Optimizer)**: 0.5ms zamanlayıcı, Standby RAM temizliği, HAGS, MMCSS, güç kısma kapatma, gereksiz dosya ve başlangıç programı yönetimi.
- **Ağ Radarı & Behvio NetShield**: Oyun sunucularına canlı ping/jitter testi yapar; VPN kullanmadan tek tıkla filtresiz bağlantı açıp kapatır.
- **Uygulama Kaldırıcı**: Standart kaldırmanın yanında artık dosya ve kayıt defteri kalıntılarını temizleyen Force Remove modu.
- **Otomatik Güncelleme**: Yeni bir sürüm yayınlandığında uygulama arka planda otomatik indirip günceller.

## İndir ve Kur

**[Releases](../../releases)** sayfasından `Behvio-Setup-1.0.0.exe` dosyasını indirip kurabilirsin.

> **Windows SmartScreen Notu:** Ücretli kod imzalama sertifikası olmadığı için ilk açılışta *"Bilinmeyen yayıncı"* uyarısı çıkabilir. **"Ek bilgi" → "Yine de çalıştır"** diyerek normal şekilde kurabilirsin.

## Kaynak Koddan Derleme

```bash
npm install
npm run dev
npm run dist:setup
```
