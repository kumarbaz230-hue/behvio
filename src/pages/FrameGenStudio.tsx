import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  MonitorPlay,
  Play,
  Square,
  CheckCircle2,
  AlertTriangle,
  Keyboard,
  Gauge,
  Eye,
} from 'lucide-react';
import { FrameGenEnvironment, FrameGenHudMetrics, FrameGenOptions } from '../types/behvio';
import { LangCode, tx } from '../i18n/translations';
import { pageCache } from '../utils/pageCache';

interface FrameGenStudioProps {
  lang: LangCode;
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

export const FrameGenStudio: React.FC<FrameGenStudioProps> = ({ lang, onNotify }) => {
  const [env, setEnv] = useState<FrameGenEnvironment | null>(() => pageCache.frameGenEnv);
  const [liveHud, setLiveHud] = useState<FrameGenHudMetrics | null>(
    () => pageCache.frameGenEnv?.latestMetrics || null
  );
  const [countdown, setCountdown] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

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
  const [hudCorner, setHudCorner] = useState<'top-right' | 'top-left'>('top-right');
  const [hudStyle, setHudStyle] = useState<'glass' | 'transparent'>('glass');
  const [delaySec, setDelaySec] = useState<3 | 5>(5);

  const currentOptions = useCallback(
    (): FrameGenOptions => ({
      fgType,
      multiplier,
      scaleType,
      borderless,
      showFps,
      hudCorner,
      hudStyle,
    }),
    [fgType, multiplier, scaleType, borderless, showFps, hudCorner, hudStyle]
  );

  const loadEnv = useCallback(async () => {
    const data = await window.behvio.framegen.getEnv();
    pageCache.frameGenEnv = data;
    setEnv(data);
    if (data.latestMetrics) setLiveHud(data.latestMetrics);
  }, []);

  useEffect(() => {
    loadEnv();
    const offMetrics = window.behvio.framegen.onMetrics?.((m) => {
      setLiveHud(m);
    });
    return () => {
      offMetrics?.();
    };
  }, [loadEnv]);

  const stopCountdown = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setCountdown(null);
  };

  const triggerScaleNow = useCallback(async () => {
    const res = await window.behvio.framegen.scaleForeground(currentOptions());
    onNotify(res.message, res.ok ? 'success' : 'error');
    await loadEnv();
  }, [currentOptions, loadEnv, onNotify]);

  const handleStopScaling = useCallback(async () => {
    stopCountdown();
    const res = await window.behvio.framegen.restoreScaled();
    setLiveHud(null);
    onNotify(res.message, res.ok ? 'info' : 'error');
    await loadEnv();
  }, [loadEnv, onNotify]);

  const handlePreviewHud = async () => {
    const nextShow = !env?.hudActive;
    await window.behvio.framegen.toggleHud(nextShow, currentOptions());
    if (!nextShow) setLiveHud(null);
    await loadEnv();
  };

  const handleStartScale = useCallback(() => {
    if (env?.isScalingActive) {
      handleStopScaling();
      return;
    }
    if (countdown !== null) {
      stopCountdown();
      onNotify(
        tx(lang, {
          tr: 'Ölçekleme geri sayımı iptal edildi.',
          en: 'Scaling countdown cancelled.',
          de: 'Skalierungs-Countdown abgebrochen.',
          es: 'Cuenta atrás de escalado cancelada.',
          ru: 'Обратный отсчёт масштабирования отменён.',
        }),
        'info'
      );
      return;
    }

    let left = delaySec;
    setCountdown(left);
    onNotify(
      tx(lang, {
        tr: `Oyun penceresine tıkla — ${left} saniye içinde ölçeklenecek.`,
        en: `Click your game window — scaling in ${left} seconds.`,
        de: `Klicke ins Spielfenster — Skalierung in ${left} Sekunden.`,
        es: `Haz clic en el juego — escalando en ${left} segundos.`,
        ru: `Переключитесь на окно игры — масштабирование через ${left} сек.`,
      }),
      'info'
    );

    timerRef.current = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        stopCountdown();
        triggerScaleNow();
      } else {
        setCountdown(left);
      }
    }, 1000);
  }, [countdown, delaySec, env?.isScalingActive, handleStopScaling, lang, onNotify, triggerScaleNow]);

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
      {/* Header + Scale + HUD Preview Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/[0.06]">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <MonitorPlay className="w-5 h-5 text-violet-400" />
            {tx(lang, {
              tr: 'Ölçekleme & Kare Üretimi (Canlı FPS HUD)',
              en: 'Scaling & Frame Generation (Live FPS HUD)',
              de: 'Skalierung & Frame Generation (Live-FPS-HUD)',
              es: 'Escalado y Generación de Fotogramas (HUD FPS en Vivo)',
              ru: 'Масштабирование и Генерация Кадров (Живой FPS HUD)',
            })}
          </h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1">
            <span>
              {tx(lang, {
                tr: 'Oyunu pencereli modda aç, Ölçekle butonuna bas ve oyuna geç — ekran üstü FPS sayacı otomatik açılır',
                en: 'Run game in windowed mode, click Scale, and switch to the game — the on-screen FPS HUD appears automatically',
                de: 'Spiel im Fenstermodus starten, Skalieren klicken und ins Spiel wechseln — das FPS-HUD erscheint automatisch',
                es: 'Abre el juego en ventana, pulsa Escalar y entra al juego — el indicador FPS aparecerá en pantalla',
                ru: 'Запустите игру в окне, нажмите Масштабировать и переключитесь на игру — оверлей FPS включится сам',
              })}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/[0.06] text-slate-300 font-mono text-[11px]">
              <Keyboard className="w-3 h-3 text-cyan-400" /> Ctrl + Alt + S
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handlePreviewHud}
            className={`px-4 py-3 rounded-xl text-xs font-bold flex items-center gap-2 border transition cursor-pointer ${
              env?.hudActive
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-white/[0.06] hover:bg-white/[0.11] border-white/10 text-slate-200'
            }`}
          >
            <Eye className="w-4 h-4 text-cyan-400" />
            <span>
              {env?.hudActive
                ? tx(lang, {
                    tr: 'FPS Göstergesi Açık',
                    en: 'FPS HUD Active',
                    de: 'FPS-HUD Aktiv',
                    es: 'HUD FPS Activo',
                    ru: 'FPS HUD Активен',
                  })
                : tx(lang, {
                    tr: 'FPS Göstergesini Test Et',
                    en: 'Test FPS Overlay',
                    de: 'FPS-HUD testen',
                    es: 'Probar HUD FPS',
                    ru: 'Тест FPS Оверлея',
                  })}
            </span>
          </button>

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
                <span>
                  {tx(lang, {
                    tr: 'Ölçeklemeyi Durdur',
                    en: 'Stop Scaling',
                    de: 'Skalierung stoppen',
                    es: 'Detener Escalado',
                    ru: 'Остановить',
                  })}
                </span>
              </>
            ) : countdown !== null ? (
              <span className="tabular-nums">
                {tx(lang, {
                  tr: `Oyuna Geç (${countdown} sn)...`,
                  en: `Switch to Game (${countdown}s)...`,
                  de: `Ins Spiel wechseln (${countdown}s)...`,
                  es: `Cambia al Juego (${countdown}s)...`,
                  ru: `Перейдите в игру (${countdown} с)...`,
                })}
              </span>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {tx(lang, {
                    tr: 'Ölçekle',
                    en: 'Scale Now',
                    de: 'Skalieren',
                    es: 'Escalar',
                    ru: 'Масштабировать',
                  })}
                </span>
              </>
            )}
          </motion.button>
        </div>
      </div>

      {/* Live FPS & Frame Generation Telemetry Strip (visible whenever HUD / Scaling is active!) */}
      {liveHud && (
        <div className="glass-card-glow rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <Gauge className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
                {liveHud.modeLabel} • {liveHud.scaleLabel}
              </div>
              <div className="text-sm font-bold text-white truncate max-w-sm">
                {liveHud.windowTitle}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 tabular-nums">
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">
                {tx(lang, {
                  tr: 'Taban -> Çıkış FPS',
                  en: 'Base -> Output FPS',
                  de: 'Basis -> Ziel-FPS',
                  es: 'FPS Base -> Salida',
                  ru: 'Базовый -> Итоговый FPS',
                })}
              </div>
              <div className="text-xl font-black text-emerald-300">
                {liveHud.baseFps} → {liveHud.outputFps} FPS
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">1% Low</div>
              <div className="text-lg font-black text-amber-300">{liveHud.onePercentLowFps} FPS</div>
            </div>

            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">Frame Time</div>
              <div className="text-lg font-black text-white">{liveHud.frameTimeMs} ms</div>
            </div>

            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">GPU</div>
              <div className="text-lg font-black text-violet-300">
                {liveHud.gpuLoad}% {liveHud.gpuTemp ? `• ${liveHud.gpuTemp}°C` : ''}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">CPU / RAM</div>
              <div className="text-lg font-black text-cyan-300">
                {liveHud.cpuLoad}% / {liveHud.ramPercent}%
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3-Column Control Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Column 1: Frame Generation */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="text-xs font-black uppercase tracking-wider text-violet-300 border-b border-white/[0.07] pb-2.5">
            {tx(lang, {
              tr: 'Kare Üretimi',
              en: 'Frame Generation',
              de: 'Bildgenerierung',
              es: 'Generación de Fotogramas',
              ru: 'Генерация Кадров',
            })}
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">
                {tx(lang, { tr: 'Tür', en: 'Type', de: 'Typ', es: 'Tipo', ru: 'Тип' })}
              </label>
              <select
                value={fgType}
                onChange={(e) => setFgType(e.target.value as 'off' | 'fg40' | 'fg45')}
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-[#0a0e18] border border-white/10 text-white focus:outline-none focus:border-violet-500/60"
              >
                <option value="off">
                  {tx(lang, { tr: 'Kapalı', en: 'Off', de: 'Aus', es: 'Desactivado', ru: 'Выкл' })}
                </option>
                <option value="fg40">Behvio FG 4.0</option>
                <option value="fg45">Behvio FG 4.5</option>
              </select>
            </div>

            {fgType !== 'off' && (
              <>
                <div>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">
                    {tx(lang, { tr: 'Mod', en: 'Mode', de: 'Modus', es: 'Modo', ru: 'Режим' })}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setFgMode('fixed')}
                      className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        fgMode === 'fixed'
                          ? 'bg-violet-500/25 border-violet-400/50 text-white'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                      }`}
                    >
                      {tx(lang, { tr: 'Sabit', en: 'Fixed', de: 'Fest', es: 'Fijo', ru: 'Фикс.' })}
                    </button>
                    <button
                      onClick={() => setFgMode('adaptive')}
                      className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        fgMode === 'adaptive'
                          ? 'bg-violet-500/25 border-violet-400/50 text-white'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                      }`}
                    >
                      {tx(lang, {
                        tr: 'Uyarlanabilir',
                        en: 'Adaptive',
                        de: 'Adaptiv',
                        es: 'Adaptativo',
                        ru: 'Адаптивный',
                      })}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">
                    {tx(lang, {
                      tr: 'Çarpan',
                      en: 'Multiplier',
                      de: 'Multiplikator',
                      es: 'Multiplicador',
                      ru: 'Множитель',
                    })}
                  </label>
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
                    <span className="font-semibold text-slate-400">
                      {tx(lang, {
                        tr: 'Akış Ölçeği',
                        en: 'Flow Scale',
                        de: 'Flussskala',
                        es: 'Escala de Flujo',
                        ru: 'Шкала потока',
                      })}
                    </span>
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

                <ToggleRow
                  label={tx(lang, {
                    tr: 'Performans Modu',
                    en: 'Performance Mode',
                    de: 'Leistungsmodus',
                    es: 'Modo Rendimiento',
                    ru: 'Режим производительности',
                  })}
                  checked={perfMode}
                  onChange={setPerfMode}
                />
              </>
            )}
          </div>
        </div>

        {/* Column 2: Scaling */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="text-xs font-black uppercase tracking-wider text-cyan-300 border-b border-white/[0.07] pb-2.5">
            {tx(lang, {
              tr: 'Ölçekleme',
              en: 'Upscaling',
              de: 'Skalierung',
              es: 'Escalado',
              ru: 'Масштабирование',
            })}
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">
                {tx(lang, {
                  tr: 'Ölçekleme Türü',
                  en: 'Scaling Type',
                  de: 'Skalierungstyp',
                  es: 'Tipo de Escalado',
                  ru: 'Тип масштабирования',
                })}
              </label>
              <select
                value={scaleType}
                onChange={(e) =>
                  setScaleType(e.target.value as 'off' | 'behvio-ai' | 'fsr' | 'nis' | 'integer')
                }
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-[#0a0e18] border border-white/10 text-white focus:outline-none focus:border-cyan-500/60"
              >
                <option value="off">
                  {tx(lang, { tr: 'Kapalı', en: 'Off', de: 'Aus', es: 'Desactivado', ru: 'Выкл' })}
                </option>
                <option value="behvio-ai">Behvio Spatial</option>
                <option value="fsr">AMD FSR</option>
                <option value="nis">NVIDIA NIS</option>
                <option value="integer">Integer</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">
                {tx(lang, {
                  tr: 'Ölçekleme Modu',
                  en: 'Scaling Mode',
                  de: 'Skalierungsmodus',
                  es: 'Modo de Escalado',
                  ru: 'Режим масштаба',
                })}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setScaleMode('auto')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    scaleMode === 'auto'
                      ? 'bg-cyan-500/25 border-cyan-400/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                  }`}
                >
                  {tx(lang, { tr: 'Otomatik', en: 'Auto', de: 'Automatisch', es: 'Automático', ru: 'Авто' })}
                </button>
                <button
                  onClick={() => setScaleMode('custom')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    scaleMode === 'custom'
                      ? 'bg-cyan-500/25 border-cyan-400/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                  }`}
                >
                  {tx(lang, {
                    tr: 'Özel Oran',
                    en: 'Custom Factor',
                    de: 'Eigener Faktor',
                    es: 'Factor Propio',
                    ru: 'Свой коэффициент',
                  })}
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-semibold text-slate-400">
                  {tx(lang, {
                    tr: 'Keskinlik',
                    en: 'Sharpness',
                    de: 'Schärfe',
                    es: 'Nitidez',
                    ru: 'Резкость',
                  })}
                </span>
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

            <ToggleRow
              label={tx(lang, {
                tr: 'Kenarlıksız Tam Ekran',
                en: 'Borderless Fullscreen',
                de: 'Rahmenloses Vollbild',
                es: 'Pantalla Completa sin Bordes',
                ru: 'Безрамочный полный экран',
              })}
              checked={borderless}
              onChange={setBorderless}
            />
          </div>
        </div>

        {/* Column 3: HUD Overlay & Timing */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="text-xs font-black uppercase tracking-wider text-emerald-300 border-b border-white/[0.07] pb-2.5">
            {tx(lang, {
              tr: 'FPS Göstergesi (HUD) & Gecikme',
              en: 'FPS Overlay (HUD) & Latency',
              de: 'FPS-Overlay (HUD) & Latenz',
              es: 'Indicador FPS (HUD) y Latencia',
              ru: 'Оверлей FPS (HUD) и Задержка',
            })}
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">
                {tx(lang, {
                  tr: 'FPS Göstergesi Konumu',
                  en: 'FPS HUD Corner',
                  de: 'FPS-HUD Position',
                  es: 'Posición del HUD FPS',
                  ru: 'Позиция оверлея FPS',
                })}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setHudCorner('top-right')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    hudCorner === 'top-right'
                      ? 'bg-emerald-500/25 border-emerald-400/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                  }`}
                >
                  {tx(lang, {
                    tr: 'Sağ Üst Köşe',
                    en: 'Top Right',
                    de: 'Oben Rechts',
                    es: 'Arriba Derecha',
                    ru: 'Сверху справа',
                  })}
                </button>
                <button
                  onClick={() => setHudCorner('top-left')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    hudCorner === 'top-left'
                      ? 'bg-emerald-500/25 border-emerald-400/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                  }`}
                >
                  {tx(lang, {
                    tr: 'Sol Üst Köşe',
                    en: 'Top Left',
                    de: 'Oben Links',
                    es: 'Arriba Izquierda',
                    ru: 'Сверху слева',
                  })}
                </button>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">
                {tx(lang, {
                  tr: 'HUD Görünümü',
                  en: 'HUD Style',
                  de: 'HUD-Stil',
                  es: 'Estilo del HUD',
                  ru: 'Стиль оверлея',
                })}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setHudStyle('glass')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    hudStyle === 'glass'
                      ? 'bg-emerald-500/25 border-emerald-400/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                  }`}
                >
                  {tx(lang, {
                    tr: 'Cam Bilgi Kartı',
                    en: 'Glass Card',
                    de: 'Glaskarte',
                    es: 'Tarjeta Cristal',
                    ru: 'Стекло-карта',
                  })}
                </button>
                <button
                  onClick={() => setHudStyle('transparent')}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    hudStyle === 'transparent'
                      ? 'bg-emerald-500/25 border-emerald-400/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                  }`}
                >
                  {tx(lang, {
                    tr: 'Tam Şeffaf OSD',
                    en: 'Pure Transparent',
                    de: 'Voll Transparent',
                    es: 'Transparente Puro',
                    ru: 'Прозрачный OSD',
                  })}
                </button>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">
                {tx(lang, {
                  tr: 'Senkron Modu',
                  en: 'Sync Mode',
                  de: 'Sync-Modus',
                  es: 'Modo Sincronización',
                  ru: 'Синхронизация',
                })}
              </label>
              <select
                value={syncMode}
                onChange={(e) => setSyncMode(e.target.value as 'off' | 'default' | 'vsync')}
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-[#0a0e18] border border-white/10 text-white focus:outline-none focus:border-emerald-500/60"
              >
                <option value="off">
                  {tx(lang, {
                    tr: 'Kapalı (En Düşük Gecikme)',
                    en: 'Off (Lowest Latency)',
                    de: 'Aus (Niedrigste Latenz)',
                    es: 'Desactivado (Menor Latencia)',
                    ru: 'Выкл (Мин. задержка)',
                  })}
                </option>
                <option value="default">
                  {tx(lang, { tr: 'Varsayılan', en: 'Default', de: 'Standard', es: 'Por defecto', ru: 'По умолчанию' })}
                </option>
                <option value="vsync">VSync</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1.5">
                {tx(lang, {
                  tr: 'Ölçekleme Geri Sayımı',
                  en: 'Scaling Countdown',
                  de: 'Skalierungs-Countdown',
                  es: 'Cuenta Atrás',
                  ru: 'Таймер запуска',
                })}
              </label>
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
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-1 border-t border-white/[0.06]">
              <ToggleRow
                label={tx(lang, {
                  tr: 'Düşük Gecikme (Reflex)',
                  en: 'Low Latency (Reflex)',
                  de: 'Niedrige Latenz (Reflex)',
                  es: 'Baja Latencia (Reflex)',
                  ru: 'Низкая задержка (Reflex)',
                })}
                checked={lowLatency}
                onChange={setLowLatency}
              />
              <ToggleRow
                label={tx(lang, {
                  tr: 'Oyun Üstü FPS & MS Sayacı Göster',
                  en: 'Show On-Screen FPS & MS HUD',
                  de: 'FPS- & MS-Overlay im Spiel anzeigen',
                  es: 'Mostrar Contador FPS y MS en Juego',
                  ru: 'Показывать счётчик FPS и МС поверх игры',
                })}
                checked={showFps}
                onChange={setShowFps}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Status Bar */}
      <div className="glass-card rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-slate-300">
          <span>
            GPU: <strong className="text-white">{env?.gpuName || '--'}</strong>
          </span>
          <span className="text-slate-600">|</span>
          <span>
            {tx(lang, { tr: 'Monitör', en: 'Monitor', de: 'Monitor', es: 'Monitor', ru: 'Монитор' })}:{' '}
            <strong className="text-white">{env?.monitorHz || '--'} Hz</strong>
          </span>
          <span className="text-slate-600">|</span>
          <span className="inline-flex items-center gap-1.5">
            {env?.hagsEnabled ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span>
              HAGS:{' '}
              {env?.hagsEnabled
                ? tx(lang, { tr: 'Açık', en: 'On', de: 'Ein', es: 'Activo', ru: 'Вкл' })
                : tx(lang, { tr: 'Kapalı', en: 'Off', de: 'Aus', es: 'Inactivo', ru: 'Выкл' })}
            </span>
          </span>
        </div>

        <div className="text-slate-400">
          {env?.isScalingActive ? (
            <span className="text-emerald-300 font-bold">
              {tx(lang, {
                tr: 'Aktif Pencere',
                en: 'Active Window',
                de: 'Aktives Fenster',
                es: 'Ventana Activa',
                ru: 'Активное окно',
              })}
              : {env.scaledWindowTitle}
            </span>
          ) : (
            <span>
              {tx(lang, {
                tr: 'Durum: Beklemede',
                en: 'Status: Ready',
                de: 'Status: Bereit',
                es: 'Estado: Listo',
                ru: 'Статус: Готов',
              })}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
