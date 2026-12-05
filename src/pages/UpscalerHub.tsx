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
import { LangCode, TranslationDict, tx } from '../i18n/translations';
import { pageCache } from '../utils/pageCache';

interface UpscalerHubProps {
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  lang: LangCode;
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

function getTechGuide(
  key: UpscalerEntry['manifestKey'],
  lang: LangCode
): { title: string; desc: string } {
  switch (key) {
    case 'dlss':
      return {
        title: 'NVIDIA DLSS Super Resolution (v310.x / DLSS 4.5)',
        desc: tx(lang, {
          tr: 'En güncel v310.x Transformer modeliyle daha keskin görüntü ve sıfır gölgelenme sağlar. Orijinal DLL otomatik yedeklenir.',
          en: 'Delivers sharper image quality and minimal ghosting with the latest v310.x Transformer model. Original DLL is backed up automatically.',
          de: 'Sorgt mit dem neuesten v310.x-Modell für schärferes Bild und weniger Ghosting. Original-DLL wird gesichert.',
          es: 'Ofrece imagen más nítida y sin ghosting con el modelo v310.x. La DLL original se respalda automáticamente.',
          ru: 'Обеспечивает чёткую картинку без гостинга с новой моделью v310.x. Оригинальный DLL сохраняется автоматически.',
        }),
      };
    case 'dlss_g':
      return {
        title: 'NVIDIA DLSS Frame Generation',
        desc: tx(lang, {
          tr: 'Ara kareler üreterek akıcılığı artırır ve VRAM tüketimini düşürür (Windows HAGS açık olmalıdır).',
          en: 'Generates intermediate frames for higher FPS and lower VRAM overhead (requires Windows HAGS enabled).',
          de: 'Erzeugt Zwischenbilder für höhere FPS und geringeren VRAM-Verbrauch (erfordert aktives HAGS).',
          es: 'Genera fotogramas intermedios para mayor fluidez y menor uso de VRAM (requiere HAGS activo).',
          ru: 'Генерирует промежуточные кадры для повышения FPS и экономии видеопамяти (требуется HAGS).',
        }),
      };
    case 'dlss_d':
      return {
        title: 'NVIDIA DLSS Ray Reconstruction',
        desc: tx(lang, {
          tr: 'Ray Tracing gürültüsünü temizleyerek daha net yansımalar ve kararlı FPS sunar.',
          en: 'Denoises Ray Tracing effects for clearer reflections and steadier frame rates.',
          de: 'Entrauscht Raytracing-Effekte für klarere Reflexionen und stabilere FPS.',
          es: 'Limpia el ruido de Ray Tracing para reflejos más claros y FPS estables.',
          ru: 'Устраняет шумы трассировки лучей для чистых отражений и стабильного FPS.',
        }),
      };
    case 'fsr_31_dx12':
      return {
        title: 'AMD FidelityFX FSR 3.1 (DirectX 12)',
        desc: tx(lang, {
          tr: 'Tüm ekran kartlarında çalışan yüksek performanslı ölçekleme ve kare üretimi modülü.',
          en: 'Cross-vendor high-performance upscaling and frame generation for DirectX 12 games.',
          de: 'Herstellerübergreifendes Upscaling und Frame Generation für DirectX-12-Spiele.',
          es: 'Escalado y generación de fotogramas de alto rendimiento para DirectX 12.',
          ru: 'Высокопроизводительное масштабирование и генерация кадров для игр на DirectX 12.',
        }),
      };
    case 'fsr_31_vk':
      return {
        title: 'AMD FidelityFX FSR 3.1 (Vulkan)',
        desc: tx(lang, {
          tr: 'Vulkan tabanlı oyunlarda tüm ekran kartları için yüksek FPS ölçekleme sunar.',
          en: 'High-FPS upscaling for Vulkan titles across NVIDIA, AMD, and Intel GPUs.',
          de: 'High-FPS-Upscaling für Vulkan-Spiele auf allen Grafikkarten.',
          es: 'Escalado de alto rendimiento para juegos Vulkan en cualquier GPU.',
          ru: 'Высокий FPS и масштабирование для игр на базе Vulkan.',
        }),
      };
    case 'xess':
      return {
        title: 'Intel XeSS 2.0 Upscaling',
        desc: tx(lang, {
          tr: 'Intel, NVIDIA ve AMD kartlarda keskin kenar kalitesi sunan ölçekleme motoru.',
          en: 'Clean edge reconstruction upscaler compatible with Intel, NVIDIA, and AMD GPUs.',
          de: 'Sauberes Upscaling kompatibel mit Intel-, NVIDIA- und AMD-Grafikkarten.',
          es: 'Escalado de bordes limpios compatible con Intel, NVIDIA y AMD.',
          ru: 'Чёткое сглаживание и масштабирование для видеокарт Intel, NVIDIA и AMD.',
        }),
      };
    default:
      return {
        title: 'Intel XeSS Frame Generation',
        desc: tx(lang, {
          tr: 'Destekleyen oyunlarda ek kare üretimi sağlar.',
          en: 'Provides frame generation in supported titles.',
          de: 'Bietet Zwischenbildberechnung in unterstützten Spielen.',
          es: 'Proporciona generación de fotogramas en títulos compatibles.',
          ru: 'Генерация дополнительных кадров в поддерживаемых играх.',
        }),
      };
  }
}

export const UpscalerHub: React.FC<UpscalerHubProps> = ({ onNotify, lang, t }) => {
  const [entries, setEntries] = useState<UpscalerEntry[]>(() => pageCache.upscalerEntries || []);
  const [manifest, setManifest] = useState<UpscalerManifestCatalog | null>(
    () => pageCache.upscalerManifest
  );
  const [loading, setLoading] = useState(() => !pageCache.upscalerEntries);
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
      pageCache.upscalerEntries = list;
      setEntries(list);
      if (cat) {
        pageCache.upscalerManifest = cat;
        setManifest(cat);
      }
    } finally {
      setLoading(false);
    }
  };

  const refreshManifestOnly = async () => {
    setManifestLoading(true);
    try {
      const cat = await window.behvio.upscaler.fetchManifest(true);
      setManifest(cat);
      onNotify(
        tx(lang, {
          tr: 'İmzalı DLL kataloğu güncellendi.',
          en: 'Signed DLL catalog updated.',
          de: 'Signierter DLL-Katalog aktualisiert.',
          es: 'Catálogo de DLL firmadas actualizado.',
          ru: 'Каталог подписанных DLL обновлён.',
        }),
        'success'
      );
    } catch {
      onNotify(
        tx(lang, {
          tr: 'Katalog indirilemedi — bağlantını kontrol et.',
          en: 'Failed to fetch catalog — check your connection.',
          de: 'Katalog konnte nicht geladen werden.',
          es: 'No se pudo descargar el catálogo.',
          ru: 'Не удалось загрузить каталог DLL.',
        }),
        'error'
      );
    } finally {
      setManifestLoading(false);
    }
  };

  useEffect(() => {
    if (!pageCache.upscalerEntries) {
      loadAll(false);
    }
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
    if (!rec) return;
    setBusyDllId(item.id);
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
          <p className="text-xs text-slate-400 mt-1">{t.upscaler.subtitle}</p>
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
            <span>
              {tx(lang, {
                tr: 'Oyun Klasörü Ekle',
                en: 'Add Game Folder',
                de: 'Spielordner hinzufügen',
                es: 'Añadir Carpeta',
                ru: 'Добавить папку игры',
              })}
            </span>
          </button>
          <button
            onClick={refreshManifestOnly}
            disabled={manifestLoading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 border border-white/[0.08] transition cursor-pointer"
          >
            <Download className={`w-3.5 h-3.5 text-cyan-400 ${manifestLoading ? 'animate-bounce' : ''}`} />
            <span>
              {manifestLoading
                ? '...'
                : tx(lang, {
                    tr: 'Kataloğu Yenile',
                    en: 'Refresh Catalog',
                    de: 'Katalog aktualisieren',
                    es: 'Actualizar Catálogo',
                    ru: 'Обновить каталог',
                  })}
            </span>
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
              <Layers className="w-3.5 h-3.5" />{' '}
              {tx(lang, {
                tr: 'Behvio Canlı DLL Kataloğu',
                en: 'Behvio Live DLL Catalog',
                de: 'Behvio Live-DLL-Katalog',
                es: 'Catálogo DLL en Vivo',
                ru: 'Живой каталог DLL Behvio',
              })}
            </div>
            <div className="text-xs font-bold text-white mt-1">
              {manifest
                ? `DLSS v${manifest.dlss[0]?.version || '--'} • FG v${manifest.dlss_g[0]?.version || '--'}`
                : '...'}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {manifest
                ? `FSR 3.1 (${manifest.fsr_31_dx12.length}) • XeSS 2 (${manifest.xess.length})`
                : 'Behvio'}
            </div>
          </div>
          <span className="text-[10px] font-black px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            LIVE
          </span>
        </div>
      </div>

      {/* Games Grid */}
      {loading ? (
        <div className="glass-card rounded-2xl p-10 text-center text-xs text-slate-400">
          {t.upscaler.loadingText}
        </div>
      ) : groupedGames.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center">
          <Layers className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <div className="text-sm font-bold text-white">{t.upscaler.emptyTitle}</div>
          <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">{t.upscaler.emptySub}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {groupedGames.map((game) => {
            const hasOutdated = game.entries.some((e) => e.status === 'outdated');
            return (
              <motion.button
                key={game.gameId}
                whileHover={{ y: -3 }}
                onClick={() => setSelectedGameId(game.gameId)}
                className="text-left glass-card rounded-2xl overflow-hidden flex flex-col justify-between group cursor-pointer"
              >
                <div>
                  <div className="h-36 relative bg-gradient-to-br from-violet-950/80 via-[#101424] to-fuchsia-950/70 overflow-hidden">
                    {game.coverUrl && (
                      <img
                        src={game.coverUrl}
                        alt={game.gameName}
                        className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-500"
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
                          {t.upscaler.outdated}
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
                          <CheckCircle2 className="w-3 h-3" /> {t.upscaler.upToDate}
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
                    {tx(lang, {
                      tr: 'Sürümleri ve Detayları Aç',
                      en: 'Open Versions & Details',
                      de: 'Versionen & Details öffnen',
                      es: 'Abrir Versiones y Detalles',
                      ru: 'Открыть версии и детали',
                    })}
                  </span>
                  <span>→</span>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {/* Interactive Game Detail Modal */}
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
                    </div>
                    <h2 className="text-2xl font-black text-white">{activeGame.gameName}</h2>
                  </div>

                  <button
                    onClick={() => window.behvio.shell.openPath(activeGame.installPath)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-black/60 hover:bg-black/80 text-white border border-white/15 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>
                      {tx(lang, {
                        tr: 'Klasörü Aç',
                        en: 'Open Folder',
                        de: 'Ordner öffnen',
                        es: 'Abrir Carpeta',
                        ru: 'Открыть папку',
                      })}
                    </span>
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-5">
                {activeGame.entries.map((entry) => {
                  const guide = getTechGuide(entry.manifestKey, lang);
                  const catalog = getCatalogForKey(entry.manifestKey);
                  const chosen = selectedVersions[entry.id] || catalog[0]?.version || '';
                  const isBusy = busyDllId === entry.id;

                  return (
                    <div
                      key={entry.id}
                      className="rounded-2xl p-5 bg-white/[0.03] border border-white/[0.08] space-y-4"
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-black text-white">{guide.title}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-fuchsia-500/20 text-fuchsia-200">
                            v{entry.version}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono mt-1">{entry.filePath}</div>
                      </div>

                      <div className="rounded-xl p-3.5 bg-black/35 border border-white/[0.06]">
                        <p className="text-xs text-slate-300 leading-relaxed">{guide.desc}</p>
                      </div>

                      {entry.hasAntiCheat ? (
                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
                          <Lock className="w-4 h-4 shrink-0" />
                          <span>{entry.antiCheatName || 'Anti-Cheat'} — {t.upscaler.locked}</span>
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
                            <span>
                              {isBusy
                                ? '...'
                                : tx(lang, {
                                    tr: 'İndir ve Uygula',
                                    en: 'Download & Apply',
                                    de: 'Laden & Anwenden',
                                    es: 'Descargar y Aplicar',
                                    ru: 'Скачать и применить',
                                  })}
                            </span>
                          </button>

                          <button
                            onClick={() => handleManualSwap(entry)}
                            disabled={isBusy}
                            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 border border-white/[0.08] transition cursor-pointer"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5" />
                            <span>
                              {tx(lang, {
                                tr: 'Dosyadan Seç',
                                en: 'Pick File',
                                de: 'Datei wählen',
                                es: 'Elegir Archivo',
                                ru: 'Выбрать файл',
                              })}
                            </span>
                          </button>

                          <button
                            onClick={() => handleBackup(entry)}
                            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 border border-white/[0.08] transition cursor-pointer"
                          >
                            <HardDriveDownload className="w-3.5 h-3.5" />
                            <span>
                              {entry.hasBackup
                                ? tx(lang, {
                                    tr: 'Yedekli',
                                    en: 'Backed Up',
                                    de: 'Gesichert',
                                    es: 'Respaldado',
                                    ru: 'Сохранено',
                                  })
                                : tx(lang, {
                                    tr: 'Yedekle',
                                    en: 'Backup',
                                    de: 'Sichern',
                                    es: 'Respaldar',
                                    ru: 'Бэкап',
                                  })}
                            </span>
                          </button>

                          {entry.hasBackup && (
                            <button
                              onClick={() => handleRestore(entry)}
                              disabled={isBusy}
                              className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-500/30 transition cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>
                                {tx(lang, {
                                  tr: 'Orijinale Dön',
                                  en: 'Restore Original',
                                  de: 'Original wiederherstellen',
                                  es: 'Restaurar Original',
                                  ru: 'Вернуть оригинал',
                                })}
                              </span>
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

      {/* Global DLSS / FSR / XeSS Supported Games Catalog */}
      <div className="glass-card rounded-2xl p-5 space-y-3 border border-white/[0.08]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-white">
              Global DLSS / FSR / XeSS Destekli Oyunlar Kataloğu
            </h2>
            <p className="text-[11px] text-slate-400">
              PC&apos;de otomatik taranmasa bile hangi oyunda hangi upscaler olduğunu gör; oyunun klasörünü ekleyip tek tıkla DLL güncelle.
            </p>
          </div>
          <button
            onClick={async () => {
              const res = await window.behvio.games.addCustomFolder();
              if (res?.ok) {
                onNotify('Oyun klasörü eklendi, upscalerlar taranıyor...', 'info');
                await loadAll(false);
              }
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/40 text-violet-200 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Oyun Klasörü Seç & Tara
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {[
            { name: 'Cyberpunk 2077', tech: 'DLSS 3.7 + FG + RR • FSR 3 • XeSS' },
            { name: 'Red Dead Redemption 2', tech: 'DLSS 2/3 • FSR 2.2' },
            { name: 'Alan Wake 2', tech: 'DLSS 3.7 + FG + RR • FSR 2' },
            { name: 'The Witcher 3 Next-Gen', tech: 'DLSS 3 + FG • FSR 2 • XeSS' },
            { name: 'Hogwarts Legacy', tech: 'DLSS 3 + FG • FSR 2 • XeSS' },
            { name: 'Black Myth: Wukong', tech: 'DLSS 3.7 + FG • FSR 3 • XeSS' },
            { name: 'S.T.A.L.K.E.R. 2', tech: 'DLSS 3 + FG • FSR 3.1 • XeSS' },
            { name: 'God of War Ragnarök', tech: 'DLSS 3.7 + FG • FSR 3.1 • XeSS' },
            { name: 'Marvel’s Spider-Man Remastered', tech: 'DLSS 3 + FG • FSR 2 • XeSS' },
            { name: 'Forza Horizon 5', tech: 'DLSS 3 + FG • FSR 2.2 • XeSS' },
            { name: 'Starfield', tech: 'DLSS 3 + FG • FSR 3 • XeSS' },
            { name: 'Baldur’s Gate 3', tech: 'DLSS 2/3 • FSR 2.2' },
            { name: 'Ghost of Tsushima', tech: 'DLSS 3 + FG • FSR 3 • XeSS' },
            { name: 'Horizon Forbidden West', tech: 'DLSS 3 + FG • FSR 2.2 • XeSS' },
            { name: 'Indiana Jones & the Great Circle', tech: 'DLSS 3.7 + FG + RR' },
          ].map((g) => (
            <div
              key={g.name}
              className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] flex flex-col justify-between gap-1"
            >
              <div className="text-xs font-bold text-white">{g.name}</div>
              <div className="text-[10px] font-semibold text-cyan-300">{g.tech}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
