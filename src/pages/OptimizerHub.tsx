import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  SlidersHorizontal,
  Trash2,
  RefreshCw,
  Power,
  MousePointer2,
  VideoOff,
  Gamepad2,
  CheckCircle2,
  Timer,
  MemoryStick,
  Cpu,
  Wifi,
  Zap,
  Gauge,
  Network,
} from 'lucide-react';
import { GamingTweaksState, JunkCategory, StartupAppItem } from '../types/behvio';

interface OptimizerHubProps {
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type TweakKey =
  | 'mouseAccel'
  | 'gameDvr'
  | 'gameMode'
  | 'timerRes'
  | 'mmcss'
  | 'networkThrottle'
  | 'powerThrottling'
  | 'hags'
  | 'tcpNoDelay';

export const OptimizerHub: React.FC<OptimizerHubProps> = ({ onNotify }) => {
  const [junk, setJunk] = useState<JunkCategory[]>([]);
  const [selectedJunk, setSelectedJunk] = useState<string[]>([]);
  const [startups, setStartups] = useState<StartupAppItem[]>([]);
  const [tweaks, setTweaks] = useState<GamingTweaksState | null>(null);
  const [loading, setLoading] = useState(true);
  const [cleaning, setCleaning] = useState(false);
  const [purgingRam, setPurgingRam] = useState(false);
  const [applyingBundle, setApplyingBundle] = useState(false);
  const [lastRamFreed, setLastRamFreed] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [j, s, tw] = await Promise.all([
        window.behvio.optimizer.scanJunk(),
        window.behvio.optimizer.listStartup(),
        window.behvio.optimizer.getTweaks(),
      ]);
      setJunk(j);
      setSelectedJunk(j.filter((x) => x.sizeMB > 0).map((x) => x.id));
      setStartups(s);
      setTweaks(tw);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const totalSelectedMB =
    Math.round(
      junk
        .filter((j) => selectedJunk.includes(j.id))
        .reduce((acc, x) => acc + x.sizeMB, 0) * 10
    ) / 10;

  const toggleJunkId = (id: string) => {
    setSelectedJunk((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCleanJunk = async () => {
    if (selectedJunk.length === 0) return;
    setCleaning(true);
    try {
      const res = await window.behvio.optimizer.cleanJunk(selectedJunk);
      onNotify(
        `Derin temizlik tamamlandı: ${res.freedMB} MB disk alanı açıldı (${res.deletedFiles} dosya).`,
        'success'
      );
      await loadAll();
    } finally {
      setCleaning(false);
    }
  };

  const handlePurgeRam = async () => {
    setPurgingRam(true);
    try {
      const res = await window.behvio.optimizer.purgeStandbyRam();
      if (res.ok) {
        setLastRamFreed(
          res.freedMB >= 1024
            ? `+${(res.freedMB / 1024).toFixed(2)} GB (${res.afterFreeGB} GB boş)`
            : `+${res.freedMB} MB (${res.afterFreeGB} GB boş)`
        );
      }
      onNotify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setPurgingRam(false);
    }
  };

  const handleApplyProBundle = async () => {
    setApplyingBundle(true);
    try {
      const res = await window.behvio.optimizer.applyProBundle();
      setTweaks(res.state);
      onNotify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setApplyingBundle(false);
    }
  };

  const handleToggleStartup = async (item: StartupAppItem) => {
    const res = await window.behvio.optimizer.toggleStartup(item, !item.enabled);
    onNotify(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      const updated = await window.behvio.optimizer.listStartup();
      setStartups(updated);
    }
  };

  const handleToggleTweak = async (key: TweakKey, nextVal: boolean) => {
    setBusyKey(key);
    try {
      const res = await window.behvio.optimizer.setTweak(key, nextVal);
      setTweaks(res.state);
      onNotify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const kernelSwitches: Array<{
    key: TweakKey;
    active: boolean;
    title: string;
    desc: string;
    badge: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: 'mmcss',
      active: Boolean(tweaks?.mmcssOptimized),
      title: 'MMCSS Oyun & GPU Önceliği',
      desc: 'SystemResponsiveness=0 ve GPU Priority=8 ile işlemci/GPU zamanlayıcısını ön plandaki oyuna adar.',
      badge: '%1 Low FPS',
      icon: Cpu,
    },
    {
      key: 'networkThrottle',
      active: Boolean(tweaks?.networkThrottleDisabled),
      title: 'Ağ Kısıtlamasını Kaldır',
      desc: 'NetworkThrottlingIndex sınırını kaldırarak oyun içi ağ paketlerinin gecikmesini ve jitterı azaltır.',
      badge: 'Düşük Jitter',
      icon: Wifi,
    },
    {
      key: 'powerThrottling',
      active: Boolean(tweaks?.powerThrottlingDisabled),
      title: 'CPU Power Throttling Kapat',
      desc: 'Windowsun işlemci çekirdeklerini düşük güç moduna çekip frekans kısmasını engeller.',
      badge: 'Tam Çekirdek',
      icon: Gauge,
    },
    {
      key: 'hags',
      active: Boolean(tweaks?.hagsEnabled),
      title: 'HAGS (Donanım GPU Zamanlama)',
      desc: 'DLSS 3/4/4.5 Frame Generation ve düşük render gecikmesi için GPU bellek yönetimini donanıma devreder.',
      badge: 'Frame Gen',
      icon: Zap,
    },
    {
      key: 'tcpNoDelay',
      active: Boolean(tweaks?.tcpNoDelayEnabled),
      title: 'TCP Nagle Kapat (NoDelay)',
      desc: 'TCPNoDelay ve TcpAckFrequency ile küçük oyun paketlerini bekletmeden anında sunucuya iletir.',
      badge: 'Anında Paket',
      icon: Network,
    },
    {
      key: 'mouseAccel',
      active: Boolean(tweaks?.mouseAccelDisabled),
      title: 'Saf Aim (Fare İvmesi Kapalı)',
      desc: 'İşaretçi hassasiyeti yapay hızlandırmasını kapatıp FPS oyunlarında 1:1 tutarlı nişan sağlar.',
      badge: 'Raw Input',
      icon: MousePointer2,
    },
    {
      key: 'gameDvr',
      active: Boolean(tweaks?.gameDvrDisabled),
      title: 'Xbox Game DVR Kaydını Kapat',
      desc: 'Arka planda gizli video kaydı yapan DVR yükünü kapatarak mikro takılmaları ortadan kaldırır.',
      badge: 'Drop Azaltır',
      icon: VideoOff,
    },
    {
      key: 'gameMode',
      active: Boolean(tweaks?.gameModeEnabled),
      title: 'Windows Yerel Oyun Modu',
      desc: 'Oyun sırasında arka plan Windows Update bildirimlerini ve görev çakışmalarını engeller.',
      badge: 'Stabilite',
      icon: Gamepad2,
    },
  ];

  return (
    <div className="space-y-5 pb-6">
      {/* Header + 1-Click Pro Bundle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-emerald-400" />
            PC Hızlandırma & Çekirdek Performans Motoru
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Gerçek Win32 0.5 ms zamanlayıcı, Standby RAM temizleyici, MMCSS/GPU önceliği ve geri alınabilir sistem ince ayarları
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={loadAll}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-white border border-white/[0.08] transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Yenile</span>
          </button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleApplyProBundle}
            disabled={applyingBundle}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white shadow-lg shadow-emerald-600/20 transition cursor-pointer disabled:opacity-40"
          >
            <Zap className="w-3.5 h-3.5 fill-white" />
            <span>{applyingBundle ? 'Uygulanıyor...' : 'Tüm Pro Ayarları Tek Tıkla Uygula'}</span>
          </motion.button>
        </div>
      </div>

      {/* Real-Time Kernel Engines: 0.5ms Timer + Standby RAM Purger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 0.5ms Timer Resolution */}
        <div className="glass-card-glow rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-cyan-400" />
              <span className="text-sm font-black text-white">0.5 ms Sistem Zamanlayıcı (Timer)</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Windows saat tikini <strong className="text-cyan-300">0.50 ms</strong> seviyesine sabitleyerek fare/klavye gecikmesini ve kare temposu dalgalanmasını azaltır.
            </p>
            <div className="text-[11px] text-slate-400 pt-1">
              Canlı Ölçüm:{' '}
              <strong className={tweaks?.timerResActive ? 'text-emerald-300' : 'text-white'}>
                {tweaks ? `${tweaks.timerResCurrentMs} ms` : '--'}
              </strong>
            </div>
          </div>

          <button
            onClick={() => handleToggleTweak('timerRes', !tweaks?.timerResActive)}
            disabled={busyKey === 'timerRes'}
            className={`shrink-0 px-4 py-2.5 rounded-xl text-xs font-black border transition cursor-pointer ${
              tweaks?.timerResActive
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-rose-200'
                : 'bg-cyan-500/20 border-cyan-400/45 text-cyan-100 hover:bg-cyan-500/30'
            }`}
          >
            {busyKey === 'timerRes'
              ? '...'
              : tweaks?.timerResActive
              ? '0.5 ms AKTİF'
              : '0.5 ms Kilitle'}
          </button>
        </div>

        {/* Standby RAM List Purger */}
        <div className="glass-card-glow rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <MemoryStick className="w-4 h-4 text-violet-400" />
              <span className="text-sm font-black text-white">Standby RAM Bellek Temizleyici</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Windowsun RAM&apos;de takılı bıraktığı Standby önbelleğini çekirdek API ile boşaltır — ağır oyunlardaki ani %1 Low FPS droplarını çözer.
            </p>
            <div className="text-[11px] text-emerald-300 font-semibold pt-1">
              {lastRamFreed ? `Son Temizlik: ${lastRamFreed}` : 'Oyun açmadan önce tek tıkla RAM tazele'}
            </div>
          </div>

          <button
            onClick={handlePurgeRam}
            disabled={purgingRam}
            className="shrink-0 px-4 py-2.5 rounded-xl text-xs font-black bg-violet-500/25 hover:bg-violet-500/35 text-violet-100 border border-violet-400/45 transition cursor-pointer disabled:opacity-40"
          >
            {purgingRam ? 'Temizleniyor...' : 'Standby RAM Temizle'}
          </button>
        </div>
      </div>

      {/* 8 Proven Reversible Kernel / System Gaming Switches */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {kernelSwitches.map((item) => {
          const Icon = item.icon;
          const isBusy = busyKey === item.key;
          return (
            <motion.button
              key={item.key}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.99 }}
              disabled={isBusy}
              onClick={() => handleToggleTweak(item.key, !item.active)}
              className={`p-4 rounded-2xl border text-left flex flex-col justify-between gap-2.5 transition cursor-pointer disabled:opacity-50 ${
                item.active
                  ? 'bg-emerald-500/12 border-emerald-400/40'
                  : 'glass-card'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Icon className={`w-4 h-4 ${item.active ? 'text-emerald-400' : 'text-violet-400'}`} />
                  <span
                    className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                      item.active
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : 'bg-white/[0.08] text-slate-400'
                    }`}
                  >
                    {isBusy ? '...' : item.active ? 'AKTİF' : item.badge}
                  </span>
                </div>
                <div className="text-xs font-bold text-white">{item.title}</div>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{item.desc}</p>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Bottom Split: Deep Junk Cleaner + Startup Manager */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 glass-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-amber-400" />
                  Gereksiz Dosya & Önbellek Temizleyici
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  C: diskindeki gerçek Temp, CrashDumps ve Shader önbelleklerini temizler
                </p>
              </div>
              <span className="text-sm font-black text-amber-300 tabular-nums">
                {totalSelectedMB} MB
              </span>
            </div>

            <div className="space-y-2">
              {junk.map((cat) => {
                const checked = selectedJunk.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    onClick={() => toggleJunkId(cat.id)}
                    className={`w-full p-3 rounded-xl border flex items-center justify-between text-left transition cursor-pointer ${
                      checked
                        ? 'bg-amber-500/10 border-amber-500/35'
                        : 'bg-white/[0.025] border-white/[0.06] opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          checked ? 'text-amber-400' : 'text-slate-600'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{cat.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {cat.fileCount} dosya • {cat.path}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-black text-white shrink-0 ml-2 tabular-nums">
                      {cat.sizeMB} MB
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            onClick={handleCleanJunk}
            disabled={cleaning || selectedJunk.length === 0}
            className="w-full py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-40"
          >
            <Trash2 className="w-4 h-4" />
            <span>
              {cleaning ? 'Temizleniyor...' : `Seçili ${totalSelectedMB} MB Gereksiz Dosyayı Temizle`}
            </span>
          </button>
        </div>

        <div className="lg:col-span-6 glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3.5">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Power className="w-4 h-4 text-cyan-400" />
                Windows Başlangıç Programları ({startups.length})
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                PC açılışını yavaşlatan programları tek tıkla kapat veya geri aç (yedekli)
              </p>
            </div>
          </div>

          {startups.length === 0 ? (
            <div className="text-xs text-slate-400 py-8 text-center">Başlangıç kaydı bulunamadı.</div>
          ) : (
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {startups.map((st) => (
                <div
                  key={st.id}
                  className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white truncate">{st.name}</span>
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                        {st.scope}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono truncate mt-0.5" title={st.command}>
                      {st.command}
                    </div>
                  </div>
                  <button
                    onClick={() => handleToggleStartup(st)}
                    className={`shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      st.enabled
                        ? 'bg-emerald-500/15 hover:bg-rose-500/20 text-emerald-300 hover:text-rose-200 border-emerald-500/30 hover:border-rose-500/40'
                        : 'bg-slate-800 hover:bg-emerald-500/20 text-slate-400 hover:text-emerald-200 border-white/10'
                    }`}
                  >
                    {st.enabled ? 'Açık (Kapat)' : 'Kapalı (Aç)'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
