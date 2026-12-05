import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Gamepad2,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  FolderOpen,
  FolderPlus,
  Archive,
  RotateCcw,
  Search,
  X,
  Clock,
  FileArchive,
  Zap,
} from 'lucide-react';
import { CompressionProgressEvent, InstalledGame } from '../types/behvio';
import { LangCode, TranslationDict, tx } from '../i18n/translations';

interface GamesLibraryProps {
  games: InstalledGame[];
  scanning: boolean;
  onRescan: () => void;
  onUpdateGames: (games: InstalledGame[]) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  lang: LangCode;
  t: TranslationDict;
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const GamesLibrary: React.FC<GamesLibraryProps> = ({
  games,
  scanning,
  onRescan,
  onUpdateGames,
  onNotify,
  lang,
  t,
}) => {
  const [query, setQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<string>('ALL');
  const [compressMode, setCompressMode] = useState<'XPRESS8K' | 'LZX'>('XPRESS8K');
  const [progress, setProgress] = useState<CompressionProgressEvent | null>(null);
  const [busyGameId, setBusyGameId] = useState<string | null>(null);

  useEffect(() => {
    const off = window.behvio?.games.onCompressProgress?.((ev) => {
      setProgress(ev);
    });
    return () => {
      off?.();
    };
  }, []);

  const platforms = useMemo(() => {
    const set = new Set(games.map((g) => g.platform));
    return ['ALL', ...Array.from(set)];
  }, [games]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return games.filter((g) => {
      if (platformFilter !== 'ALL' && g.platform !== platformFilter) return false;
      if (q && !g.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [games, query, platformFilter]);

  const handleCompress = async (game: InstalledGame, mode: 'XPRESS8K' | 'LZX' | 'UNCOMPRESS') => {
    setBusyGameId(game.id);
    setProgress({
      gameId: game.id,
      mode,
      percent: 0,
      processedFiles: 0,
      totalFiles: 0,
      skippedFiles: 0,
      savedMB: 0,
      workers: 4,
      currentFile: 'Dosyalar analiz ediliyor...',
      elapsedSec: 0,
      etaSec: null,
    });
    try {
      const res = await window.behvio.games.compress(game.id, game.installPath, mode);
      if (res.ok) {
        onNotify(res.output ? `${res.message} (${res.output})` : res.message, 'success');
      } else {
        onNotify(res.message, 'error');
      }
    } finally {
      setBusyGameId(null);
      setProgress(null);
    }
  };

  const handleCancelCompress = async () => {
    await window.behvio.games.cancelCompress();
    setBusyGameId(null);
    setProgress(null);
  };

  const handleAddCustomFolder = async () => {
    const res = await window.behvio.games.addCustomFolder();
    if (res.ok && res.games) {
      onUpdateGames(res.games);
      onNotify(res.message, 'success');
    } else if (res.message && res.message !== 'İptal edildi.') {
      onNotify(res.message, 'error');
    }
  };

  const handleInstallLocalPatch = async (game: InstalledGame) => {
    const res = await window.behvio.autopatch.installLocalPatch(game.installPath, game.name);
    if (res.message !== 'İptal edildi.') {
      onNotify(res.message, res.ok ? 'success' : 'error');
    }
  };

  const handleBoostAndLaunch = async (game: InstalledGame) => {
    const res = await window.behvio.games.boostAndLaunch(game);
    onNotify(res.message, res.ok ? 'success' : 'error');
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <Gamepad2 className="w-5 h-5 text-violet-400" />
            {t.games.title}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {tx(lang, {
              tr: 'Tüm disklerdeki Steam, Epic, Riot, Xbox, EA, Ubisoft, GOG ve bağımsız oyunlar otomatik algılanır',
              en: 'Automatically detects Steam, Epic, Riot, Xbox, EA, Ubisoft, GOG, and standalone games across all drives',
              de: 'Erkennt automatisch Steam, Epic, Riot, Xbox, EA, Ubisoft, GOG und eigenständige Spiele auf allen Laufwerken',
              es: 'Detecta automáticamente juegos de Steam, Epic, Riot, Xbox, EA, Ubisoft, GOG e independientes en todos los discos',
              ru: 'Автоматически находит игры Steam, Epic, Riot, Xbox, EA, Ubisoft, GOG и отдельные игры на всех дисках',
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.games.searchPlaceholder}
              className="pl-8 pr-3 py-2 rounded-xl text-xs bg-white/[0.05] border border-white/[0.08] text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500/50 w-44"
            />
          </div>

          <button
            onClick={handleAddCustomFolder}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 border border-white/[0.08] transition cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              {tx(lang, {
                tr: 'Klasör Ekle',
                en: 'Add Folder',
                de: 'Ordner hinzufügen',
                es: 'Añadir Carpeta',
                ru: 'Добавить папку',
              })}
            </span>
          </button>

          <button
            onClick={onRescan}
            disabled={scanning}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-violet-500/20 hover:bg-violet-500/30 text-violet-200 border border-violet-500/30 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
            <span>{scanning ? t.games.scanning : t.games.rescan}</span>
          </button>
        </div>
      </div>

      {/* Filter & Compression Speed Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {platforms.map((p) => (
            <button
              key={p}
              onClick={() => setPlatformFilter(p)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                platformFilter === p
                  ? 'bg-violet-500/25 border-violet-400/45 text-white'
                  : 'bg-white/[0.03] border-white/[0.07] text-slate-400 hover:text-white'
              }`}
            >
              {p === 'ALL'
                ? `${tx(lang, { tr: 'Tümü', en: 'All', de: 'Alle', es: 'Todos', ru: 'Все' })} (${games.length})`
                : p}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] bg-black/30 p-1 rounded-xl border border-white/[0.07]">
          <span className="px-2 text-slate-400 font-semibold">
            {tx(lang, {
              tr: 'Sıkıştırma Modu:',
              en: 'Compression:',
              de: 'Komprimierung:',
              es: 'Compresión:',
              ru: 'Режим сжатия:',
            })}
          </span>
          <button
            onClick={() => setCompressMode('XPRESS8K')}
            className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
              compressMode === 'XPRESS8K'
                ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {tx(lang, {
              tr: 'Hızlı (XPRESS8K)',
              en: 'Fast (XPRESS8K)',
              de: 'Schnell (XPRESS8K)',
              es: 'Rápido (XPRESS8K)',
              ru: 'Быстрый (XPRESS8K)',
            })}
          </button>
          <button
            onClick={() => setCompressMode('LZX')}
            className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
              compressMode === 'LZX'
                ? 'bg-violet-500/25 text-violet-200 border border-violet-400/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {tx(lang, {
              tr: 'Maksimum (LZX)',
              en: 'Max (LZX)',
              de: 'Maximal (LZX)',
              es: 'Máximo (LZX)',
              ru: 'Максимум (LZX)',
            })}
          </button>
        </div>
      </div>

      {/* Games Grid */}
      {filtered.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center">
          <Gamepad2 className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <div className="text-sm font-bold text-white">
            {scanning ? t.games.emptyScanning : t.games.emptyTitle}
          </div>
          <p className="text-xs text-slate-400 mt-1">{t.games.emptySub}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((game) => {
            const isCompressingThis = busyGameId === game.id && progress?.gameId === game.id;
            return (
              <motion.div
                key={game.id}
                whileHover={{ y: -3 }}
                className="glass-card rounded-2xl overflow-hidden flex flex-col justify-between group"
              >
                <div>
                  <div className="h-32 relative bg-gradient-to-br from-violet-950/80 via-[#121625] to-cyan-950/60 overflow-hidden">
                    {game.coverUrl && (
                      <img
                        src={game.coverUrl}
                        alt={game.name}
                        loading="lazy"
                        className="w-full h-full object-cover opacity-85 group-hover:scale-105 transition duration-500"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0d1019] via-transparent to-black/35" />

                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-black/75 text-white border border-white/10">
                        {game.platform}
                      </span>
                      {game.sizeGB > 0 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-black/75 text-slate-200 border border-white/10">
                          {game.sizeGB} GB
                        </span>
                      )}
                    </div>

                    <div className="absolute top-2.5 right-2.5">
                      {game.hasAntiCheat ? (
                        <span
                          title={game.antiCheatName}
                          className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/25 text-amber-200 border border-amber-400/40 backdrop-blur-sm"
                        >
                          <ShieldAlert className="w-3 h-3" />
                          {game.antiCheatName || 'Anti-Cheat'}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 backdrop-blur-sm">
                          <ShieldCheck className="w-3 h-3" />
                          {t.games.singlePlayer}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-4">
                    <h3 className="text-sm font-bold text-white truncate" title={game.name}>
                      {game.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5" title={game.installPath}>
                      {game.installPath}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 space-y-2.5">
                  <button
                    onClick={() => handleBoostAndLaunch(game)}
                    disabled={busyGameId !== null}
                    className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-emerald-600/85 to-cyan-600/85 hover:from-emerald-500 hover:to-cyan-500 text-white shadow-md shadow-emerald-600/15 transition cursor-pointer disabled:opacity-40"
                  >
                    <Zap className="w-3.5 h-3.5 fill-white" />
                    <span>
                      {tx(lang, {
                        tr: 'Hızlandır & Oyna',
                        en: 'Boost & Play',
                        de: 'Boost & Spielen',
                        es: 'Impulsar y Jugar',
                        ru: 'Ускорить и играть',
                      })}
                    </span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleCompress(game, compressMode)}
                      disabled={busyGameId !== null}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold bg-violet-500/20 hover:bg-violet-500/30 text-violet-200 border border-violet-500/30 transition cursor-pointer disabled:opacity-40"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>
                        {isCompressingThis
                          ? `%${progress.percent}`
                          : `${t.games.compressBtn} (${compressMode === 'XPRESS8K' ? '8K' : 'LZX'})`}
                      </span>
                    </button>
                    <button
                      onClick={() => handleCompress(game, 'UNCOMPRESS')}
                      disabled={busyGameId !== null}
                      title={t.games.uncompressTitle}
                      className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 border border-white/[0.08] transition cursor-pointer disabled:opacity-40"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleInstallLocalPatch(game)}
                      disabled={busyGameId !== null}
                      title={tx(lang, {
                        tr: 'Yama Kur (.zip / .rar / .7z)',
                        en: 'Install Patch (.zip / .rar / .7z)',
                        de: 'Patch installieren (.zip / .rar / .7z)',
                        es: 'Instalar Parche (.zip / .rar / .7z)',
                        ru: 'Установить патч (.zip / .rar / .7z)',
                      })}
                      className="p-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-500/30 transition cursor-pointer disabled:opacity-35"
                    >
                      <FileArchive className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => window.behvio.shell.openPath(game.installPath)}
                      title={t.games.openFolderTitle}
                      className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 border border-white/[0.08] transition cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Live Compression Progress Bar + Elapsed & ETA Timer */}
                  {isCompressingThis && progress && (
                    <div className="p-3 rounded-xl bg-black/45 border border-violet-500/35 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-violet-200 flex items-center gap-1.5 tabular-nums">
                          <Clock className="w-3 h-3 text-cyan-400" />
                          {formatSeconds(progress.elapsedSec)}
                          {progress.etaSec !== null && (
                            <span className="text-slate-400">
                              • ~{formatSeconds(progress.etaSec)}
                            </span>
                          )}
                        </span>
                        <button
                          onClick={handleCancelCompress}
                          className="flex items-center gap-0.5 text-[10px] font-bold text-rose-300 hover:text-rose-200 cursor-pointer"
                        >
                          <X className="w-3 h-3" />{' '}
                          {tx(lang, {
                            tr: 'İptal',
                            en: 'Cancel',
                            de: 'Abbrechen',
                            es: 'Cancelar',
                            ru: 'Отмена',
                          })}
                        </button>
                      </div>

                      <div className="h-2 w-full bg-white/[0.08] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-400 rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(4, progress.percent)}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="truncate max-w-[150px]" title={progress.currentFile}>
                          {progress.currentFile}
                        </span>
                        <span className="shrink-0 tabular-nums text-emerald-300 font-bold">
                          {progress.savedMB >= 1024
                            ? `+${(progress.savedMB / 1024).toFixed(2)} GB`
                            : `+${progress.savedMB} MB`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
                        <span>{progress.workers}x CPU</span>
                        <span>
                          {progress.processedFiles} / {progress.totalFiles || '...'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
