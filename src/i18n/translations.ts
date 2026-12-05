export type LangCode = 'tr' | 'en' | 'de' | 'es' | 'ru';

export const LANGUAGES: Array<{ code: LangCode; label: string; short: string }> = [
  { code: 'tr', label: 'Türkçe', short: 'TR' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'de', label: 'Deutsch', short: 'DE' },
  { code: 'es', label: 'Español', short: 'ES' },
  { code: 'ru', label: 'Русский', short: 'RU' },
];

export interface TranslationDict {
  nav: {
    dashboard: string;
    hardware: string;
    games: string;
    upscaler: string;
    framegen: string;
    patchhub: string;
    optimizer: string;
    uninstaller: string;
    network: string;
    settings: string;
  };
  titlebar: {
    gameModeActive: string;
    antiCheatSafe: string;
    ecoSleep: string;
    minimize: string;
    maximize: string;
    close: string;
  };
  sidebar: {
    activeProtection: string;
    oneClickBoost: string;
    applying: string;
    gameModeOn: string;
    startGameMode: string;
    restoreOriginalHint: string;
    powerAndPriorityHint: string;
    proTitle: string;
    proDesc: string;
    viewRoadmap: string;
  };
  rigCard: {
    badge: string;
    scanning: string;
    laptop: string;
    desktop: string;
    points: string;
    calculating: string;
    cpu: string;
    gpu: string;
    ram: string;
    reading: string;
    shareHint: string;
    copyBtn: string;
    copiedBtn: string;
  };
  dashboard: {
    quickControls: string;
    planLabel: string;
    smartGameMode: string;
    gameModeSub: string;
    thermalShield: string;
    thermalSub: string;
    shaderClean: string;
    shaderCleaning: string;
    shaderSub: string;
    upscalerHub: string;
    upscalerSub: (n: number) => string;
    on: string;
    off: string;
    cool: string;
    normal: string;
    cpuLoad: string;
    gpuVram: string;
    thermalState: string;
    ramUsage: string;
    live: string;
    ready: string;
    high: string;
    stable: string;
    activeMem: string;
    gpuTempSub: string;
    sensorsSub: string;
    auditTitle: string;
    fullLab: string;
    auditLoading: string;
    auditCleanTitle: string;
    auditCleanDesc: string;
    storageTitle: string;
    freeOf: (free: number, total: number, pct: number) => string;
    detectedGames: string;
    losslessCompressBtn: string;
    ecoBanner: string;
  };
  hardware: {
    title: string;
    subtitle: string;
    rescan: string;
    auditHeading: (score: string | number) => string;
    cleanShaderBtn: (mb: number) => string;
    coolOn: string;
    coolOff: string;
    sleeperTitle: string;
    sleeperDesc: string;
    sleeperEmpty: string;
    ramUsing: (mb: number) => string;
    lowerPriority: string;
    cpuArch: string;
    crashTitle: string;
    crashDesc: string;
    crashScanBtn: string;
    crashScanning: string;
    crashPrompt: string;
    crashClean: string;
    fixLabel: string;
    auditCat: Record<string, string>;
    findingMap: Record<string, { title: string; detail: string; impact: string; action?: string }>;
  };
  games: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    rescan: string;
    scanning: string;
    emptyTitle: string;
    emptyScanning: string;
    emptySub: string;
    singlePlayer: string;
    compressBtn: string;
    compressing: string;
    uncompressTitle: string;
    openFolderTitle: string;
  };
  upscaler: {
    title: string;
    subtitle: string;
    scanBtn: string;
    scanningBtn: string;
    shieldTitle: string;
    shieldDesc: string;
    loadingText: string;
    emptyTitle: string;
    emptySub: string;
    outdated: string;
    upToDate: string;
    locked: string;
    backupExists: string;
    backupBtn: string;
    swapBtn: string;
    restoreBtn: string;
    phase2Note: string;
  };
  network: {
    title: string;
    subtitle: string;
    startTest: string;
    testing: string;
    guardTitle: string;
    checking: string;
    wifiWarn: string;
    guardClean: string;
    sabotageMap: Record<string, string>;
    dnsTitle: string;
    fastest: string;
    timeout: string;
    currentDns: string;
    pingGridTitle: string;
    sendingPings: string;
    jitter: string;
    packetLoss: string;
    quality: Record<string, string>;
  };
  settings: {
    title: string;
    subtitle: string;
    languageTitle: string;
    languageDesc: string;
    snapshotTitle: string;
    snapshotDesc: string;
    activePlan: string;
    savedSnapshot: string;
    noSnapshot: string;
    restoreBtn: string;
    storageTitle: string;
    storageDesc: string;
    openDirBtn: string;
    proVision: string;
    proHeading: string;
    devBadge: string;
    freeTitle: string;
    proTitle: string;
    freeFeatures: string[];
    proFeatures: string[];
  };
  toasts: {
    gameModeOn: string;
    gameModeOff: string;
    coolModeOn: string;
    coolModeOff: string;
    shaderCleaned: (mb: number, files: number) => string;
    priorityLowered: (name: string) => string;
    auditRefreshed: string;
    alreadyOriginal: string;
    compressStarted: (name: string) => string;
    decompressStarted: (name: string) => string;
    compressDone: (mode: string) => string;
    decompressDone: string;
  };
}

const tr: TranslationDict = {
  nav: {
    dashboard: 'Ana Panel',
    hardware: 'Donanım Lab',
    games: 'Oyunlarım',
    upscaler: 'DLSS / Upscaler',
    framegen: 'Frame Gen 4.5',
    patchhub: 'Yama Merkezi',
    optimizer: 'PC Hızlandırıcı',
    uninstaller: 'Zorla Kaldır',
    network: 'Ağ & Ping',
    settings: 'Ayarlar',
  },
  titlebar: {
    gameModeActive: 'OYUN MODU AKTİF',
    antiCheatSafe: 'ANTI-CHEAT GÜVENLİ',
    ecoSleep: 'EKO UYKU',
    minimize: 'Küçült',
    maximize: 'Ekranı Kapla',
    close: 'Kapat',
  },
  sidebar: {
    activeProtection: 'Aktif Koruma',
    oneClickBoost: 'Tek Tık Hızlandırma',
    applying: 'Uygulanıyor...',
    gameModeOn: 'Oyun Modu Açık',
    startGameMode: 'Oyun Modunu Başlat',
    restoreOriginalHint: 'Tek tıkla orijinale dön',
    powerAndPriorityHint: 'Güç planı ve oyun önceliği',
    proTitle: 'BEHVIO PRO',
    proDesc: 'Bulut oyun profilleri, özel ping rotası ve termal yaşlanma takibi yakında.',
    viewRoadmap: 'Yol Haritasını Gör',
  },
  rigCard: {
    badge: 'Paylaşılabilir PC Performans Kartı',
    scanning: 'Sistem Taranıyor...',
    laptop: 'Gaming Laptop',
    desktop: 'Masaüstü Oyun Sistemi',
    points: 'Puan',
    calculating: 'Hesaplanıyor',
    cpu: 'İşlemci',
    gpu: 'Ekran Kartı',
    ram: 'Bellek',
    reading: 'Okunuyor...',
    shareHint: 'Discord veya sosyal medyada paylaşmak için performans kartını kopyala',
    copyBtn: 'Skor Kartını Kopyala',
    copiedBtn: 'Kopyalandı',
  },
  dashboard: {
    quickControls: 'Hızlı Performans Kontrolleri',
    planLabel: 'Güç Planı',
    smartGameMode: 'Akıllı Oyun Modu',
    gameModeSub: 'Yüksek Performans ve Geri Alma',
    thermalShield: 'Termal Kalkan',
    thermalSub: 'CPU Boost Sınırı (-15°C)',
    shaderClean: 'Shader Cache Temizle',
    shaderCleaning: 'Temizleniyor...',
    shaderSub: 'Drop ve takılma temizliği',
    upscalerHub: 'Upscaler Merkezi',
    upscalerSub: (n) => `${n} oyunda DLL tara`,
    on: 'AÇIK',
    off: 'KAPALI',
    cool: 'SERİN',
    normal: 'NORMAL',
    cpuLoad: 'CPU Yükü',
    gpuVram: 'GPU ve VRAM',
    thermalState: 'Termal Durum',
    ramUsage: 'RAM Kullanımı',
    live: 'Canlı',
    ready: 'Hazır',
    high: 'Yüksek',
    stable: 'Stabil',
    activeMem: 'Aktif Bellek',
    gpuTempSub: 'NVIDIA GPU Çekirdek Sıcaklığı',
    sensorsSub: 'Düşük yük sensör takibi',
    auditTitle: 'Performans Hırsızı Donanım Uyarıları',
    fullLab: 'Tam Laboratuvar',
    auditLoading: 'Donanım denetimi yapılıyor...',
    auditCleanTitle: 'Harika. Kritik donanım darboğazı bulunmadı.',
    auditCleanDesc: 'RAM, monitör yenileme hızı, depolama ve güç ayarların sağlıklı çalışıyor.',
    storageTitle: 'Depolama Sağlığı ve SSD Kontrolü',
    freeOf: (free, total, pct) => `${free} GB boş / ${total} GB (%${pct})`,
    detectedGames: 'Bulunan oyun',
    losslessCompressBtn: 'Kayıpsız Oyun Sıkıştır',
    ecoBanner: 'Oyun arkasında otomatik Eko-Uyku aktif — sıfır FPS kaybı',
  },
  hardware: {
    title: 'Donanım Laboratuvarı ve Performans Denetçisi',
    subtitle: 'Kapalı XMP, Monitör Hz, HAGS, bozuk Shader Cache, Laptop Termal Kalkanı ve Crash Dedektifi',
    rescan: 'Yeniden Tara',
    auditHeading: (s) => `Donanım Sağlık Denetimi (Skor: ${s}/100)`,
    cleanShaderBtn: (mb) => `Shader Cache Temizle (${mb} MB)`,
    coolOn: 'Serin Mod: AÇIK',
    coolOff: 'Laptop Serin Mod',
    sleeperTitle: 'Sinsi Arka Plan Uyutucusu',
    sleeperDesc: 'Oyun oynarken RAM ve CPU yiyen uygulamaları kapatmadan önceliklerini düşür.',
    sleeperEmpty: 'Ağır arka plan uygulaması tespit edilmedi.',
    ramUsing: (mb) => `${mb} MB RAM kullanıyor`,
    lowerPriority: 'Önceliği Düşür',
    cpuArch: 'İşlemci Mimarisi',
    crashTitle: 'Crash Dedektifi — Çökme Analizi',
    crashDesc: 'Son 14 gündeki Windows uygulama ve ekran kartı sürücü çökmelerini analiz eder.',
    crashScanBtn: 'Çökmeleri Tara',
    crashScanning: 'Taranıyor...',
    crashPrompt: 'Windows Olay Günlüğündeki gizli oyun ve GPU çökme kayıtlarını incelemek için Çökmeleri Tara butonuna bas.',
    crashClean: 'Son 14 günde kritik oyun veya ekran kartı sürücü çökmesi kaydı bulunmadı.',
    fixLabel: 'Çözüm Önerisi',
    auditCat: {
      RAM: 'RAM',
      Ekran: 'EKRAN',
      Depolama: 'DEPOLAMA',
      GPU: 'GPU',
      Windows: 'WİNDOWS',
      Termal: 'TERMAL',
    },
    findingMap: {
      'ram-channel': {
        title: 'Tek Kanal (Single Channel) RAM Algılandı',
        detail: 'Tek modül RAM işlemci ağırlıklı oyunlarda bant genişliğini kısıtlar ve %15-25 FPS kaybına yol açar.',
        impact: '-%20 FPS Riski',
      },
      'ram-xmp': {
        title: 'RAM XMP / EXPO Profili Kapalı Olabilir',
        detail: 'DDR4 bellekler düşük varsayılan frekansta çalışıyor. BIOS üzerinden XMP açmak ücretsiz FPS kazandırır.',
        impact: '+%15 Akıcılık',
      },
      'ram-ok': {
        title: 'RAM Yapılandırması Sağlıklı',
        detail: 'Bellek hızı ve kanal düzeni oyun performansı için dengeli.',
        impact: 'Optimal',
      },
      'display-hz': {
        title: 'Ana Monitör 60 Hz Modunda',
        detail: 'Monitörün 120/144/165+ Hz destekliyorsa Windows Ekran Ayarlarından yenileme hızını yükseltmeyi kontrol et.',
        impact: 'Akıcılık Artışı',
      },
      'display-ok': {
        title: 'Yüksek Monitör Yenileme Hızı Aktif',
        detail: 'Yüksek Hz akıcı görüntüleme modu etkin.',
        impact: 'Optimal',
      },
      'disk-full': {
        title: 'Disk Doluluğu Stutter Riski Oluşturuyor',
        detail: 'SSD diskler %85 doluluğu aştığında önbellek hızı düşer. Kayıpsız Oyun Sıkıştırıcı ile yer açabilirsin.',
        impact: 'Drop Riski',
      },
      'disk-ok': {
        title: 'Depolama Alanları Ferah',
        detail: 'Tüm disklerde hızlı SSD önbellekleme için yeterli boş alan mevcut.',
        impact: 'Optimal',
      },
      'shader-cache': {
        title: 'GPU Shader Önbelleği Şişmiş',
        detail: 'Eski sürücülerden kalan bozuk shader dosyaları oyunlarda ani mikro takılmalara yol açabilir.',
        impact: 'Drop Azaltma',
        action: 'Shader Cache Temizle',
      },
      'shader-ok': {
        title: 'GPU Shader Önbelleği Temiz',
        detail: 'DirectX ve GPU shader önbelleği sağlıklı boyutta.',
        impact: 'Optimal',
        action: 'Yine de Temizle',
      },
      'power-plan': {
        title: 'Güç Planı Performans Modunda Değil',
        detail: 'Dengeli güç planı işlemci çekirdeklerini uyku durumuna alarak %1 Low FPS değerini düşürebilir.',
        impact: '+%1 Low FPS',
        action: 'Oyun Modunu Aç',
      },
      'power-ok': {
        title: 'Yüksek Performans Güç Planı Aktif',
        detail: 'İşlemci oyun yüküne anında tepki verecek şekilde yapılandırılmış.',
        impact: 'Optimal',
      },
      'laptop-thermal': {
        title: 'Gaming Laptop Termal Kalkanı Hazır',
        detail: 'Oyunlarda CPU 90°C üzerine çıkıyorsa Serin Mod ile sıcaklığı 10–20°C düşürebilirsin.',
        impact: '-15°C Sıcaklık',
        action: 'Serin Modu Aç',
      },
      'hags-off': {
        title: 'GPU Zamanlaması (HAGS) Kapalı',
        detail: 'DLSS 3 ve 4 Frame Generation için Windows Grafik Ayarlarında HAGS açık olmalıdır.',
        impact: 'Frame Gen Gerekli',
      },
    },
  },
  games: {
    title: 'Oyun Kütüphanem ve Kayıpsız SSD Sıkıştırıcı',
    subtitle: 'Steam, Epic ve Riot oyunların otomatik taranır • Anti-Cheat Kalkanı ve NTFS LZX ile bedava SSD alanı',
    searchPlaceholder: 'Oyun ara...',
    rescan: 'Yeniden Tara',
    scanning: 'Taranıyor...',
    emptyTitle: 'Eşleşen yüklü oyun bulunamadı',
    emptyScanning: 'Disklerindeki oyunlar taranıyor...',
    emptySub: 'Steam, Epic Games ve Riot klasörleri otomatik kontrol edildi.',
    singlePlayer: 'Tek Kişilik',
    compressBtn: 'Kayıpsız Sıkıştır',
    compressing: 'Sıkıştırılıyor...',
    uncompressTitle: 'Sıkıştırmayı Geri Al',
    openFolderTitle: 'Klasörü Aç',
  },
  upscaler: {
    title: 'Upscaler ve Frame Gen Merkezi (DLSS / FSR / XeSS)',
    subtitle: 'Yüklü oyunlarındaki gerçek DLL sürümlerini tarar • Anti-Cheat korumalı oyunlar ban riskine karşı kilitlidir',
    scanBtn: 'Oyunları Tara',
    scanningBtn: 'DLL Taranıyor...',
    shieldTitle: 'Anti-Cheat Kalkanı Aktif',
    shieldDesc: 'Valorant, CS2, Fortnite, EAC veya BattlEye bulunan oyunların DLL dosyaları otomatik kilitlenir. Tek kişilik oyunlarda orijinal dosya D:\\Behvio\\backups altına yedeklenir.',
    loadingText: 'Oyun klasörlerinde nvngx_dlss.dll, amd_fidelityfx ve libxess.dll taranıyor...',
    emptyTitle: 'DLSS / FSR / XeSS kullanan yüklü oyun bulunamadı',
    emptySub: 'Modern upscaling destekli tek kişilik oyunlar kurduğunda burada otomatik listelenecek.',
    outdated: 'Eski Sürüm',
    upToDate: 'Güncel',
    locked: 'Kilitli',
    backupExists: 'Yedek Mevcut',
    backupBtn: 'Yedekle',
    swapBtn: 'Yeni DLL Yükle',
    restoreBtn: 'Orijinale Dön',
    phase2Note: 'Faz 2 ile doğrulanmış bulut DLL arşivi ve tek tık otomatik güncelleme eklenecek.',
  },
  network: {
    title: 'Ağ ve Ping Radarı',
    subtitle: 'Gerçek zamanlı TR/EU oyun sunucusu ping ve jitter ölçümü, Ping Sabotajcısı Bekçisi ve DNS hız testi',
    startTest: 'Ping ve DNS Testi',
    testing: 'Ölçülüyor...',
    guardTitle: 'Bağlantı ve Ping Sabotajcısı Bekçisi',
    checking: 'Kontrol ediliyor...',
    wifiWarn: 'Wi-Fi bağlantısı rekabetçi oyunlarda ani ping sıçraması (jitter) yaratabilir. Ethernet kablosu önerilir.',
    guardClean: 'Arka planda pingi sabote eden aktif indirme veya torrent süreci bulunmadı.',
    sabotageMap: {
      ONEDRIVE: 'OneDrive bulut senkronizasyonu arka planda açık',
      WINUPDATE: 'Windows Update arka planda bant genişliği kullanıyor olabilir',
      TORRENT: 'Torrent istemcisi açık — oyun pingini doğrudan yükseltir',
    },
    dnsTitle: 'Canlı DNS Hız Karşılaştırması',
    fastest: 'EN HIZLI',
    timeout: 'Zaman aşımı',
    currentDns: 'Mevcut DNS',
    pingGridTitle: 'Canlı Oyun Sunucusu Ping ve Jitter Ölçümü',
    sendingPings: 'Sunuculara ping paketleri gönderiliyor...',
    jitter: 'Jitter',
    packetLoss: 'Paket Kaybı',
    quality: {
      Mükemmel: 'Mükemmel',
      İyi: 'İyi',
      Orta: 'Orta',
      Kötü: 'Kötü',
      Erişilemedi: 'Erişilemedi',
    },
  },
  settings: {
    title: 'Behvio Ayarlar, Dil ve Yedekler',
    subtitle: 'Tüm önbellek ve yedekler C: diskini doldurmamak için D:\\Behvio altında tutulur',
    languageTitle: 'Uygulama Dili',
    languageDesc: 'Arayüz dilini anında değiştir — tercihin otomatik kaydedilir.',
    snapshotTitle: 'Güvenli Snapshot ve Tek Tık Geri Alma',
    snapshotDesc: 'Behvio güç planında veya DLL dosyalarında değişiklik yapmadan önce orijinal ayarlarını saklar.',
    activePlan: 'Aktif Güç Planı',
    savedSnapshot: 'Kayıtlı Snapshot',
    noSnapshot: 'Henüz değişiklik yapılmadı',
    restoreBtn: 'Orijinal Ayarlara Dön',
    storageTitle: 'D: Disk İzolasyonu ve Yedekler',
    storageDesc: 'Uygulama verileri, DLL yedekleri ve önbellekler tamamen D:\\Behvio üzerinde tutulur.',
    openDirBtn: 'D:\\Behvio Klasörünü Aç',
    proVision: 'Abonelik Vizyonu (Faz 3 ve 4)',
    proHeading: 'Behvio Free vs. Behvio Pro',
    devBadge: 'Faz 1 Geliştirici Sürümü — Tüm MVP Özellikleri Açık',
    freeTitle: 'Behvio Free (Ücretsiz)',
    proTitle: 'Behvio Pro',
    freeFeatures: [
      'Canlı Donanım ve Oyun Kütüphanesi Tarayıcı',
      'Performans Hırsızı Donanım Denetçisi (XMP, Hz, SSD, Shader)',
      'Akıllı Oyun Modu, Laptop Termal Kalkanı ve Crash Dedektifi',
      'Kayıpsız Oyun Sıkıştırıcı (NTFS LZX)',
      'Canlı Ping, DNS Hız Testi ve DLSS/FSR Sürüm Tarama',
    ],
    proFeatures: [
      'Her yeni oyuna donanım-özel Bulut Performans Profilleri',
      'Oyun İçi Mini HUD ve Gerçek Öncesi/Sonrası %1 Low Raporu',
      'Oyun Bazlı GPU/Fan, Otomatik 4:3, Vibrance ve HDR Geçişi',
      'Termal Yaşlanma Alarmı ve Donanım Upgrade Simülatörü',
      'Özel Sunucular Üzerinden Ping ve Rota Yönlendirici (Faz 4)',
    ],
  },
  toasts: {
    gameModeOn: 'Oyun Modu aktif. Yüksek Performans güç planı devreye alındı.',
    gameModeOff: 'Orijinal güç planına güvenle geri dönüldü.',
    coolModeOn: 'Termal Kalkan aktif. CPU Turbo Boost kısıtlandı (-15°C).',
    coolModeOff: 'Termal Kalkan kapatıldı. CPU tam hızına döndü.',
    shaderCleaned: (mb, files) => `Shader Cache temizlendi: ${mb} MB açıldı (${files} dosya).`,
    priorityLowered: (name) => `${name} önceliği düşürüldü — oyun CPU önceliği korunuyor.`,
    auditRefreshed: 'Donanım denetimi güncellendi.',
    alreadyOriginal: 'Sistem zaten orijinal güç planında.',
    compressStarted: (name) => `${name} için kayıpsız NTFS LZX sıkıştırması başladı...`,
    decompressStarted: (name) => `${name} sıkıştırması geri alınıyor...`,
    compressDone: (mode) => `Kayıpsız ${mode} sıkıştırması tamamlandı.`,
    decompressDone: 'Oyun dosyaları orijinal haline döndürüldü.',
  },
};

const en: TranslationDict = {
  nav: {
    dashboard: 'Dashboard',
    hardware: 'Hardware Lab',
    games: 'My Games',
    upscaler: 'DLSS / Upscaler',
    framegen: 'Frame Gen 4.5',
    patchhub: 'Patch Hub',
    optimizer: 'PC Optimizer',
    uninstaller: 'Force Uninstaller',
    network: 'Network & Ping',
    settings: 'Settings',
  },
  titlebar: {
    gameModeActive: 'GAME MODE ON',
    antiCheatSafe: 'ANTI-CHEAT SAFE',
    ecoSleep: 'ECO SLEEP',
    minimize: 'Minimize',
    maximize: 'Maximize',
    close: 'Close',
  },
  sidebar: {
    activeProtection: 'Active Boost',
    oneClickBoost: 'One-Click Boost',
    applying: 'Applying...',
    gameModeOn: 'Game Mode Active',
    startGameMode: 'Enable Game Mode',
    restoreOriginalHint: 'Click to restore defaults',
    powerAndPriorityHint: 'Power plan and CPU priority',
    proTitle: 'BEHVIO PRO',
    proDesc: 'Cloud game profiles, private ping routing and thermal drift alerts coming soon.',
    viewRoadmap: 'View Roadmap',
  },
  rigCard: {
    badge: 'Shareable PC Rig Score Card',
    scanning: 'Scanning Hardware...',
    laptop: 'Gaming Laptop',
    desktop: 'Gaming Desktop',
    points: 'Score',
    calculating: 'Calculating',
    cpu: 'Processor',
    gpu: 'Graphics',
    ram: 'Memory',
    reading: 'Reading...',
    shareHint: 'Copy your verified Rig Score card to share on Discord',
    copyBtn: 'Copy Rig Card',
    copiedBtn: 'Copied',
  },
  dashboard: {
    quickControls: 'Quick Performance Controls',
    planLabel: 'Power Plan',
    smartGameMode: 'Smart Game Mode',
    gameModeSub: 'High Performance + Rollback',
    thermalShield: 'Thermal Shield',
    thermalSub: 'Cap CPU Boost (-15°C)',
    shaderClean: 'Clean Shader Cache',
    shaderCleaning: 'Cleaning...',
    shaderSub: 'Fix DX12 micro-stutters',
    upscalerHub: 'Upscaler Hub',
    upscalerSub: (n) => `Scan DLLs in ${n} games`,
    on: 'ON',
    off: 'OFF',
    cool: 'COOL',
    normal: 'NORMAL',
    cpuLoad: 'CPU Load',
    gpuVram: 'GPU & VRAM',
    thermalState: 'Thermals',
    ramUsage: 'RAM Usage',
    live: 'Live',
    ready: 'Ready',
    high: 'Hot',
    stable: 'Stable',
    activeMem: 'Active Memory',
    gpuTempSub: 'NVIDIA GPU Core Temp',
    sensorsSub: 'Low-overhead telemetry',
    auditTitle: 'Hardware Bottleneck Alerts',
    fullLab: 'Open Full Lab',
    auditLoading: 'Running hardware audit...',
    auditCleanTitle: 'Awesome. No critical hardware misconfigs found.',
    auditCleanDesc: 'Your RAM, display refresh rate, storage and power settings look healthy.',
    storageTitle: 'Storage Health & SSD Headroom',
    freeOf: (free, total, pct) => `${free} GB free / ${total} GB (${pct}%)`,
    detectedGames: 'Detected games',
    losslessCompressBtn: 'Lossless Game Compressor',
    ecoBanner: 'Auto Eco-Sleep pauses UI behind games — zero FPS impact',
  },
  hardware: {
    title: 'Hardware Lab & Performance Audit',
    subtitle: 'XMP/Channel audit, Display Hz, HAGS, Shader Cache cleaner, Laptop Thermal Shield & Crash Detective',
    rescan: 'Rescan',
    auditHeading: (s) => `Hardware Health Audit (Score: ${s}/100)`,
    cleanShaderBtn: (mb) => `Clean Shader Cache (${mb} MB)`,
    coolOn: 'Cool Mode: ON',
    coolOff: 'Laptop Cool Mode',
    sleeperTitle: 'Background Process Sleeper',
    sleeperDesc: 'Lower CPU priority of heavy background apps without closing them while gaming.',
    sleeperEmpty: 'No heavy background apps detected.',
    ramUsing: (mb) => `${mb} MB RAM in use`,
    lowerPriority: 'Lower Priority',
    cpuArch: 'CPU Architecture',
    crashTitle: 'Crash Detective — Event Analyzer',
    crashDesc: 'Decodes Windows Application & GPU driver crash logs from the last 14 days.',
    crashScanBtn: 'Scan Crashes',
    crashScanning: 'Scanning...',
    crashPrompt: 'Click Scan Crashes to inspect recent game and GPU driver crashes from Windows Event Viewer.',
    crashClean: 'No critical game or GPU driver crashes recorded in the last 14 days.',
    fixLabel: 'Recommended Fix',
    auditCat: {
      RAM: 'RAM',
      Ekran: 'DISPLAY',
      Depolama: 'STORAGE',
      GPU: 'GPU',
      Windows: 'WINDOWS',
      Termal: 'THERMAL',
    },
    findingMap: {
      'ram-channel': {
        title: 'Single Channel RAM Detected',
        detail: 'Running a single RAM stick cuts memory bandwidth and can cost 15-25% FPS in CPU-heavy games.',
        impact: '-20% FPS Risk',
      },
      'ram-xmp': {
        title: 'RAM XMP / EXPO May Be Disabled',
        detail: 'DDR4 memory is running at base JEDEC speed. Enabling XMP/DOCP in BIOS unlocks free FPS.',
        impact: '+15% Smoothness',
      },
      'ram-ok': {
        title: 'RAM Configuration Healthy',
        detail: 'Memory speed and channel layout are well configured for gaming.',
        impact: 'Optimal',
      },
      'display-hz': {
        title: 'Primary Display Running at 60 Hz',
        detail: 'If your monitor supports 120/144/165+ Hz, raise the refresh rate in Windows Display Settings.',
        impact: 'Motion Clarity',
      },
      'display-ok': {
        title: 'High Refresh Rate Active',
        detail: 'High-Hz smooth display output is enabled.',
        impact: 'Optimal',
      },
      'disk-full': {
        title: 'High Disk Usage — Stutter Risk',
        detail: 'SSDs above 85% capacity slow down caching. Use Lossless Game Compression to free space.',
        impact: 'Stutter Risk',
      },
      'disk-ok': {
        title: 'Storage Headroom Healthy',
        detail: 'All drives have ample free space for fast SSD caching.',
        impact: 'Optimal',
      },
      'shader-cache': {
        title: 'GPU Shader Cache Heavy',
        detail: 'Stale shaders after driver updates can cause DX12 micro-stutters.',
        impact: 'Reduce Stutter',
        action: 'Clean Shader Cache',
      },
      'shader-ok': {
        title: 'GPU Shader Cache Clean',
        detail: 'DirectX and GPU shader cache size is optimal.',
        impact: 'Optimal',
        action: 'Clean Again',
      },
      'power-plan': {
        title: 'Power Plan Not on Performance',
        detail: 'Balanced mode parks CPU cores aggressively and can lower 1% Low FPS.',
        impact: '+1% Low FPS',
        action: 'Enable Game Mode',
      },
      'power-ok': {
        title: 'High Performance Power Plan Active',
        detail: 'CPU scheduling is tuned for low-latency gaming.',
        impact: 'Optimal',
      },
      'laptop-thermal': {
        title: 'Gaming Laptop Thermal Shield Ready',
        detail: 'Enable Cool Mode to cap aggressive Turbo Boost spikes and drop temps by 10-20°C.',
        impact: '-15°C Temps',
        action: 'Enable Cool Mode',
      },
      'hags-off': {
        title: 'Hardware GPU Scheduling (HAGS) Off',
        detail: 'HAGS must be enabled in Windows Graphics Settings for DLSS 3/4 Frame Generation.',
        impact: 'Frame Gen Ready',
      },
    },
  },
  games: {
    title: 'My Games & Lossless SSD Compressor',
    subtitle: 'Auto-scans Steam, Epic & Riot • Anti-Cheat Shield & NTFS LZX lossless compression',
    searchPlaceholder: 'Search games...',
    rescan: 'Rescan',
    scanning: 'Scanning...',
    emptyTitle: 'No matching games found',
    emptyScanning: 'Scanning your drives for installed games...',
    emptySub: 'Steam, Epic Games and Riot libraries were automatically checked.',
    singlePlayer: 'Single-Player',
    compressBtn: 'Lossless Compress',
    compressing: 'Compressing...',
    uncompressTitle: 'Restore Uncompressed',
    openFolderTitle: 'Open Folder',
  },
  upscaler: {
    title: 'Upscaler & Frame Gen Hub (DLSS / FSR / XeSS)',
    subtitle: 'Reads real DLL versions across installed games • Anti-Cheat games are locked for zero ban risk',
    scanBtn: 'Scan Games',
    scanningBtn: 'Scanning DLLs...',
    shieldTitle: 'Anti-Cheat Shield Active',
    shieldDesc: 'Games using Vanguard, VAC, EAC or BattlEye are automatically locked. Single-player DLLs are backed up to D:\\Behvio\\backups before any change.',
    loadingText: 'Scanning game directories for nvngx_dlss.dll, amd_fidelityfx and libxess.dll...',
    emptyTitle: 'No DLSS / FSR / XeSS games detected yet',
    emptySub: 'Installed single-player games with upscaling DLLs will appear here automatically.',
    outdated: 'Outdated',
    upToDate: 'Up to date',
    locked: 'Locked',
    backupExists: 'Backed up',
    backupBtn: 'Backup',
    swapBtn: 'Swap DLL',
    restoreBtn: 'Restore Original',
    phase2Note: 'Phase 2 adds verified cloud DLL catalog & one-click auto updates.',
  },
  network: {
    title: 'Network & Ping Radar',
    subtitle: 'Real-time TR/EU game server ping + jitter monitor, Ping Sabotage Guard & DNS benchmark',
    startTest: 'Run Ping & DNS Test',
    testing: 'Measuring...',
    guardTitle: 'Connection & Ping Sabotage Guard',
    checking: 'Checking...',
    wifiWarn: 'Wi-Fi can introduce jitter spikes in competitive games. Ethernet cable is recommended.',
    guardClean: 'No bandwidth-hogging downloaders or torrent clients detected.',
    sabotageMap: {
      ONEDRIVE: 'OneDrive cloud sync is running in the background',
      WINUPDATE: 'Windows Update may be consuming bandwidth in the background',
      TORRENT: 'Torrent client detected — directly increases game ping',
    },
    dnsTitle: 'Live DNS Speed Benchmark',
    fastest: 'FASTEST',
    timeout: 'Timeout',
    currentDns: 'Current DNS',
    pingGridTitle: 'Live Game Server Ping & Jitter',
    sendingPings: 'Sending ping probes to game servers...',
    jitter: 'Jitter',
    packetLoss: 'Packet Loss',
    quality: {
      Mükemmel: 'Excellent',
      İyi: 'Good',
      Orta: 'Fair',
      Kötü: 'Poor',
      Erişilemedi: 'Unreachable',
    },
  },
  settings: {
    title: 'Behvio Settings, Language & Backups',
    subtitle: 'All caches and backups live strictly inside D:\\Behvio to keep your C: drive clean',
    languageTitle: 'Interface Language',
    languageDesc: 'Switch app language instantly — saved automatically.',
    snapshotTitle: 'Safe Snapshot & 1-Click Rollback',
    snapshotDesc: 'Behvio saves your original power plan and DLL backups before modifying anything.',
    activePlan: 'Active Power Plan',
    savedSnapshot: 'Saved Snapshot',
    noSnapshot: 'No changes applied yet',
    restoreBtn: 'Restore Original Settings',
    storageTitle: 'D: Drive Isolation & Backups',
    storageDesc: 'App data, DLL backups and caches stay completely isolated on D:\\Behvio.',
    openDirBtn: 'Open D:\\Behvio Folder',
    proVision: 'Subscription Roadmap (Phase 3 & 4)',
    proHeading: 'Behvio Free vs. Behvio Pro',
    devBadge: 'Phase 1 Dev Build — All MVP Features Unlocked',
    freeTitle: 'Behvio Free',
    proTitle: 'Behvio Pro',
    freeFeatures: [
      'Live Hardware Telemetry & Game Library Scanner',
      'Hardware Misconfig Audit (XMP, Hz, SSD, Shader Cache)',
      'Smart Game Mode, Laptop Thermal Shield & Crash Detective',
      'Lossless Game Compressor (NTFS LZX)',
      'Live Ping Radar, DNS Benchmark & DLSS/FSR Scanner',
    ],
    proFeatures: [
      'Hardware-matched Cloud Profiles for every new game',
      'Sleek In-Game Mini HUD + Real Before/After 1% Low Reports',
      'Per-Game GPU/Fan + Auto 4:3, Vibrance & HDR Switching',
      'Thermal Drift Alerts + Hardware Upgrade Simulator',
      'Private Multi-Path Ping Routing Servers (Phase 4)',
    ],
  },
  toasts: {
    gameModeOn: 'Game Mode enabled. High Performance power plan activated.',
    gameModeOff: 'Safely restored your original power plan.',
    coolModeOn: 'Thermal Shield active. CPU Turbo Boost capped (-15°C).',
    coolModeOff: 'Thermal Shield disabled. Full CPU Turbo Boost restored.',
    shaderCleaned: (mb, files) => `Shader Cache cleaned: ${mb} MB freed (${files} files).`,
    priorityLowered: (name) => `${name} priority lowered — game CPU priority protected.`,
    auditRefreshed: 'Hardware audit refreshed.',
    alreadyOriginal: 'System is already on its original power plan.',
    compressStarted: (name) => `Lossless NTFS LZX compression started for ${name}...`,
    decompressStarted: (name) => `Restoring uncompressed files for ${name}...`,
    compressDone: (mode) => `Lossless ${mode} compression completed.`,
    decompressDone: 'Game files restored to original uncompressed state.',
  },
};

const de: TranslationDict = {
  ...en,
  nav: {
    dashboard: 'Übersicht',
    hardware: 'Hardware-Labor',
    games: 'Meine Spiele',
    upscaler: 'DLSS / Upscaler',
    framegen: 'Frame Gen 4.5',
    patchhub: 'Patch-Center',
    optimizer: 'PC-Optimierer',
    uninstaller: 'Deinstaller',
    network: 'Netzwerk & Ping',
    settings: 'Einstellungen',
  },
  titlebar: {
    gameModeActive: 'SPIELMODUS AKTIV',
    antiCheatSafe: 'ANTI-CHEAT SICHER',
    ecoSleep: 'ÖKO-RUHE',
    minimize: 'Minimieren',
    maximize: 'Maximieren',
    close: 'Schließen',
  },
  sidebar: {
    activeProtection: 'Aktiver Schutz',
    oneClickBoost: '1-Klick-Boost',
    applying: 'Wird angewendet...',
    gameModeOn: 'Spielmodus Aktiv',
    startGameMode: 'Spielmodus starten',
    restoreOriginalHint: 'Klicken zum Zurücksetzen',
    powerAndPriorityHint: 'Energieplan & CPU-Priorität',
    proTitle: 'BEHVIO PRO',
    proDesc: 'Cloud-Spielprofile, privates Ping-Routing & Thermal-Tracking folgen bald.',
    viewRoadmap: 'Roadmap ansehen',
  },
  rigCard: {
    ...en.rigCard,
    badge: 'Teilbare PC-Leistungskarte',
    points: 'Punkte',
    cpu: 'Prozessor',
    gpu: 'Grafikkarte',
    ram: 'Arbeitsspeicher',
    copyBtn: 'Karte kopieren',
    copiedBtn: 'Kopiert',
  },
  dashboard: {
    ...en.dashboard,
    quickControls: 'Schnellsteuerung',
    planLabel: 'Energieplan',
    smartGameMode: 'Smarter Spielmodus',
    thermalShield: 'Thermalschild',
    shaderClean: 'Shader-Cache leeren',
    cpuLoad: 'CPU-Last',
    gpuVram: 'GPU & VRAM',
    thermalState: 'Temperatur',
    ramUsage: 'RAM-Auslastung',
    auditTitle: 'Hardware-Engpass-Warnungen',
    fullLab: 'Zum Labor',
    storageTitle: 'Speicher & SSD-Zustand',
    losslessCompressBtn: 'Verlustfrei komprimieren',
    ecoBanner: 'Auto-Öko-Ruhemodus aktiv im Hintergrund — 0 FPS Verlust',
  },
  settings: {
    ...en.settings,
    title: 'Behvio Einstellungen, Sprache & Backups',
    languageTitle: 'Sprache der Oberfläche',
    languageDesc: 'Sprache sofort wechseln — wird automatisch gespeichert.',
    restoreBtn: 'Originaleinstellungen wiederherstellen',
  },
};

const es: TranslationDict = {
  ...en,
  nav: {
    dashboard: 'Panel Principal',
    hardware: 'Lab de Hardware',
    games: 'Mis Juegos',
    upscaler: 'DLSS / Upscaler',
    framegen: 'Frame Gen 4.5',
    patchhub: 'Centro de Parches',
    optimizer: 'Optimizador PC',
    uninstaller: 'Desinstalador',
    network: 'Red y Ping',
    settings: 'Ajustes',
  },
  titlebar: {
    gameModeActive: 'MODO JUEGO ACTIVO',
    antiCheatSafe: 'SEGURO ANTI-CHEAT',
    ecoSleep: 'MODO ECO',
    minimize: 'Minimizar',
    maximize: 'Maximizar',
    close: 'Cerrar',
  },
  sidebar: {
    activeProtection: 'Impulso Activo',
    oneClickBoost: 'Impulso 1-Clic',
    applying: 'Aplicando...',
    gameModeOn: 'Modo Juego Activo',
    startGameMode: 'Activar Modo Juego',
    restoreOriginalHint: 'Clic para restaurar',
    powerAndPriorityHint: 'Plan de energía y prioridad',
    proTitle: 'BEHVIO PRO',
    proDesc: 'Perfiles en la nube, rutas privadas de ping y alertas térmicas muy pronto.',
    viewRoadmap: 'Ver hoja de ruta',
  },
  rigCard: {
    ...en.rigCard,
    badge: 'Tarjeta de Rendimiento PC',
    points: 'Puntos',
    cpu: 'Procesador',
    gpu: 'Gráfica',
    ram: 'Memoria',
    copyBtn: 'Copiar Tarjeta',
    copiedBtn: 'Copiado',
  },
  dashboard: {
    ...en.dashboard,
    quickControls: 'Controles Rápidos',
    planLabel: 'Plan de Energía',
    smartGameMode: 'Modo Juego Inteligente',
    thermalShield: 'Escudo Térmico',
    shaderClean: 'Limpiar Shader Cache',
    cpuLoad: 'Carga CPU',
    gpuVram: 'GPU y VRAM',
    thermalState: 'Temperatura',
    ramUsage: 'Uso de RAM',
    auditTitle: 'Alertas de Cuello de Botella',
    fullLab: 'Abrir Laboratorio',
    storageTitle: 'Salud del Almacenamiento SSD',
    losslessCompressBtn: 'Comprimir sin pérdida',
    ecoBanner: 'Modo Eco automático en segundo plano — cero pérdida de FPS',
  },
  settings: {
    ...en.settings,
    title: 'Ajustes de Behvio, Idioma y Copias',
    languageTitle: 'Idioma de la Interfaz',
    languageDesc: 'Cambia el idioma al instante — se guarda automáticamente.',
    restoreBtn: 'Restaurar Ajustes Originales',
  },
};

const ru: TranslationDict = {
  ...en,
  nav: {
    dashboard: 'Главная',
    hardware: 'Железо и Тест',
    games: 'Мои Игры',
    upscaler: 'DLSS / Upscaler',
    framegen: 'Frame Gen 4.5',
    patchhub: 'Центр Патчей',
    optimizer: 'Ускоритель ПК',
    uninstaller: 'Удаление Программ',
    network: 'Сеть и Пинг',
    settings: 'Настройки',
  },
  titlebar: {
    gameModeActive: 'ИГРОВОЙ РЕЖИМ',
    antiCheatSafe: 'БЕЗ РИСКА БАНА',
    ecoSleep: 'ЭКО-СОН',
    minimize: 'Свернуть',
    maximize: 'Развернуть',
    close: 'Закрыть',
  },
  sidebar: {
    activeProtection: 'Активное Ускорение',
    oneClickBoost: 'Ускорение в 1 клик',
    applying: 'Применение...',
    gameModeOn: 'Игровой Режим Вкл',
    startGameMode: 'Включить Игровой Режим',
    restoreOriginalHint: 'Нажмите для возврата',
    powerAndPriorityHint: 'План питания и приоритет',
    proTitle: 'BEHVIO PRO',
    proDesc: 'Облачные профили игр, приватный роутинг пинга и контроль нагрева скоро.',
    viewRoadmap: 'План развития',
  },
  rigCard: {
    ...en.rigCard,
    badge: 'Карточка Производительности ПК',
    points: 'Баллов',
    cpu: 'Процессор',
    gpu: 'Видеокарта',
    ram: 'Память',
    copyBtn: 'Скопировать',
    copiedBtn: 'Скопировано',
  },
  dashboard: {
    ...en.dashboard,
    quickControls: 'Быстрое Управление',
    planLabel: 'План Питания',
    smartGameMode: 'Умный Игровой Режим',
    thermalShield: 'Термо-Щит',
    shaderClean: 'Очистка Shader Cache',
    cpuLoad: 'Нагрузка CPU',
    gpuVram: 'GPU и VRAM',
    thermalState: 'Температура',
    ramUsage: 'Память RAM',
    auditTitle: 'Предупреждения по Железу',
    fullLab: 'В Лабораторию',
    storageTitle: 'Состояние SSD и Дисков',
    losslessCompressBtn: 'Сжатие без потерь',
    ecoBanner: 'Авто Эко-Сон в фоне — 0% потери FPS в играх',
  },
  settings: {
    ...en.settings,
    title: 'Настройки Behvio, Язык и Резервные копии',
    languageTitle: 'Язык Интерфейса',
    languageDesc: 'Мгновенное переключение языка — сохраняется автоматически.',
    restoreBtn: 'Вернуть Исходные Настройки',
  },
};

export const TRANSLATIONS: Record<LangCode, TranslationDict> = { tr, en, de, es, ru };

export function tx(lang: LangCode, map: Record<LangCode, string>): string {
  return map[lang] ?? map.en ?? map.tr;
}
