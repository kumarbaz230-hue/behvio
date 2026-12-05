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

interface PatchHubProps {
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const PATCH_LANGS = [
  { code: 'tr', label: 'Türkçe (TR)' },
  { code: 'en', label: 'English (EN)' },
  { code: 'de', label: 'Deutsch (DE)' },
  { code: 'es', label: 'Español (ES)' },
  { code: 'ru', label: 'Русский (RU)' },
];

export const PatchHub: React.FC<PatchHubProps> = ({ onNotify }) => {
  const [targetLang, setTargetLang] = useState('tr');
  const [patchGames, setPatchGames] = useState<AutoPatchGameItem[]>([]);
  const [scanningPatches, setScanningPatches] = useState(true);
  const [busyPatchId, setBusyPatchId] = useState<string | null>(null);

  const [patchSearch, setPatchSearch] = useState('');
  const [communityRepos, setCommunityRepos] = useState<CommunityPatchRepo[]>([]);
  const [searchingCommunity, setSearchingCommunity] = useState(false);
  const [busyCommunityId, setBusyCommunityId] = useState<number | null>(null);

  const loadPatchGames = async () => {
    setScanningPatches(true);
    try {
      const list = await window.behvio.autopatch.scan();
      setPatchGames(list);
    } finally {
      setScanningPatches(false);
    }
  };

  const handleSearchCommunity = async (qOverride?: string) => {
    setSearchingCommunity(true);
    try {
      const list = await window.behvio.autopatch.searchCommunity(qOverride ?? patchSearch);
      setCommunityRepos(list);
    } finally {
      setSearchingCommunity(false);
    }
  };

  useEffect(() => {
    loadPatchGames();
    handleSearchCommunity('');
  }, []);

  const handleInstallPatch = async (g: AutoPatchGameItem) => {
    setBusyPatchId(g.gameId);
    onNotify(`${g.gameName} için sıfır gecikmeli oyun içi yama kuruluyor...`, 'info');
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
    onNotify(`${repo.name} yaması indiriliyor ve oyun klasörüne kuruluyor...`, 'info');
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
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/[0.06]">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <FileCode2 className="w-5 h-5 text-violet-400" />
            Behvio Yama Merkezi (Otomatik Kurulum & Katalog)
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Uyumlu oyunlara sıfır gecikmeli otomatik Türkçe yama kurar veya katalogdan indirip orijinalleri yedekleyerek yükler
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
                Yama Dili: {l.label}
              </option>
            ))}
          </select>

          <button
            onClick={loadPatchGames}
            disabled={scanningPatches}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-violet-500/20 hover:bg-violet-500/30 text-violet-200 border border-violet-500/30 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanningPatches ? 'animate-spin' : ''}`} />
            <span>Oyunları Tara</span>
          </button>
        </div>
      </div>

      {/* Anti-Cheat & Backup Safety Banner */}
      <div className="rounded-2xl p-3.5 bg-gradient-to-r from-emerald-500/10 via-cyan-500/10 to-violet-500/10 border border-emerald-500/25 flex items-center gap-3 text-xs text-slate-300">
        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
        <span>
          <strong className="text-white">Tam Yedekleme & Anti-Cheat Kalkanı:</strong> Her yama kurulumundan önce üzerine
          yazılan dosyalar <code className="text-cyan-300">D:\Behvio\backups</code> altına yedeklenir; tek tıkla
          orijinal oyuna dönebilirsin. Anti-Cheat korumalı multiplayer oyunlar ban riskine karşı kilitlidir.
        </span>
      </div>

      {/* Section 1: Automatic Direct In-Game Patcher (Mono & IL2CPP) */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
          <div>
            <h2 className="text-sm font-black text-white">
              Otomatik Oyun İçi Çeviri Yaması ({patchGames.length} Uyumlu Oyun)
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Bilgisayarında tespit edilen Mono &amp; IL2CPP oyunlarının kendi yazı motoruna doğrudan entegre olur (sıfır FPS kaybı).
            </p>
          </div>
        </div>

        {scanningPatches ? (
          <div className="text-xs text-slate-400 py-6 text-center">
            Bilgisayarındaki uyumlu oyunlar taranıyor...
          </div>
        ) : patchGames.length === 0 ? (
          <div className="text-xs text-slate-400 py-6 text-center">
            Bu motorla eşleşen tek kişilik oyun bulunamadı — diğer oyunların yamaları için aşağıdaki{' '}
            <strong className="text-white">Behvio Türkçe Yama Kataloğu</strong>&apos;nu veya{' '}
            <strong className="text-white">Oyunlarım</strong> sekmesindeki <code className="text-cyan-300">.zip/.rar/.7z</code>{' '}
            kurucusunu kullanabilirsin.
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
                          Yama Kurulu ({g.targetLang.toUpperCase()})
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-violet-500/25 text-violet-200 border border-violet-400/40">
                          {g.engineType === 'Unity-IL2CPP' ? 'IL2CPP Uyumlu' : 'Mono Uyumlu'}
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
                        <span>{isBusy ? 'Kaldırılıyor...' : 'Yamayı Kaldır'}</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => handleInstallPatch(g)}
                        disabled={isBusy}
                        className="flex-1 py-2 rounded-lg text-[11px] font-bold bg-gradient-to-r from-violet-600/85 to-cyan-600/85 hover:from-violet-500 hover:to-cyan-500 text-white flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isBusy ? 'Kuruluyor...' : 'Otomatik Yama Kur'}</span>
                      </button>
                    )}

                    <button
                      onClick={() => window.behvio.shell.openPath(g.installPath)}
                      title="Oyun Klasörünü Aç"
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

      {/* Section 2: Direct In-App Turkish Patch Catalog */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
          <div>
            <h2 className="text-sm font-black text-white">
              Behvio Türkçe Yama Kataloğu (Doğrudan İndir & Otomatik Kur)
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Oyun adını yaz — doğrudan .zip/.rar/.7z paketini indirir, orijinalleri yedekler ve oyun klasörüne kurar
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={patchSearch}
                onChange={(e) => setPatchSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearchCommunity()}
                placeholder="Oyun adı yaz (ör. RDR2, Witcher, GTA)..."
                className="pl-8 pr-3 py-2 rounded-xl text-xs bg-white/[0.05] border border-white/[0.08] text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500/50 w-64"
              />
            </div>
            <button
              onClick={() => handleSearchCommunity()}
              disabled={searchingCommunity}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-violet-500/25 hover:bg-violet-500/35 text-violet-100 border border-violet-400/35 cursor-pointer"
            >
              {searchingCommunity ? 'Aranıyor...' : 'Yama Ara'}
            </button>
          </div>
        </div>

        {communityRepos.length === 0 ? (
          <div className="text-xs text-slate-400 py-6 text-center">
            {searchingCommunity ? 'Türkçe yama paketleri taranıyor...' : 'Eşleşen yama paketi bulunamadı.'}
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
                          PC&apos;de Bulundu: {repo.matchedGameName}
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white/[0.06] text-slate-300">
                          Klasör Seçerek Kur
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
                      <span>{isBusy ? 'Kaldırılıyor...' : 'Yamayı Kaldır (Orijinale Dön)'}</span>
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
                          ? 'İndiriliyor ve Kuruluyor...'
                          : repo.matchedInstallPath
                          ? 'Tek Tıkla İndir & Kur'
                          : 'İndir & Klasöre Kur'}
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
