import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { DownloadCloud, X } from 'lucide-react';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './pages/Dashboard';
import { HardwareLab } from './pages/HardwareLab';
import { GamesLibrary } from './pages/GamesLibrary';
import { UpscalerHub } from './pages/UpscalerHub';
import { FrameGenStudio } from './pages/FrameGenStudio';
import { OsdStudio } from './pages/OsdStudio';
import { WallpaperStudio } from './pages/WallpaperStudio';
import { ToolboxHub } from './pages/ToolboxHub';
import { PatchHub } from './pages/PatchHub';
import { OptimizerHub } from './pages/OptimizerHub';
import { AppUninstaller } from './pages/AppUninstaller';
import { NetworkRadar } from './pages/NetworkRadar';
import { Settings } from './pages/Settings';
import { LangCode, TRANSLATIONS, tx } from './i18n/translations';
import { pageCache } from './utils/pageCache';
import {
  BoosterState,
  HardwareAuditReport,
  InstalledGame,
  LiveTelemetry,
  NavTab,
  StaticHardwareInfo,
} from './types/behvio';

interface ToastMessage {
  id: number;
  text: string;
  type: 'success' | 'error' | 'info';
}

const MAX_HISTORY = 18;

export default function App() {
  const [lang, setLang] = useState<LangCode>(() => {
    const saved = localStorage.getItem('behvio_lang') as LangCode | null;
    return saved && TRANSLATIONS[saved] ? saved : 'tr';
  });
  const t = TRANSLATIONS[lang];

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [isIdle, setIsIdle] = useState(false);
  const [updateNotice, setUpdateNotice] = useState<{
    state: string;
    message: string;
    version?: string;
    downloadUrl?: string;
    percent?: number;
  } | null>(null);
  const [dismissedUpdate, setDismissedUpdate] = useState(false);

  useEffect(() => {
    const splash = document.getElementById('behvio-boot-splash');
    if (!splash) return;

    const subEl = document.getElementById('behvio-boot-sub');
    const stepEl = document.getElementById('behvio-boot-step');
    const pctEl = document.getElementById('behvio-boot-pct');

    if (subEl) {
      subEl.textContent = tx(lang, {
        tr: 'OYUN PERFORMANS & SİSTEM STÜDYOSU',
        en: 'PC GAMING PERFORMANCE STUDIO',
        de: 'PC-GAMING PERFORMANCE STUDIO',
        es: 'ESTUDIO DE RENDIMIENTO GAMING',
        ru: 'СТУДИЯ ИГРОВОЙ ПРОИЗВОДИТЕЛЬНОСТИ',
      });
    }

    const bootSteps = [
      tx(lang, {
        tr: 'Çekirdek ve donanım telemetrisi başlatılıyor...',
        en: 'Initializing kernel & hardware telemetry...',
        de: 'Kernel- & Hardware-Telemetrie wird gestartet...',
        es: 'Iniciando telemetría de hardware y sistema...',
        ru: 'Запуск телеметрии железа и ядра...',
      }),
      tx(lang, {
        tr: 'Oyun kütüphanesi ve DLL kataloğu hazırlanıyor...',
        en: 'Preparing game library & signed DLL catalog...',
        de: 'Spielebibliothek & DLL-Katalog werden geladen...',
        es: 'Preparando biblioteca de juegos y catálogo DLL...',
        ru: 'Подготовка библиотеки игр и каталога DLL...',
      }),
      tx(lang, {
        tr: 'Behvio NetShield ve ülke rota motoru yükleniyor...',
        en: 'Loading Behvio NetShield & route engine...',
        de: 'Behvio NetShield & Routen-Engine werden geladen...',
        es: 'Cargando Behvio NetShield y motor de rutas...',
        ru: 'Загрузка Behvio NetShield и маршрутизатора...',
      }),
      tx(lang, {
        tr: 'Stüdyo hazır — hoş geldin.',
        en: 'Studio ready — welcome.',
        de: 'Studio bereit — willkommen.',
        es: 'Estudio listo — bienvenido.',
        ru: 'Студия готова — добро пожаловать.',
      }),
    ];

    const startTime = performance.now();
    const totalMs = 5400;
    let tExit: ReturnType<typeof setTimeout> | undefined;
    let tRemove: ReturnType<typeof setTimeout> | undefined;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.min(100, Math.round((elapsed / 5100) * 100));
      if (pctEl) pctEl.textContent = `${pct}%`;
      if (stepEl) {
        const idx = pct < 28 ? 0 : pct < 60 ? 1 : pct < 90 ? 2 : 3;
        stepEl.textContent = bootSteps[idx];
      }
      if (elapsed < 5150) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);

    tExit = setTimeout(() => {
      splash.classList.add('behvio-splash-exit');
      tRemove = setTimeout(() => splash.remove(), 560);
    }, totalMs);

    return () => {
      cancelAnimationFrame(rafId);
      if (tExit) clearTimeout(tExit);
      if (tRemove) clearTimeout(tRemove);
    };
  }, []);

  useEffect(() => {
    const off = window.behvio?.updater?.onStatus?.((ev) => {
      if (ev.state === 'available' || ev.state === 'downloading' || ev.state === 'error') {
        setUpdateNotice(ev);
      }
    });
    return () => {
      off?.();
    };
  }, []);
  const [hardware, setHardware] = useState<StaticHardwareInfo | null>(null);
  const [telemetry, setTelemetry] = useState<LiveTelemetry | null>(null);
  const [history, setHistory] = useState<{ cpu: number[]; gpu: number[]; ram: number[]; temp: number[] }>({
    cpu: [0, 0],
    gpu: [0, 0],
    ram: [0, 0],
    temp: [40, 40],
  });
  const [audit, setAudit] = useState<HardwareAuditReport | null>(null);
  const [booster, setBooster] = useState<BoosterState | null>(null);
  const [games, setGames] = useState<InstalledGame[]>([]);
  const [scanningGames, setScanningGames] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const handleChangeLang = (next: LangCode) => {
    setLang(next);
    localStorage.setItem('behvio_lang', next);
  };

  const notify = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const loadInitial = useCallback(async () => {
    if (!window.behvio) return;
    try {
      const [hw, auditRep, boostState] = await Promise.all([
        window.behvio.hardware.getStatic(),
        window.behvio.hardware.runAudit(),
        window.behvio.booster.getState(),
      ]);
      setHardware(hw);
      setAudit(auditRep);
      setBooster(boostState);
    } catch {
      // ignore initial failure
    }
  }, []);

  const scanGames = useCallback(async () => {
    if (!window.behvio) return;
    setScanningGames(true);
    try {
      const found = await window.behvio.games.scan();
      setGames(found);
    } finally {
      setScanningGames(false);
    }
  }, []);

  useEffect(() => {
    const tInit = setTimeout(() => {
      loadInitial();
      // Pre-warm Network radar + FrameGen in background during intro so tab switches are 0ms!
      if (window.behvio) {
        Promise.all([
          window.behvio.network.pingServers(),
          window.behvio.network.getStatus(),
        ])
          .then(([p, s]) => {
            pageCache.networkPings = p;
            pageCache.networkStatus = s;
          })
          .catch(() => {});
        window.behvio.framegen
          .getEnv()
          .then((env) => {
            pageCache.frameGenEnv = env;
          })
          .catch(() => {});
      }
    }, 600);
    const tGames = setTimeout(() => {
      scanGames();
    }, 1700);
    return () => {
      clearTimeout(tInit);
      clearTimeout(tGames);
    };
  }, [loadInitial, scanGames]);

  // Listen to Electron minimize/blur for Auto Eco-Sleep (0% background overhead)
  useEffect(() => {
    const offElectron = window.behvio?.window.onIdleChange?.((idle) => setIsIdle(idle));
    const onVis = () => setIsIdle(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      offElectron?.();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Ultra-lightweight telemetry loop — pauses automatically when unfocused/minimized!
  useEffect(() => {
    if (!window.behvio || isIdle) return;
    let alive = true;
    const poll = async () => {
      try {
        const live = await window.behvio.hardware.getLive();
        if (!alive) return;
        setTelemetry(live);
        setHistory((prev) => ({
          cpu: [...prev.cpu.slice(-(MAX_HISTORY - 1)), live.cpuLoad],
          gpu: [...prev.gpu.slice(-(MAX_HISTORY - 1)), live.gpuLoad ?? 0],
          ram: [...prev.ram.slice(-(MAX_HISTORY - 1)), live.ramPercent],
          temp: [...prev.temp.slice(-(MAX_HISTORY - 1)), live.gpuTemp ?? 42],
        }));
      } catch {
        // ignore transient errors
      }
    };
    const startTimer = setTimeout(() => {
      if (alive) poll();
    }, 1400);
    const timer = setInterval(poll, 5000);
    return () => {
      alive = false;
      clearTimeout(startTimer);
      clearInterval(timer);
    };
  }, [isIdle]);

  const handleToggleGameMode = async () => {
    if (!window.behvio) return;
    setBusyAction('gamemode');
    try {
      const next = !booster?.gameModeActive;
      const res = await window.behvio.booster.toggleGameMode(next);
      setBooster(res.state);
      notify(next ? t.toasts.gameModeOn : t.toasts.gameModeOff, res.ok ? 'success' : 'error');
      const updatedAudit = await window.behvio.hardware.runAudit();
      setAudit(updatedAudit);
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleLaptopCool = async () => {
    if (!window.behvio) return;
    setBusyAction('laptopcool');
    try {
      const next = !booster?.laptopCoolActive;
      const res = await window.behvio.booster.toggleLaptopCool(next);
      setBooster(res.state);
      notify(next ? t.toasts.coolModeOn : t.toasts.coolModeOff, res.ok ? 'success' : 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCleanShader = async () => {
    if (!window.behvio) return;
    setBusyAction('shader');
    try {
      const res = await window.behvio.hardware.cleanShaderCache();
      notify(t.toasts.shaderCleaned(res.freedMB, res.deletedFiles), 'success');
      const updatedAudit = await window.behvio.hardware.runAudit();
      setAudit(updatedAudit);
    } finally {
      setBusyAction(null);
    }
  };

  const handleLowerPriority = async (procName: string) => {
    if (!window.behvio) return;
    const res = await window.behvio.booster.lowerPriority(procName);
    notify(t.toasts.priorityLowered(procName), res.ok ? 'success' : 'error');
  };

  const handleRefreshAudit = async () => {
    if (!window.behvio) return;
    const [hw, rep, boost] = await Promise.all([
      window.behvio.hardware.getStatic(true),
      window.behvio.hardware.runAudit(),
      window.behvio.booster.getState(),
    ]);
    setHardware(hw);
    setAudit(rep);
    setBooster(boost);
    notify(t.toasts.auditRefreshed, 'info');
  };

  const auditIssuesCount = (audit?.findings || []).filter((f) => f.severity !== 'ok').length;

  return (
    <div className="h-screen w-screen flex flex-col behvio-bg text-slate-100 overflow-hidden relative">
      <TitleBar
        telemetry={telemetry}
        gameModeActive={Boolean(booster?.gameModeActive)}
        isIdle={isIdle}
        lang={lang}
        onChangeLang={handleChangeLang}
        t={t}
      />

      <div className="flex-1 flex min-h-0 relative z-10">
        <Sidebar
          activeTab={activeTab}
          onSelect={setActiveTab}
          gameModeActive={Boolean(booster?.gameModeActive)}
          onToggleGameMode={handleToggleGameMode}
          busyGameMode={busyAction === 'gamemode'}
          gamesCount={games.length}
          auditIssuesCount={auditIssuesCount}
          lang={lang}
          t={t}
        />

        <main className="flex-1 overflow-y-auto px-6 pt-5">
          {updateNotice &&
            (updateNotice.state === 'available' || updateNotice.state === 'downloading') &&
            !dismissedUpdate && (
              <div className="mb-4 px-4 py-3 rounded-2xl bg-gradient-to-r from-violet-600/20 to-cyan-600/20 border border-cyan-400/35 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-white">
                  <DownloadCloud className="w-4 h-4 text-cyan-300 shrink-0" />
                  <span className="font-semibold">{updateNotice.message}</span>
                </div>
                <div className="flex items-center gap-2">
                  {updateNotice.state === 'available' &&
                    updateNotice.downloadUrl &&
                    updateNotice.version && (
                      <button
                        onClick={() =>
                          window.behvio.updater.downloadAndInstall(
                            updateNotice.downloadUrl!,
                            updateNotice.version!
                          )
                        }
                        className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white transition cursor-pointer"
                      >
                        {tx(lang, {
                          tr: 'Uygulamayı Güncelle',
                          en: 'Update Now',
                          de: 'Jetzt aktualisieren',
                          es: 'Actualizar Ahora',
                          ru: 'Обновить сейчас',
                        })}
                      </button>
                    )}
                  {updateNotice.state !== 'downloading' && (
                    <button
                      onClick={() => setDismissedUpdate(true)}
                      className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.12, ease: 'easeOut' }}
            >
              {activeTab === 'dashboard' && (
                <Dashboard
                  hardware={hardware}
                  telemetry={telemetry}
                  history={history}
                  audit={audit}
                  booster={booster}
                  games={games}
                  onNavigate={setActiveTab}
                  onToggleGameMode={handleToggleGameMode}
                  onToggleLaptopCool={handleToggleLaptopCool}
                  onCleanShader={handleCleanShader}
                  busyAction={busyAction}
                  t={t}
                />
              )}

              {activeTab === 'hardware' && (
                <HardwareLab
                  hardware={hardware}
                  audit={audit}
                  booster={booster}
                  onRefreshAudit={handleRefreshAudit}
                  onCleanShader={handleCleanShader}
                  onToggleGameMode={handleToggleGameMode}
                  onToggleLaptopCool={handleToggleLaptopCool}
                  onLowerPriority={handleLowerPriority}
                  busyAction={busyAction}
                  t={t}
                />
              )}

              {activeTab === 'games' && (
                <GamesLibrary
                  games={games}
                  scanning={scanningGames}
                  onRescan={scanGames}
                  onUpdateGames={setGames}
                  onNotify={notify}
                  lang={lang}
                  t={t}
                />
              )}

              {activeTab === 'upscaler' && <UpscalerHub onNotify={notify} lang={lang} t={t} />}

              {activeTab === 'framegen' && <FrameGenStudio lang={lang} onNotify={notify} />}

              {activeTab === 'osd' && <OsdStudio lang={lang} onNotify={notify} />}

              {activeTab === 'wallpaper' && <WallpaperStudio lang={lang} onNotify={notify} />}

              {activeTab === 'toolbox' && <ToolboxHub lang={lang} onNotify={notify} />}

              {activeTab === 'patchhub' && <PatchHub lang={lang} onNotify={notify} />}

              {activeTab === 'optimizer' && <OptimizerHub lang={lang} onNotify={notify} />}

              {activeTab === 'uninstaller' && <AppUninstaller lang={lang} onNotify={notify} />}

              {activeTab === 'network' && <NetworkRadar t={t} lang={lang} onNotify={notify} />}

              {activeTab === 'settings' && (
                <Settings
                  booster={booster}
                  onRestoreOriginal={() => {
                    if (booster?.gameModeActive) handleToggleGameMode();
                    else notify(t.toasts.alreadyOriginal, 'info');
                  }}
                  lang={lang}
                  onChangeLang={handleChangeLang}
                  t={t}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Animated Toast Stack */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-md pointer-events-none">
        <AnimatePresence>
          {toasts.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className={`px-4 py-3 rounded-xl text-xs font-semibold shadow-2xl border backdrop-blur-md pointer-events-auto ${
                item.type === 'success'
                  ? 'bg-emerald-950/92 border-emerald-400/40 text-emerald-100'
                  : item.type === 'error'
                  ? 'bg-rose-950/92 border-rose-400/40 text-rose-100'
                  : 'bg-[#101524]/95 border-violet-400/40 text-slate-100'
              }`}
            >
              {item.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
