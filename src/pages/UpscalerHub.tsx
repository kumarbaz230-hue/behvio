import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Layers,
  RefreshCw,
  ShieldCheck,
  HardDriveDownload,
  RotateCcw,
  Lock,
  ArrowUpCircle,
  Download,
  BookOpen,
  X,
  FolderOpen,
  FolderPlus,
  CheckCircle2,
} from 'lucide-react';
import {
  ManifestDllVersion,
  UpscalerEntry,
  UpscalerManifestCatalog,
} from '../types/behvio';
import { TranslationDict } from '../i18n/translations';

interface UpscalerHubProps {
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  t: TranslationDict;
}

interface GroupedGameUpscaler {
  gameId: string;
  gameName: string;
  coverUrl?: string;
  platform: string;
  installPath: string;
  hasAntiCheat: boolean;
  antiCheatName?: string;
  entries: UpscalerEntry[];
}

const TECH_GUIDES: Record<
  UpscalerEntry['manifestKey'],
  { title: string; whatItDoes: string; howToUse: string[] }
> = {
  dlss: {
    title: 'NVIDIA DLSS Super Resolution (v310.x / DLSS 4 & 4.5 Transformer)',
    whatItDoes:
      'Oyunu daha düşük iç çözünürlükte işleyip yapay zeka ile doğal çözünürlüğe yükseltir. v310.x (DLSS 4 Transformer) sürümleri eski DLSS 2/3 sürümlerine göre çok daha net görüntü, sıfır gölgelenme (ghosting) ve daha keskin kenarlar sunar.',
    howToUse: [
      'Aşağıdaki listeden en güncel v310.x sürümünü seçip "İndir ve Uygula" butonuna tıkla.',
      'Behvio orijinal oyun DLL dosyasını otomatik olarak D:\\Behvio\\backups altına yedekler.',
      'Oyunu açıp Grafik Ayarlarından DLSS seçeneğini "Kalite (Quality)" veya "Dengeli" moduna al.',
    ],
  },
  dlss_g: {
    title: 'NVIDIA DLSS Frame Generation (Kare Üretimi)',
    whatItDoes:
      'Yapay zeka ile ara kareler üreterek FPS değerini 2x ila 4x (RTX 50 serisi Multi Frame Gen) katına çıkarır. v310.x sürümleri VRAM kullanımını azaltır ve akıcılığı ciddi oranda iyileştirir.',
    howToUse: [
      'Windows Grafik Ayarlarından "Donanım Hızlandırmalı GPU Zamanlaması (HAGS)" açık olmalıdır.',
      'En güncel v310.x DLSS-G sürümünü uygula ve oyun içi ayarlardan Frame Generation seçeneğini aç.',
      'En düşük gecikme için oyun içinde NVIDIA Reflex: Açık + Boost önerilir.',
    ],
  },
  dlss_d: {
    title: 'NVIDIA DLSS Ray Reconstruction (Işın Yeniden Yapılandırma)',
    whatItDoes:
      'Ray Tracing / Path Tracing efektlerindeki gürültüyü yapay zeka ile temizleyerek daha gerçekçi yansımalar ve daha stabil FPS sağlar.',
    howToUse: [
      'DLSS Super Resolution ile birlikte v310.x sürümüne yükselt.',
      'Oyun grafik ayarlarından Ray Tracing + Ray Reconstruction seçeneğini aktif et.',
    ],
  },
  fsr_31_dx12: {
    title: 'AMD FidelityFX FSR 3.1 (DirectX 12)',
    whatItDoes:
      'NVIDIA, AMD ve Intel tüm ekran kartlarında çalışan açık kaynaklı çözünürlük ölçekleme ve kare üretimi motorudur.',
    howToUse: [
      'En güncel FSR 3.1 DX12 DLL sürümünü seçip uygula.',
      'Oyun içinde AMD FSR ayarını "Kalite" ve varsa Frame Generation seçeneğini "Açık" yap.',
    ],
  },
  fsr_31_vk: {
    title: 'AMD FidelityFX FSR 3.1 (Vulkan)',
    whatItDoes: 'Vulkan tabanlı oyunlarda tüm ekran kartları için yüksek FPS ölçekleme sunar.',
    howToUse: [
      'En güncel FSR 3.1 Vulkan sürümünü uygulayıp oyundan FSR modunu aktif et.',
    ],
  },
  xess: {
    title: 'Intel XeSS 2.0 (AI Upscaling)',
    whatItDoes:
      'Intel Arc, NVIDIA ve AMD ekran kartlarında çalışan yapay zeka tabanlı görüntü netleştirme teknolojisidir. Eski GTX/AMD kartlarda FSR yerine çok daha temiz kenar verir.',
    howToUse: [
      'En güncel XeSS 2.0.x sürümünü indirip uygula ve oyun grafik menüsünden XeSS Kalite seç.',
    ],
  },
  xess_fg: {
    title: 'Intel XeSS Frame Generation (Kare Üretimi)',
    whatItDoes: 'Destekleyen oyunlarda ek kareler üreterek akıcılığı artırır.',
    howToUse: [
      'En güncel XeSS FG sürümünü uygula ve oyun menüsünden kare üretimini aktif et.',
    ],
  },
};

export const UpscalerHub: React.FC<UpscalerHubProps> = ({ onNotify, t }) => {
  const [entries, setEntries] = useState<UpscalerEntry[]>([]);
  const [manifest, setManifest] = useState<UpscalerManifestCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [manifestLoading, setManifestLoading] = useState(false);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [selectedVersions, setSelectedVersions] = useState<Record<string, string>>({});
  const [busyDllId, setBusyDllId] = useState<string | null>(null);

  const loadAll = async (forceManifest = false) => {
    setLoading(true);
    try {
      const [list, cat] = await Promise.all([
        window.behvio.upscaler.scan(),
        window.behvio.upscaler.fetchManifest(forceManifest).catch(() => null),
      ]);
      setEntries(list);
      if (cat) setManifest(cat);
    } finally {
      setLoading(false);
    }
  };

  const refreshManifestOnly = async () => {
    setManifestLoading(true);
    try {
      const cat = await window.behvio.upscaler.fetchManifest(true);
      setManifest(cat);
      onNotify('Resmi imzalı DLL kataloğu güncellendi.', 'success');
    } catch {
      onNotify('Manifest indirilemedi — internet bağlantını kontrol et.', 'error');
    } finally {
      setManifestLoading(false);
    }
  };

  useEffect(() => {
    loadAll(false);
  }, []);

  const groupedGames = useMemo<GroupedGameUpscaler[]>(() => {
    const map = new Map<string, GroupedGameUpscaler>();
    for (const e of entries) {
      const existing = map.get(e.gameId);
      if (existing) {
        existing.entries.push(e);
      } else {
        map.set(e.gameId, {
          gameId: e.gameId,
          gameName: e.gameName,
          coverUrl: e.coverUrl,
          platform: e.platform,
          installPath: e.installPath,
          hasAntiCheat: e.hasAntiCheat,
          antiCheatName: e.antiCheatName,
          entries: [e],
        });
      }
    }
    return Array.from(map.values());
  }, [entries]);

  const activeGame = useMemo(
    () => groupedGames.find((g) => g.gameId === selectedGameId) || null,
    [groupedGames, selectedGameId]
  );

  const getCatalogForKey = (key: UpscalerEntry['manifestKey']): ManifestDllVersion[] => {
    if (!manifest) return [];
    return manifest[key] || [];
  };

  const handleDownloadAndApply = async (item: UpscalerEntry) => {
    const list = getCatalogForKey(item.manifestKey);
    const chosenVer = selectedVersions[item.id] || list[0]?.version;
    const rec = list.find((v) => v.version === chosenVer) || list[0];
    if (!rec) {
      onNotify('Bu teknoloji için manifest sürümü bulunamadı.', 'error');
      return;
    }
    setBusyDllId(item.id);
    onNotify(`${item.gameName} için ${item.tech} v${rec.version} indiriliyor ve uygulanıyor...`, 'info');
    try {
      const res = await window.behvio.upscaler.downloadAndSwap(
        item.filePath,
        rec.downloadUrl,
        rec.version,
        item.hasAntiCheat
      );
      onNotify(res.message, res.ok ? 'success' : 'error');
      if (res.ok) await loadAll(false);
    } finally {
      setBusyDllId(null);
    }
  };

  const handleManualSwap = async (item: UpscalerEntry) => {
    setBusyDllId(item.id);
    try {
      const res = await window.behvio.upscaler.pickAndSwap(item.filePath, item.hasAntiCheat);
      onNotify(res.message, res.ok ? 'success' : 'error');
      if (res.ok) await loadAll(false);
    } finally {
      setBusyDllId(null);
    }
  };

  const handleBackup = async (item: UpscalerEntry) => {
    const res = await window.behvio.upscaler.backup(item.filePath);
    onNotify(res.message, res.ok ? 'success' : 'error');
    if (res.ok) await loadAll(false);
  };

  const handleRestore = async (item: UpscalerEntry) => {
    setBusyDllId(item.id);
    try {
      const res = await window.behvio.upscaler.restore(item.filePath);
      onNotify(res.message, res.ok ? 'success' : 'error');
      if (res.ok) await loadAll(false);
    } finally {
      setBusyDllId(null);
    }
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-fuchsia-400" />
            {t.upscaler.title}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Behvio imzalı DLL kataloğu ile canlı v310.x (DLSS 4 / 4.5), Frame Gen, FSR 3.1 ve XeSS sürüm yönetimi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={async () => {
              const res = await window.behvio.games.addCustomFolder();
              onNotify(res.message, res.ok ? 'success' : 'info');
              if (res.ok) await loadAll(false);
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 border border-white/[0.08] transition cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5 text-emerald-400" />
            <span>Oyun Klasörü Ekle</span>
          </button>
          <button
            onClick={refreshManifestOnly}
            disabled={manifestLoading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 border border-white/[0.08] transition cursor-pointer"
          >
            <Download className={`w-3.5 h-3.5 text-cyan-400 ${manifestLoading ? 'animate-bounce' : ''}`} />
            <span>{manifestLoading ? 'Güncelleniyor...' : 'Manifest Yenile'}</span>
          </button>
          <button
            onClick={() => loadAll(false)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-fuchsia-500/20 hover:bg-fuchsia-500/30 text-fuchsia-200 border border-fuchsia-500/30 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? t.upscaler.scanningBtn : t.upscaler.scanBtn}</span>
          </button>
        </div>
      </div>

      {/* Live Manifest + Anti-Cheat Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7 rounded-2xl p-4 bg-gradient-to-r from-emerald-500/10 via-cyan-500/10 to-violet-500/10 border border-emerald-500/25 flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
          <div className="text-xs text-slate-300 leading-relaxed">
            <strong className="text-white">{t.upscaler.shieldTitle}:</strong> {t.upscaler.shieldDesc}
          </div>
        </div>

        <div className="lg:col-span-5 glass-card rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" /> Behvio Canlı DLL Kataloğu
            </div>
            <div className="text-xs font-bold text-white mt-1">
              {manifest
                ? `DLSS v${manifest.dlss[0]?.version || '--'} • FG v${manifest.dlss_g[0]?.version || '--'}`
                : 'Katalog yükleniyor...'}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {manifest
                ? `FSR 3.1 (${manifest.fsr_31_dx12.length}) • XeSS 2 (${manifest.xess.length}) • İmzalı Resmi DLL`
                : 'Behvio İmzalı DLL Deposu'}
            </div>
          </div>
          <span className="text-[10px] font-black px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            CANLI
          </span>
        </div>
      </div>

      {/* Game Photo Cards Grid */}
      {loading ? (
        <div className="glass-card rounded-2xl p-10 text-center text-xs text-slate-400">
          {t.upscaler.loadingText}
        </div>
      ) : groupedGames.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center">
          <Layers className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <div className="text-sm font-bold text-white">{t.upscaler.emptyTitle}</div>
          <p className="text-xs text-slate-400 mt-1">{t.upscaler.emptySub}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {groupedGames.map((game) => {
            const hasOutdated = game.entries.some((e) => e.status === 'outdated');
            return (
              <motion.button
                key={game.gameId}
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => setSelectedGameId(game.gameId)}
                className="glass-card rounded-2xl overflow-hidden text-left flex flex-col justify-between group cursor-pointer"
              >
                <div>
                  <div className="h-36 relative bg-gradient-to-br from-fuchsia-950/80 via-[#121625] to-violet-950/60 overflow-hidden">
                    {game.coverUrl && (
                      <img
                        src={game.coverUrl}
                        alt={game.gameName}
                        loading="lazy"
                        className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition duration-500"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b0e18] via-[#0b0e18]/30 to-black/30" />

                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-black/75 text-white border border-white/10">
                        {game.platform}
                      </span>
                      {hasOutdated && !game.hasAntiCheat && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/25 text-amber-200 border border-amber-400/40 backdrop-blur-sm">
                          Güncellenebilir
                        </span>
                      )}
                    </div>

                    <div className="absolute top-2.5 right-2.5">
                      {game.hasAntiCheat ? (
                        <span className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/25 text-amber-200 border border-amber-400/40 backdrop-blur-sm">
                          <Lock className="w-3 h-3" /> {t.upscaler.locked}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 backdrop-blur-sm">
                          <CheckCircle2 className="w-3 h-3" /> Hazır
                        </span>
                      )}
                    </div>

                    <div className="absolute bottom-2.5 left-3 right-3">
                      <h3 className="text-sm font-black text-white truncate drop-shadow">{game.gameName}</h3>
                    </div>
                  </div>

                  <div className="p-4 space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {game.entries.map((entry) => (
                        <span
                          key={entry.id}
                          className="text-[10px] font-bold px-2 py-1 rounded-lg bg-fuchsia-500/15 text-fuchsia-200 border border-fuchsia-500/25"
                        >
                          {entry.tech} • v{entry.version}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="px-4 pb-4 flex items-center justify-between text-xs font-bold text-violet-300 group-hover:text-violet-200">
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" />
                    Detayları, Rehberi ve Sürümleri Aç
                  </span>
                  <span>→</span>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {/* Official Manifest Quick Showcase */}
      {manifest && (
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Download className="w-4 h-4 text-cyan-400" />
              Katalogdaki En Yeni İmzalı Sürümler
            </h3>
            <span className="text-[11px] text-slate-400">Behvio İmzalı DLL Deposu</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { name: 'DLSS 4 / 4.5 (SR)', ver: manifest.dlss[0]?.version, date: manifest.dlss[0]?.signedDate },
              { name: 'DLSS Frame Gen (FG)', ver: manifest.dlss_g[0]?.version, date: manifest.dlss_g[0]?.signedDate },
              { name: 'AMD FSR 3.1 DX12', ver: manifest.fsr_31_dx12[0]?.version, date: manifest.fsr_31_dx12[0]?.signedDate },
              { name: 'Intel XeSS 2.0', ver: manifest.xess[0]?.version, date: manifest.xess[0]?.signedDate },
            ].map((row) => (
              <div key={row.name} className="p-3 rounded-xl bg-black/35 border border-white/[0.07]">
                <div className="text-[10px] font-bold text-slate-400 uppercase">{row.name}</div>
                <div className="text-sm font-black text-white mt-1">v{row.ver || '--'}</div>
                <div className="text-[10px] text-emerald-400 mt-0.5">{row.date || 'İmzalı Resmi DLL'}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Game Detail & Guide Modal */}
      <AnimatePresence>
        {activeGame && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedGameId(null)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[86vh] overflow-y-auto rounded-3xl bg-[#0d111d] border border-violet-500/30 shadow-2xl"
            >
              {/* Modal Cover Banner */}
              <div className="h-44 relative bg-gradient-to-r from-violet-950 via-[#121626] to-fuchsia-950 overflow-hidden">
                {activeGame.coverUrl && (
                  <img
                    src={activeGame.coverUrl}
                    alt={activeGame.gameName}
                    className="w-full h-full object-cover opacity-80"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0d111d] via-[#0d111d]/40 to-black/30" />

                <button
                  onClick={() => setSelectedGameId(null)}
                  className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/65 hover:bg-black/90 text-white flex items-center justify-center border border-white/15 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="absolute bottom-4 left-6 right-6 flex items-end justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-black/70 text-white border border-white/10">
                        {activeGame.platform}
                      </span>
                      {activeGame.hasAntiCheat ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/25 text-amber-200 border border-amber-400/40">
                          {activeGame.antiCheatName} — Kilitli
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/25 text-emerald-200 border border-emerald-400/40">
                          Tek Kişilik • Güncellemeye Uygun
                        </span>
                      )}
                    </div>
                    <h2 className="text-2xl font-black text-white">{activeGame.gameName}</h2>
                  </div>

                  <button
                    onClick={() => window.behvio.shell.openPath(activeGame.installPath)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-black/60 hover:bg-black/80 text-white border border-white/15 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Klasörü Aç</span>
                  </button>
                </div>
              </div>

              {/* Modal Body: Each DLL + Guide + Live Version Swapper */}
              <div className="p-6 space-y-5">
                {activeGame.entries.map((entry) => {
                  const guide = TECH_GUIDES[entry.manifestKey];
                  const catalog = getCatalogForKey(entry.manifestKey);
                  const chosen = selectedVersions[entry.id] || catalog[0]?.version || '';
                  const isBusy = busyDllId === entry.id;

                  return (
                    <div
                      key={entry.id}
                      className="rounded-2xl p-5 bg-white/[0.03] border border-white/[0.08] space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-black text-white">{guide.title}</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-fuchsia-500/20 text-fuchsia-200">
                              Mevcut: v{entry.version}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono mt-1">{entry.filePath}</div>
                        </div>
                      </div>

                      {/* Explanation & How-To Guide */}
                      <div className="rounded-xl p-3.5 bg-black/35 border border-white/[0.06] space-y-2">
                        <p className="text-xs text-slate-300 leading-relaxed">{guide.whatItDoes}</p>
                        <div className="pt-1.5 border-t border-white/[0.06]">
                          <div className="text-[11px] font-bold text-violet-300 mb-1">
                            Nasıl Kullanılır ve Önerilen Adımlar:
                          </div>
                          <ul className="space-y-1">
                            {guide.howToUse.map((step, i) => (
                              <li key={i} className="text-[11px] text-slate-300 flex items-start gap-2">
                                <span className="text-cyan-400 font-bold">{i + 1}.</span>
                                <span>{step}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      {/* Live Manifest Version Picker & Controls */}
                      {entry.hasAntiCheat ? (
                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
                          <Lock className="w-4 h-4 shrink-0" />
                          <span>
                            Bu oyunda {entry.antiCheatName || 'Anti-Cheat'} tespit edildi. Ban riskini sıfır tutmak için DLL değiştirme kilitlendi.
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <select
                            value={chosen}
                            onChange={(e) =>
                              setSelectedVersions((prev) => ({ ...prev, [entry.id]: e.target.value }))
                            }
                            className="flex-1 min-w-[240px] px-3 py-2.5 rounded-xl text-xs font-semibold bg-[#090d17] border border-violet-500/35 text-white focus:outline-none"
                          >
                            {catalog.map((ver) => (
                              <option key={ver.version} value={ver.version}>
                                v{ver.version} — {ver.label} ({ver.signedDate})
                              </option>
                            ))}
                          </select>

                          <button
                            onClick={() => handleDownloadAndApply(entry)}
                            disabled={isBusy || catalog.length === 0}
                            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white shadow-lg shadow-violet-600/25 transition cursor-pointer disabled:opacity-40"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{isBusy ? 'İndiriliyor...' : 'İndir ve Uygula'}</span>
                          </button>

                          <button
                            onClick={() => handleManualSwap(entry)}
                            disabled={isBusy}
                            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 border border-white/[0.08] transition cursor-pointer"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5" />
                            <span>Dosyadan Seç</span>
                          </button>

                          <button
                            onClick={() => handleBackup(entry)}
                            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 border border-white/[0.08] transition cursor-pointer"
                          >
                            <HardDriveDownload className="w-3.5 h-3.5" />
                            <span>{entry.hasBackup ? 'Yedekli' : 'Yedekle'}</span>
                          </button>

                          {entry.hasBackup && (
                            <button
                              onClick={() => handleRestore(entry)}
                              disabled={isBusy}
                              className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-500/30 transition cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Orijinale Dön</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
