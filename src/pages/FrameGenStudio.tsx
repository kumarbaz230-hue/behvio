import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { MonitorPlay, Play, Square, CheckCircle2, AlertTriangle, Keyboard } from 'lucide-react';
import { FrameGenEnvironment } from '../types/behvio';

interface FrameGenStudioProps {
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, checked, onChange }) => (
  <div className="flex items-center justify-between py-2">
    <span className="text-xs font-medium text-slate-300">{label}</span>
    <button
      onClick={() => onChange(!checked)}
      className={`w-10 h-5 rounded-full transition-colors relative cursor-pointer ${
        checked ? 'bg-violet-500' : 'bg-white/10'
      }`}
    >
      <span
        className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${
          checked ? 'left-5' : 'left-0.5'
        }`}
      />
    </button>
  </div>
);

export const FrameGenStudio: React.FC<FrameGenStudioProps> = ({ onNotify }) => {
  const [env, setEnv] = useState<FrameGenEnvironment | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Simple, clean settings persisted in localStorage
  const [fgType, setFgType] = useState<'off' | 'fg40' | 'fg45'>('fg45');
  const [fgMode, setFgMode] = useState<'fixed' | 'adaptive'>('fixed');
  const [multiplier, setMultiplier] = useState<2 | 3 | 4>(2);
  const [flowScale, setFlowScale] = useState(75);
  const [perfMode, setPerfMode] = useState(false);

  const [scaleType, setScaleType] = useState<'off' | 'behvio-ai' | 'fsr' | 'nis' | 'integer'>('behvio-ai');
  const [scaleMode, setScaleMode] = useState<'auto' | 'custom'>('auto');
  const [sharpness, setSharpness] = useState(5);
  const [borderless, setBorderless] = useState(true);

  const [syncMode, setSyncMode] = useState<'off' | 'default' | 'vsync'>('default');
  const [lowLatency, setLowLatency] = useState(true);
  const [showFps, setShowFps] = useState(true);
  const [delaySec, setDelaySec] = useState<3 | 5>(5);

  const loadEnv = useCallback(async () => {
    const data = await window.behvio.framegen.getEnv();
    setEnv(data);
  }, []);

  useEffect(() => {
    loadEnv();
  }, [loadEnv]);

  const stopCountdown = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setCountdown(null);
  };

  const triggerScaleNow = useCallback(async () => {
    const res = await window.behvio.framegen.scaleForeground();
    onNotify(res.message, res.ok ? 'success' : 'error');
    await loadEnv();
  }, [loadEnv, onNotify]);

  const handleStopScaling = useCallback(async () => {
    stopCountdown();
    const res = await window.behvio.framegen.restoreScaled();
    onNotify(res.message, res.ok ? 'info' : 'error');
    await loadEnv();
  }, [loadEnv, onNotify]);

  const handleStartScale = useCallback(() => {
    if (env?.isScalingActive) {
      handleStopScaling();
      return;
    }
    if (countdown !== null) {
      stopCountdown();
      onNotify('Ölçekleme geri sayımı iptal edildi.', 'info');
      return;
    }

    let left = delaySec;
    setCountdown(left);
    onNotify(`Oyun penceresine tıkla — ${left} saniye içinde ölçeklenecek.`, 'info');

    timerRef.current = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        stopCountdown();
        triggerScaleNow();
      } else {
        setCountdown(left);
      }
    }, 1000);
  }, [countdown, delaySec, env?.isScalingActive, handleStopScaling, onNotify, triggerScaleNow]);

  // Listen for global hotkey Ctrl + Alt + S (instant scale without countdown)
  useEffect(() => {
    const off = window.behvio.framegen.onHotkeyScale(() => {
      if (env?.isScalingActive) handleStopScaling();
      else triggerScaleNow();
    });
    return () => {
      off?.();
    };
  }, [env?.isScalingActive, handleStopScaling, triggerScaleNow]);

  useEffect(() => () => stopCountdown(), []);

  return (
    <div className="space-y-5 pb-6">
      {/* Clean Header + Single Big "Ölçekle" Action */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/[0.06]">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <MonitorPlay className="w-5 h-5 text-violet-400" />
            Ölçekleme & Kare Üretimi
          </h1>
          <div className="flex items-center gap-3 text-xs text-slate-400 mt-1">
            <span>Oyunu pencereli modda aç, Ölçekle butonuna bas ve oyuna geç</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/[0.06] text-slate-300 font-mono text-[11px]">
              <Keyboard className="w-3 h-3 text-cyan-400" /> Ctrl + Alt + S
            </span>
          </div>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          onClick={handleStartScale}
          className={`px-7 py-3 rounded-xl text-sm font-black flex items-center gap-2.5 shadow-xl transition cursor-pointer ${
            env?.isScalingActive
              ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/25'
              : countdown !== null
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/25'
              : 'bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white shadow-violet-600/30'
          }`}
        >
          {env?.isScalingActive ? (
            <>
              <Square className="w-4 h-4 fill-current" />
              <span>Ölçeklemeyi Durdur</span>
            </>
          ) : countdown !== null ? (
            <>
              <span className="tabular-nums">Oyuna Geç ({countdown} sn)...</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-current" />
              <span>Ölçekle</span>
            </>
          )}
        </motion.button>
      </div>

      {/* Simple 3-Column Control Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Column 1: Frame Generation */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="text-xs font-black uppercase tracking-wider text-violet-300 border-b border-white/[0.07] pb-2.5">
            Kare Üretimi
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">Tür</label>
              <select
                value={fgType}
                onChange={(e) => setFgType(e.target.value as 'off' | 'fg40' | 'fg45')}
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-[#0a0e18] border border-white/10 text-white focus:outline-none focus:border-violet-500/60"
              >
                <option value="off">Kapalı</option>
                <option value="fg40">Behvio FG 4.0</option>
                <option value="fg45">Behvio FG 4.5</option>
              </select>
            </div>

            {fgType !== 'off' && (
              <>
                <div>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">Mod</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setFgMode('fixed')}
                      className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        fgMode === 'fixed'
                          ? 'bg-violet-500/25 border-violet-400/50 text-white'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                      }`}
                    >
                      Sabit
                    </button>
                    <button
                      onClick={() => setFgMode('adaptive')}
                      className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        fgMode === 'adaptive'
                          ? 'bg-violet-500/25 border-violet-400/50 text-white'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                      }`}
                    >
                      Uyarlanabilir
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">Çarpan</label>
                  <div className="grid grid-cols-3 gap-2">
                    {([2, 3, 4] as const).map((m) => (
                      <button
                        key={m}
                        onClick={() => setMultiplier(m)}
                        className={`py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
                          multiplier === m
                            ? 'bg-cyan-500/25 border-cyan-400/50 text-white'
                            : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                        }`}
                      >
                        X{m}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-semibold text-slate-400">Akış Ölçeği</span>
                    <span className="font-bold text-white tabular-nums">%{flowScale}</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    step={5}
                    value={flowScale}
                    onChange={(e) => setFlowScale(Number(e.target.value))}
                    className="w-full accent-violet-500 cursor-pointer"
                  />
                </div>

                <ToggleRow label="Performans Modu" checked={perfMode} onChange={setPerfMode} />
              </>
            )}
          </div>
        </div>

        {/* Column 2: Scaling */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="text-xs font-black uppercase tracking-wider text-cyan-300 border-b border-white/[0.07] pb-2.5">
            Ölçekleme
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">Ölçekleme Türü</label>
              <select
                value={scaleType}
                onChange={(e) =>
                  setScaleType(e.target.value as 'off' | 'behvio-ai' | 'fsr' | 'nis' | 'integer')
                }
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-[#0a0e18] border border-white/10 text-white focus:outline-none focus:border-cyan-500/60"
              >
                <option value="off">Kapalı</option>
                <option value="behvio-ai">Behvio AI</option>
                <option value="fsr">AMD FSR</option>
                <option value="nis">NVIDIA NIS</option>
                <option value="integer">Integer</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">Ölçekleme Modu</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setScaleMode('auto')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    scaleMode === 'auto'
                      ? 'bg-cyan-500/25 border-cyan-400/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                  }`}
                >
                  Otomatik
                </button>
                <button
                  onClick={() => setScaleMode('custom')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    scaleMode === 'custom'
                      ? 'bg-cyan-500/25 border-cyan-400/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                  }`}
                >
                  Özel Oran
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-400">Keskinlik</span>
                <span className="font-bold text-white tabular-nums">{sharpness} / 10</span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                value={sharpness}
                onChange={(e) => setSharpness(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <ToggleRow label="Kenarlıksız Tam Ekran" checked={borderless} onChange={setBorderless} />
          </div>
        </div>

        {/* Column 3: Rendering & Timing */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="text-xs font-black uppercase tracking-wider text-emerald-300 border-b border-white/[0.07] pb-2.5">
            Görüntü & Gecikme
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">Senkron Modu</label>
              <select
                value={syncMode}
                onChange={(e) => setSyncMode(e.target.value as 'off' | 'default' | 'vsync')}
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-[#0a0e18] border border-white/10 text-white focus:outline-none focus:border-emerald-500/60"
              >
                <option value="off">Kapalı (En Düşük Gecikme)</option>
                <option value="default">Varsayılan</option>
                <option value="vsync">VSync</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">Ölçekleme Geri Sayımı</label>
              <div className="grid grid-cols-2 gap-2">
                {([3, 5] as const).map((sec) => (
                  <button
                    key={sec}
                    onClick={() => setDelaySec(sec)}
                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      delaySec === sec
                        ? 'bg-emerald-500/25 border-emerald-400/50 text-white'
                        : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                    }`}
                  >
                    {sec} Saniye
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-1 border-t border-white/[0.06]">
              <ToggleRow label="Düşük Gecikme (Reflex)" checked={lowLatency} onChange={setLowLatency} />
              <ToggleRow label="FPS Sayacı Göster" checked={showFps} onChange={setShowFps} />
            </div>
          </div>
        </div>
      </div>

      {/* Minimal Bottom Status Bar */}
      <div className="glass-card rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-slate-300">
          <span>
            GPU: <strong className="text-white">{env?.gpuName || '--'}</strong>
          </span>
          <span className="text-slate-600">|</span>
          <span>
            Monitör: <strong className="text-white">{env?.monitorHz || '--'} Hz</strong>
          </span>
          <span className="text-slate-600">|</span>
          <span className="inline-flex items-center gap-1.5">
            {env?.hagsEnabled ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span>HAGS: {env?.hagsEnabled ? 'Açık' : 'Kapalı'}</span>
          </span>
        </div>

        <div className="text-slate-400">
          {env?.isScalingActive ? (
            <span className="text-emerald-300 font-bold">Aktif Pencere: {env.scaledWindowTitle}</span>
          ) : (
            <span>Durum: Beklemede</span>
          )}
        </div>
      </div>
    </div>
  );
};
