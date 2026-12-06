import React, { useEffect, useState } from 'react';
import { Gauge, Power, Minimize2, Lock, Eye } from 'lucide-react';
import { FrameGenHudMetrics, FrameGenOptions } from '../types/behvio';
import { LangCode } from '../i18n/translations';

interface OsdStudioProps {
  lang: LangCode;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const OsdStudio: React.FC<OsdStudioProps> = ({ onNotify }) => {
  const [hudActive, setHudActive] = useState(false);
  const [live, setLive] = useState<FrameGenHudMetrics | null>(null);
  const [hudCorner, setHudCorner] = useState<'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'>('top-left');
  const [hudStyle, setHudStyle] = useState<'transparent' | 'glass'>('transparent');
  const [hudClickThrough, setHudClickThrough] = useState(true);
  const [showFps, setShowFps] = useState(true);
  const [showGpu, setShowGpu] = useState(true);
  const [showCpu, setShowCpu] = useState(true);
  const [showRam, setShowRam] = useState(true);
  const [showDisk, setShowDisk] = useState(true);

  const buildOpts = (): Partial<FrameGenOptions> => ({
    fgType: 'off',
    multiplier: 2,
    scaleType: 'off',
    borderless: false,
    showFps: true,
    hudCorner,
    hudStyle,
    hudClickThrough,
    hudShowFps: showFps,
    hudShowGpu: showGpu,
    hudShowCpu: showCpu,
    hudShowRam: showRam,
    hudShowDisk: showDisk,
  });

  useEffect(() => {
    window.behvio.framegen.getEnv().then((e) => {
      setHudActive(Boolean(e.hudActive));
      if (e.latestMetrics) setLive(e.latestMetrics);
    });
    const off = window.behvio.framegen.onMetrics?.((m) => setLive(m));
    return () => off?.();
  }, []);

  // Push live setting updates when HUD is active
  useEffect(() => {
    if (hudActive) {
      window.behvio.framegen.toggleHud(true, buildOpts()).catch(() => {});
    }
  }, [hudCorner, hudStyle, hudClickThrough, showFps, showGpu, showCpu, showRam, showDisk]);

  const handleToggle = async () => {
    const next = !hudActive;
    await window.behvio.framegen.toggleHud(next, buildOpts());
    setHudActive(next);
    onNotify(
      next
        ? 'Behvio Canlı OSD açıldı! Oyun içinde tıklama kilidi aktif.'
        : 'Behvio Canlı OSD kapatıldı.',
      next ? 'success' : 'info'
    );
  };

  const handlePinAndTray = async () => {
    await window.behvio.framegen.toggleHud(true, buildOpts());
    setHudActive(true);
    await window.behvio.window.minimizeToTray?.();
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/[0.06]">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <Gauge className="w-5 h-5 text-emerald-400" />
            Canlı OSD — FPS, Sıcaklık ve Sistem Göstergesi
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Tek tıkla aç/kapat, istediğin metrikleri seç, ekranın dilediğin köşesine sabitle ve oyun içinde dokunulmaz yap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleToggle}
            className={`px-6 py-3 rounded-xl text-xs font-black flex items-center gap-2 shadow-lg transition cursor-pointer ${
              hudActive
                ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/25'
                : 'bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white shadow-emerald-600/25'
            }`}
          >
            <Power className="w-4 h-4" />
            {hudActive ? 'OSD Göstergesini Kapat' : 'OSD Göstergesini Aç'}
          </button>

          <button
            onClick={handlePinAndTray}
            className="px-4 py-3 rounded-xl text-xs font-bold bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-slate-100 flex items-center gap-2 cursor-pointer"
          >
            <Minimize2 className="w-4 h-4 text-cyan-300" />
            Tepsiye Küçült & Sabitle
          </button>
        </div>
      </div>

      {/* Live Preview Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Canlı FPS</div>
          <div className="text-2xl font-black text-emerald-300 tabular-nums mt-1">
            {live ? live.outputFps : '--'}
          </div>
          <div className="text-[11px] text-slate-400">
            1% Low: {live ? live.onePercentLowFps : '--'} • {live ? `${live.frameTimeMs} ms` : '--'}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[10px] font-bold text-slate-400 uppercase">GPU</div>
          <div className="text-2xl font-black text-cyan-300 tabular-nums mt-1">
            {live ? `${live.gpuLoad}%` : '--'}
          </div>
          <div className="text-[11px] text-slate-400">
            Sıcaklık: {live?.gpuTemp ? `${live.gpuTemp}°C` : '--'}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[10px] font-bold text-slate-400 uppercase">CPU</div>
          <div className="text-2xl font-black text-violet-300 tabular-nums mt-1">
            {live ? `${live.cpuLoad}%` : '--'}
          </div>
          <div className="text-[11px] text-slate-400">
            Sıcaklık: {live?.cpuTemp ? `${live.cpuTemp}°C` : '--'}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[10px] font-bold text-slate-400 uppercase">RAM</div>
          <div className="text-2xl font-black text-amber-300 tabular-nums mt-1">
            {live ? `${live.ramPercent}%` : '--'}
          </div>
          <div className="text-[11px] text-slate-400">
            {live ? `${live.ramUsedGB} / ${live.ramTotalGB} GB` : '--'}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <div className="text-[10px] font-bold text-slate-400 uppercase">SSD / Disk</div>
          <div className="text-2xl font-black text-fuchsia-300 tabular-nums mt-1">
            {live ? `${live.diskPercent}%` : '--'}
          </div>
          <div className="text-[11px] text-slate-400">Aktif Kullanım</div>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-2">
            <Eye className="w-4 h-4" /> Gösterilecek Öğeler (Aç / Kapat)
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                ['FPS + 1% Low + ms', showFps, setShowFps],
                ['GPU Kullanımı & °C', showGpu, setShowGpu],
                ['CPU Kullanımı & °C', showCpu, setShowCpu],
                ['RAM Kullanımı (% / GB)', showRam, setShowRam],
                ['SSD / Disk Kullanımı', showDisk, setShowDisk],
              ] as const
            ).map(([label, active, setter]) => (
              <button
                key={label}
                onClick={() => (setter as React.Dispatch<React.SetStateAction<boolean>>)(!active)}
                className={`p-3 rounded-xl border text-left text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-white'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                }`}
              >
                {active ? '✓ ' : '○ '}
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-2">
            <Lock className="w-4 h-4" /> Konum, Görünüm ve Oyun Kilidi
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['top-left', 'Sol Üst Köşe'],
                ['top-right', 'Sağ Üst Köşe'],
                ['bottom-left', 'Sol Alt Köşe'],
                ['bottom-right', 'Sağ Alt Köşe'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                onClick={() => setHudCorner(val)}
                className={`py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  hudCorner === val
                    ? 'bg-cyan-500/25 border-cyan-400/60 text-white'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setHudStyle('transparent')}
              className={`py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                hudStyle === 'transparent'
                  ? 'bg-violet-500/25 border-violet-400/60 text-white'
                  : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
              }`}
            >
              Tam Şeffaf OSD
            </button>
            <button
              onClick={() => setHudStyle('glass')}
              className={`py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                hudStyle === 'glass'
                  ? 'bg-violet-500/25 border-violet-400/60 text-white'
                  : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
              }`}
            >
              Şık Cam Kart
            </button>
          </div>

          <label className="flex items-center justify-between p-3 rounded-xl bg-black/30 border border-white/[0.08] cursor-pointer">
            <div>
              <div className="text-xs font-bold text-white">Oyun İçi Tıklama Kilidi</div>
              <div className="text-[11px] text-slate-400">
                Açıkken OSD&apos;ye tıklanmaz, oyun içinde asla odağı bozmaz.
              </div>
            </div>
            <input
              type="checkbox"
              checked={hudClickThrough}
              onChange={(e) => setHudClickThrough(e.target.checked)}
              className="w-4 h-4 accent-emerald-400"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
