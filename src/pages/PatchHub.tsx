import React, { useEffect, useState } from 'react';
import {
  Download,
  Trash2,
  RefreshCw,
  Search,
  Star,
  ShieldCheck,
  FileCode2,
  FolderOpen,
} from 'lucide-react';
import { AutoPatchGameItem, CommunityPatchRepo } from '../types/behvio';
import { LangCode, tx } from '../i18n/translations';
import { pageCache } from '../utils/pageCache';

interface PatchHubProps {
  lang: LangCode;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const PATCH_LANGS = [
  { code: 'tr', label: 'Türkçe (TR)' },
  { code: 'en', label: 'English (EN)' },
  { code: 'de', label: 'Deutsch (DE)' },
  { code: 'es', label: 'Español (ES)' },
  { code: 'ru', label: 'Русский (RU)' },
];

export const PatchHub: React.FC<PatchHubProps> = ({ lang, onNotify }) => {
  const [targetLang, setTargetLang] = useState('tr');
  const [patchGames, setPatchGames] = useState<AutoPatchGameItem[]>(() => pageCache.patchGames || []);
  const [scanningPatches, setScanningPatches] = useState(() => !pageCache.patchGames);
  const [busyPatchId, setBusyPatchId] = useState<string | null>(null);

  const [patchSearch, setPatchSearch] = useState('');
  const [communityRepos, setCommunityRepos] = useState<CommunityPatchRepo[]>(
    () => pageCache.communityPatches || []
  );
  const [searchingCommunity, setSearchingCommunity] = useState(false);
  const [busyCommunityId, setBusyCommunityId] = useState<number | null>(null);

  const loadPatchGames = async () => {
    setScanningPatches(true);
    try {
      const list = await window.behvio.autopatch.scan();
      pageCache.patchGames = list;
      setPatchGames(list);
    } finally {
      setScanningPatches(false);
    }
  };

  const handleSearchCommunity = async (qOverride?: string) => {
    setSearchingCommunity(true);
    try {
      const q = qOverride ?? patchSearch;
      const list = await window.behvio.autopatch.searchCommunity(q);
      if (!q) pageCache.communityPatches = list;
      setCommunityRepos(list);
    } finally {
      setSearchingCommunity(false);
    }
  };

  useEffect(() => {
    if (!pageCache.patchGames) loadPatchGames();
    if (!pageCache.communityPatches) handleSearchCommunity('');
  }, []);

  const handleInstallPatch = async (g: AutoPatchGameItem) => {
    setBusyPatchId(g.gameId);
    try {
      const res = await window.behvio.autopatch.install(
        g.installPath,
        g.engineType,
        targetLang,
        g.hasAntiCheat
      );
      onNotify(res.message, res.ok ? 'success' : 'error');
      if (res.ok) await loadPatchGames();
    } finally {
      setBusyPatchId(null);
    }
  };

  const handleUninstallPatch = async (g: AutoPatchGameItem) => {
    setBusyPatchId(g.gameId);
    try {
      const res = await window.behvio.autopatch.uninstall(g.installPath);
      onNotify(res.message, res.ok ? 'success' : 'error');
      if (res.ok) await loadPatchGames();
    } finally {
      setBusyPatchId(null);
    }
  };

  const handleInstallCommunityPatch = async (repo: CommunityPatchRepo) => {
    setBusyCommunityId(repo.id);
    try {
      const res = await window.behvio.autopatch.installCommunityPatch(
        repo.id,
        repo.name,
        repo.downloadUrl,
        repo.assetName,
        repo.matchedInstallPath
      );
      onNotify(res.message, res.ok ? 'success' : 'error');
      if (res.ok) await handleSearchCommunity();
    } finally {
      setBusyCommunityId(null);
    }
  };

  const handleUninstallCommunityPatch = async (repo: CommunityPatchRepo) => {
    setBusyCommunityId(repo.id);
    try {
      const res = await window.behvio.autopatch.uninstallCommunityPatch(repo.id);
      onNotify(res.message, res.ok ? 'success' : 'error');
      if (res.ok) await handleSearchCommunity();
    } finally {
      setBusyCommunityId(null);
    }
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/[0.06]">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <FileCode2 className="w-5 h-5 text-violet-400" />
            {tx(lang, {
              tr: 'Behvio Yama Merkezi (Otomatik Kurulum & Katalog)',
              en: 'Behvio Patch Hub (Auto-Installer & Catalog)',
              de: 'Behvio Patch-Center (Auto-Installer & Katalog)',
              es: 'Centro de Parches Behvio (Auto-Instalador y Catálogo)',
              ru: 'Центр патчей Behvio (Авто-установка и Каталог)',
            })}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {tx(lang, {
              tr: 'Uyumlu oyunlara otomatik dil yaması kurar veya katalogdan indirip orijinalleri yedekleyerek yükler',
              en: 'Installs automatic in-game language patches or downloads community patches with automatic file backup',
              de: 'Installiert automatische Sprach-Patches oder lädt Katalog-Patches inklusive Backup herunter',
              es: 'Instala parches automáticos de idioma o descarga parches del catálogo con copia de seguridad',
              ru: 'Устанавливает автоматические языковые патчи или скачивает переводы из каталога с резервной копией',
            })}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            className="px-3 py-2 rounded-xl text-xs font-bold bg-[#0a0e18] border border-white/10 text-white focus:outline-none"
          >
            {PATCH_LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>

          <button
            onClick={loadPatchGames}
            disabled={scanningPatches}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-violet-500/20 hover:bg-violet-500/30 text-violet-200 border border-violet-500/30 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanningPatches ? 'animate-spin' : ''}`} />
            <span>
              {tx(lang, {
                tr: 'Oyunları Tara',
                en: 'Scan Games',
                de: 'Spiele scannen',
                es: 'Escanear Juegos',
                ru: 'Сканировать игры',
              })}
            </span>
          </button>
        </div>
      </div>

      {/* Backup Banner */}
      <div className="rounded-2xl p-3.5 bg-gradient-to-r from-emerald-500/10 via-cyan-500/10 to-violet-500/10 border border-emerald-500/25 flex items-center gap-3 text-xs text-slate-300">
        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
        <span>
          {tx(lang, {
            tr: 'Tam Yedekleme Koruması: Her yama kurulumundan önce değişen dosyalar otomatik yedeklenir; dilediğin an tek tıkla orijinale dönebilirsin.',
            en: 'Full Backup Protection: Overwritten files are backed up automatically before every patch so you can restore anytime with 1 click.',
            de: 'Voller Backup-Schutz: Vor jeder Patch-Installation werden Originaldateien automatisch gesichert.',
            es: 'Protección de Copia Completa: Los archivos originales se respaldan antes de instalar cualquier parche.',
            ru: 'Полная защита: Оригинальные файлы автоматически сохраняются перед установкой любого патча.',
          })}
        </span>
      </div>

      {/* Section 1: Mono & IL2CPP Auto Patcher */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
          <div>
            <h2 className="text-sm font-black text-white">
              {tx(lang, {
                tr: `Otomatik Oyun İçi Çeviri Yaması (${patchGames.length})`,
                en: `Automatic In-Game Translation Patcher (${patchGames.length})`,
                de: `Automatischer In-Game-Übersetzungspatcher (${patchGames.length})`,
                es: `Parche de Traducción Automática (${patchGames.length})`,
                ru: `Автоматический переводчик в игре (${patchGames.length})`,
              })}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {tx(lang, {
                tr: 'Mono & IL2CPP tabanlı oyunların yazı motoruna doğrudan entegre olur.',
                en: 'Integrates directly into Mono & IL2CPP game text engines with zero FPS loss.',
                de: 'Integriert sich direkt in Mono- & IL2CPP-Spiele ohne FPS-Verlust.',
                es: 'Se integra directamente en motores Mono e IL2CPP sin pérdida de FPS.',
                ru: 'Интегрируется напрямую в движок игр Mono и IL2CPP без потери FPS.',
              })}
            </p>
          </div>
        </div>

        {scanningPatches ? (
          <div className="text-xs text-slate-400 py-6 text-center">...</div>
        ) : patchGames.length === 0 ? (
          <div className="text-xs text-slate-400 py-6 text-center">
            {tx(lang, {
              tr: 'Uyumlu Mono/IL2CPP oyunu bulunamadı — diğer oyunların yamaları için aşağıdaki Yama Kataloğunu kullanabilirsin.',
              en: 'No Mono/IL2CPP games found — use the Patch Catalog below for other games.',
              de: 'Keine Mono/IL2CPP-Spiele gefunden — nutze den Patch-Katalog unten für andere Spiele.',
              es: 'No se encontraron juegos Mono/IL2CPP — usa el Catálogo de Parches abajo.',
              ru: 'Игры на Mono/IL2CPP не найдены — используйте Каталог патчей ниже.',
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {patchGames.map((g) => {
              const isBusy = busyPatchId === g.gameId;
              return (
                <div
                  key={g.gameId}
                  className="rounded-xl bg-black/35 border border-white/[0.07] overflow-hidden flex flex-col justify-between"
                >
                  <div className="h-28 relative bg-gradient-to-br from-violet-950/70 to-cyan-950/60">
                    {g.coverUrl && (
                      <img
                        src={g.coverUrl}
                        alt={g.gameName}
                        className="w-full h-full object-cover opacity-85"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b0f1a] via-transparent to-black/30" />
                    <div className="absolute top-2.5 left-2.5">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-black/75 text-white border border-white/10">
                        {g.platform}
                      </span>
                    </div>
                    <div className="absolute top-2.5 right-2.5">
                      {g.patchInstalled ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/25 text-emerald-200 border border-emerald-400/40">
                          {g.targetLang.toUpperCase()}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-violet-500/25 text-violet-200 border border-violet-400/40">
                          {g.engineType === 'Unity-IL2CPP' ? 'IL2CPP' : 'Mono'}
                        </span>
                      )}
                    </div>
                    <div className="absolute bottom-2.5 left-3 right-3 text-sm font-bold text-white truncate">
                      {g.gameName}
                    </div>
                  </div>

                  <div className="p-3 flex items-center gap-2">
                    {g.patchInstalled ? (
                      <button
                        onClick={() => handleUninstallPatch(g)}
                        disabled={isBusy}
                        className="flex-1 py-2 rounded-lg text-[11px] font-bold bg-rose-500/18 hover:bg-rose-500/28 text-rose-200 border border-rose-500/35 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {isBusy
                            ? '...'
                            : tx(lang, {
                                tr: 'Yamayı Kaldır',
                                en: 'Remove Patch',
                                de: 'Patch entfernen',
                                es: 'Quitar Parche',
                                ru: 'Удалить патч',
                              })}
                        </span>
                      </button>
                    ) : (
                      <button
                        onClick={() => handleInstallPatch(g)}
                        disabled={isBusy}
                        className="flex-1 py-2 rounded-lg text-[11px] font-bold bg-gradient-to-r from-violet-600/85 to-cyan-600/85 hover:from-violet-500 hover:to-cyan-500 text-white flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {isBusy
                            ? '...'
                            : tx(lang, {
                                tr: 'Otomatik Yama Kur',
                                en: 'Install Auto-Patch',
                                de: 'Auto-Patch installieren',
                                es: 'Instalar Auto-Parche',
                                ru: 'Установить авто-патч',
                              })}
                        </span>
                      </button>
                    )}

                    <button
                      onClick={() => window.behvio.shell.openPath(g.installPath)}
                      className="p-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 border border-white/[0.08] cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: Patch Catalog */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
          <div>
            <h2 className="text-sm font-black text-white">
              {tx(lang, {
                tr: 'Behvio Yama Kataloğu (Doğrudan İndir & Otomatik Kur)',
                en: 'Behvio Patch Catalog (Direct Download & Auto-Install)',
                de: 'Behvio Patch-Katalog (Direkt-Download & Auto-Setup)',
                es: 'Catálogo de Parches Behvio (Descarga e Instalación Directa)',
                ru: 'Каталог патчей Behvio (Скачивание и Авто-установка)',
              })}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {tx(lang, {
                tr: 'Oyun adını yaz — yama paketini indirir, orijinalleri yedekler ve oyun klasörüne kurar',
                en: 'Search by game title — downloads the archive, backs up originals, and extracts into the game folder',
                de: 'Spielnamen eingeben — lädt das Archiv herunter, sichert Originale und installiert automatisch',
                es: 'Escribe el nombre del juego — descarga el parche y lo instala en la carpeta del juego',
                ru: 'Введите название игры — скачивает архив и устанавливает прямо в папку с игрой',
              })}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={patchSearch}
                onChange={(e) => setPatchSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearchCommunity()}
                placeholder={tx(lang, {
                  tr: 'Oyun adı yaz (ör. RDR2, Witcher, GTA)...',
                  en: 'Search game (e.g. RDR2, Witcher, GTA)...',
                  de: 'Spiel suchen (z. B. RDR2, Witcher)...',
                  es: 'Buscar juego (ej. RDR2, Witcher)...',
                  ru: 'Поиск игры (напр. RDR2, Witcher)...',
                })}
                className="pl-8 pr-3 py-2 rounded-xl text-xs bg-white/[0.05] border border-white/[0.08] text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500/50 w-64"
              />
            </div>
            <button
              onClick={() => handleSearchCommunity()}
              disabled={searchingCommunity}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-violet-500/25 hover:bg-violet-500/35 text-violet-100 border border-violet-400/35 cursor-pointer"
            >
              {searchingCommunity
                ? '...'
                : tx(lang, {
                    tr: 'Yama Ara',
                    en: 'Search',
                    de: 'Suchen',
                    es: 'Buscar',
                    ru: 'Найти',
                  })}
            </button>
          </div>
        </div>

        {communityRepos.length === 0 ? (
          <div className="text-xs text-slate-400 py-6 text-center">
            {searchingCommunity
              ? '...'
              : tx(lang, {
                  tr: 'Eşleşen yama paketi bulunamadı.',
                  en: 'No matching patch packages found.',
                  de: 'Keine passenden Patch-Pakete gefunden.',
                  es: 'No se encontraron paquetes de parches.',
                  ru: 'Подходящие патчи не найдены.',
                })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {communityRepos.map((repo) => {
              const isBusy = busyCommunityId === repo.id;
              return (
                <div
                  key={repo.id}
                  className="p-4 rounded-xl bg-black/35 border border-white/[0.07] flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-white truncate">{repo.name}</span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300 shrink-0">
                        <Star className="w-3 h-3 fill-amber-300" /> {repo.rating}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2">{repo.description}</p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {repo.matchedGameName ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          ✓ {repo.matchedGameName}
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white/[0.06] text-slate-300">
                          {tx(lang, {
                            tr: 'Klasör Seçerek Kur',
                            en: 'Select Folder to Install',
                            de: 'Ordner wählen',
                            es: 'Elegir Carpeta',
                            ru: 'Выбрать папку',
                          })}
                        </span>
                      )}
                      {repo.assetSizeMB > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300">
                          {repo.assetSizeMB} MB
                        </span>
                      )}
                    </div>
                  </div>

                  {repo.isInstalledBackup ? (
                    <button
                      onClick={() => handleUninstallCommunityPatch(repo)}
                      disabled={isBusy}
                      className="w-full py-2 rounded-lg text-[11px] font-bold bg-rose-500/18 hover:bg-rose-500/30 text-rose-200 border border-rose-500/35 flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {isBusy
                          ? '...'
                          : tx(lang, {
                              tr: 'Yamayı Kaldır (Orijinale Dön)',
                              en: 'Uninstall Patch (Restore)',
                              de: 'Patch entfernen (Backup)',
                              es: 'Quitar Parche (Restaurar)',
                              ru: 'Удалить патч (Вернуть оригинал)',
                            })}
                      </span>
                    </button>
                  ) : (
                    <button
                      onClick={() => handleInstallCommunityPatch(repo)}
                      disabled={isBusy}
                      className="w-full py-2 rounded-lg text-[11px] font-bold bg-gradient-to-r from-violet-600/80 to-cyan-600/80 hover:from-violet-500 hover:to-cyan-500 text-white flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        {isBusy
                          ? '...'
                          : repo.matchedInstallPath
                          ? tx(lang, {
                              tr: 'Tek Tıkla İndir & Kur',
                              en: '1-Click Download & Install',
                              de: '1-Klick Download & Setup',
                              es: 'Descargar e Instalar en 1 Clic',
                              ru: 'Скачать и установить в 1 клик',
                            })
                          : tx(lang, {
                              tr: 'İndir & Klasöre Kur',
                              en: 'Download & Install to Folder',
                              de: 'Herunterladen & Installieren',
                              es: 'Descargar e Instalar',
                              ru: 'Скачать и выбрать папку',
                            })}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
