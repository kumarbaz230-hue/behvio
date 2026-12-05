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
import { LangCode, tx } from '../i18n/translations';
import { pageCache } from '../utils/pageCache';

interface OptimizerHubProps {
  lang: LangCode;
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

export const OptimizerHub: React.FC<OptimizerHubProps> = ({ lang, onNotify }) => {
  const [junk, setJunk] = useState<JunkCategory[]>(() => pageCache.optimizerJunk || []);
  const [selectedJunk, setSelectedJunk] = useState<string[]>(() =>
    (pageCache.optimizerJunk || []).filter((x) => x.sizeMB > 0).map((x) => x.id)
  );
  const [startups, setStartups] = useState<StartupAppItem[]>(() => pageCache.optimizerStartups || []);
  const [tweaks, setTweaks] = useState<GamingTweaksState | null>(() => pageCache.optimizerTweaks);
  const [loading, setLoading] = useState(() => !pageCache.optimizerTweaks);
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
      pageCache.optimizerJunk = j;
      pageCache.optimizerStartups = s;
      pageCache.optimizerTweaks = tw;
      setJunk(j);
      setSelectedJunk(j.filter((x) => x.sizeMB > 0).map((x) => x.id));
      setStartups(s);
      setTweaks(tw);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!pageCache.optimizerTweaks) {
      loadAll();
    }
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
        tx(lang, {
          tr: `Derin temizlik tamamlandı: ${res.freedMB} MB alan açıldı (${res.deletedFiles} dosya).`,
          en: `Deep clean complete: ${res.freedMB} MB freed (${res.deletedFiles} files).`,
          de: `Bereinigung abgeschlossen: ${res.freedMB} MB freigegeben (${res.deletedFiles} Dateien).`,
          es: `Limpieza completada: ${res.freedMB} MB liberados (${res.deletedFiles} archivos).`,
          ru: `Очистка завершена: освобождено ${res.freedMB} МБ (${res.deletedFiles} файлов).`,
        }),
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
            ? `+${(res.freedMB / 1024).toFixed(2)} GB (${res.afterFreeGB} GB)`
            : `+${res.freedMB} MB (${res.afterFreeGB} GB)`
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
      title: tx(lang, {
        tr: 'MMCSS Oyun & GPU Önceliği',
        en: 'MMCSS Game & GPU Priority',
        de: 'MMCSS Spiel- & GPU-Priorität',
        es: 'Prioridad MMCSS Juego y GPU',
        ru: 'Приоритет MMCSS для Игр и GPU',
      }),
      desc: tx(lang, {
        tr: 'SystemResponsiveness=0 ve GPU Priority=8 ile zamanlayıcıyı ön plandaki oyuna adar.',
        en: 'Dedicates CPU/GPU scheduler priority to foreground games (SystemResponsiveness=0).',
        de: 'Widmet den CPU-/GPU-Scheduler vorrangig dem aktiven Spiel.',
        es: 'Dedica el planificador de CPU/GPU al juego en primer plano.',
        ru: 'Отдаёт максимальный приоритет CPU и GPU активной игре.',
      }),
      badge: '1% Low FPS',
      icon: Cpu,
    },
    {
      key: 'networkThrottle',
      active: Boolean(tweaks?.networkThrottleDisabled),
      title: tx(lang, {
        tr: 'Ağ Kısıtlamasını Kaldır',
        en: 'Disable Network Throttling',
        de: 'Netzwerkdrosselung aufheben',
        es: 'Quitar Límite de Red',
        ru: 'Отключить лимит сети Windows',
      }),
      desc: tx(lang, {
        tr: 'NetworkThrottlingIndex sınırını kaldırarak oyun içi paket gecikmesini azaltır.',
        en: 'Removes Windows multimedia packet throttling to reduce jitter.',
        de: 'Entfernt das Paketlimit von Windows für geringeren Jitter.',
        es: 'Elimina la limitación de paquetes de Windows para menor jitter.',
        ru: 'Убирает системное ограничение пакетов для снижения джиттера.',
      }),
      badge: 'Low Jitter',
      icon: Wifi,
    },
    {
      key: 'powerThrottling',
      active: Boolean(tweaks?.powerThrottlingDisabled),
      title: tx(lang, {
        tr: 'CPU Power Throttling Kapat',
        en: 'Disable CPU Power Throttling',
        de: 'CPU Power Throttling aus',
        es: 'Desactivar Ahorro CPU',
        ru: 'Отключить троттлинг питания CPU',
      }),
      desc: tx(lang, {
        tr: 'İşlemci çekirdeklerinin düşük güç moduna çekilip frekans kısmasını engeller.',
        en: 'Prevents Windows from downclocking background game worker threads.',
        de: 'Verhindert das Heruntertakten von Prozessorkernen im Spielbetrieb.',
        es: 'Evita que Windows reduzca la frecuencia de los núcleos en juegos.',
        ru: 'Предотвращает снижение частот ядер процессора в играх.',
      }),
      badge: 'Max Clock',
      icon: Gauge,
    },
    {
      key: 'hags',
      active: Boolean(tweaks?.hagsEnabled),
      title: tx(lang, {
        tr: 'HAGS (Donanım GPU Zamanlama)',
        en: 'HAGS (Hardware GPU Scheduling)',
        de: 'HAGS (Hardware-GPU-Planung)',
        es: 'HAGS (Planificación GPU)',
        ru: 'HAGS (Аппаратное планирование GPU)',
      }),
      desc: tx(lang, {
        tr: 'DLSS Frame Generation ve düşük render gecikmesi için GPU zamanlamasını açar.',
        en: 'Required for DLSS Frame Generation and lower rendering latency.',
        de: 'Erforderlich für DLSS Frame Generation und geringere Render-Latenz.',
        es: 'Requerido para DLSS Frame Generation y menor latencia de renderizado.',
        ru: 'Необходимо для генерации кадров DLSS и снижения задержки рендера.',
      }),
      badge: 'Frame Gen',
      icon: Zap,
    },
    {
      key: 'tcpNoDelay',
      active: Boolean(tweaks?.tcpNoDelayEnabled),
      title: tx(lang, {
        tr: 'TCP Nagle Kapat (NoDelay)',
        en: 'Disable TCP Nagle (NoDelay)',
        de: 'TCP Nagle deaktivieren',
        es: 'Desactivar TCP Nagle',
        ru: 'Отключить алгоритм Нейгла (NoDelay)',
      }),
      desc: tx(lang, {
        tr: 'Küçük oyun paketlerini bekletmeden anında sunucuya iletir.',
        en: 'Sends small game packets immediately without batching delay.',
        de: 'Sendet kleine Spielpakete sofort ohne Verzögerung.',
        es: 'Envía paquetes pequeños de inmediato sin retardo.',
        ru: 'Отправляет игровые пакеты мгновенно без буферизации.',
      }),
      badge: 'Instant ACK',
      icon: Network,
    },
    {
      key: 'mouseAccel',
      active: Boolean(tweaks?.mouseAccelDisabled),
      title: tx(lang, {
        tr: 'Saf Aim (Fare İvmesi Kapalı)',
        en: 'Raw Aim (Disable Mouse Accel)',
        de: 'Mausbeschleunigung aus',
        es: 'Puntería Pura (Sin Aceleración)',
        ru: 'Точный прицел (Без акселерации)',
      }),
      desc: tx(lang, {
        tr: 'Yapay işaretçi hızlandırmasını kapatıp 1:1 nişan hassasiyeti sağlar.',
        en: 'Disables pointer acceleration for 1:1 competitive aim consistency.',
        de: 'Deaktiviert Zeigerbeschleunigung für präzises 1:1-Zielen.',
        es: 'Desactiva la aceleración del puntero para precisión 1:1.',
        ru: 'Отключает ускорение указателя мыши для точной стрельбы 1:1.',
      }),
      badge: 'Raw Input',
      icon: MousePointer2,
    },
    {
      key: 'gameDvr',
      active: Boolean(tweaks?.gameDvrDisabled),
      title: tx(lang, {
        tr: 'Xbox Game DVR Kaydını Kapat',
        en: 'Disable Xbox Game DVR',
        de: 'Xbox Game DVR deaktivieren',
        es: 'Desactivar Xbox Game DVR',
        ru: 'Отключить запись Xbox Game DVR',
      }),
      desc: tx(lang, {
        tr: 'Arka plandaki gizli DVR kaydını kapatarak mikro takılmaları giderir.',
        en: 'Stops background DVR capture overhead to eliminate micro-stutters.',
        de: 'Beendet Hintergrundaufnahmen zur Vermeidung von Mikrorucklern.',
        es: 'Elimina la grabación en segundo plano para evitar tirones.',
        ru: 'Убирает фоновую запись DVR для устранения микрофризов.',
      }),
      badge: 'No Stutter',
      icon: VideoOff,
    },
    {
      key: 'gameMode',
      active: Boolean(tweaks?.gameModeEnabled),
      title: tx(lang, {
        tr: 'Windows Yerel Oyun Modu',
        en: 'Windows Native Game Mode',
        de: 'Windows-Spielmodus',
        es: 'Modo Juego de Windows',
        ru: 'Игровой режим Windows',
      }),
      desc: tx(lang, {
        tr: 'Oyun sırasında arka plan Windows Update görevlerini susturur.',
        en: 'Suppresses background Windows Update tasks while gaming.',
        de: 'Unterdrückt Hintergrund-Updates während des Spielens.',
        es: 'Pausa tareas de actualización en segundo plano al jugar.',
        ru: 'Блокирует фоновые задачи обновлений во время игры.',
      }),
      badge: 'Stable',
      icon: Gamepad2,
    },
  ];

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-emerald-400" />
            {tx(lang, {
              tr: 'PC Hızlandırma & Çekirdek Performans Motoru',
              en: 'PC Booster & Kernel Performance Engine',
              de: 'PC-Booster & Kernel-Performance-Engine',
              es: 'Acelerador de PC y Motor de Rendimiento',
              ru: 'Ускорение ПК и Твики Ядра Системы',
            })}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {tx(lang, {
              tr: '0.5 ms zamanlayıcı, Standby RAM temizleyici, MMCSS/GPU önceliği ve geri alınabilir sistem ayarları',
              en: '0.5 ms system timer, Standby RAM purger, MMCSS/GPU priority, and reversible kernel tweaks',
              de: '0,5 ms Timer, Standby-RAM-Bereinigung, MMCSS-Priorität und umkehrbare System-Tweaks',
              es: 'Temporizador 0.5 ms, limpiador RAM en espera, prioridad MMCSS y ajustes reversibles',
              ru: 'Таймер 0.5 мс, очистка кэша Standby RAM, приоритет MMCSS и обратимые настройки системы',
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={loadAll}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-white border border-white/[0.08] transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>
              {tx(lang, {
                tr: 'Yenile',
                en: 'Refresh',
                de: 'Aktualisieren',
                es: 'Actualizar',
                ru: 'Обновить',
              })}
            </span>
          </button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleApplyProBundle}
            disabled={applyingBundle}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white shadow-lg shadow-emerald-600/20 transition cursor-pointer disabled:opacity-40"
          >
            <Zap className="w-3.5 h-3.5 fill-white" />
            <span>
              {applyingBundle
                ? '...'
                : tx(lang, {
                    tr: 'Tüm Performans Ayarlarını Uygula',
                    en: 'Apply All Gaming Tweaks',
                    de: 'Alle Gaming-Tweaks anwenden',
                    es: 'Aplicar Todos los Ajustes',
                    ru: 'Применить все игровые настройки',
                  })}
            </span>
          </motion.button>
        </div>
      </div>

      {/* 0.5ms Timer + Standby RAM Purger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-card-glow rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Timer className="w-4 h-4 text-cyan-400" />
              <span className="text-sm font-black text-white">
                {tx(lang, {
                  tr: '0.5 ms Sistem Zamanlayıcı (Timer)',
                  en: '0.5 ms System Timer Resolution',
                  de: '0,5 ms System-Timer-Auflösung',
                  es: 'Temporizador del Sistema 0.5 ms',
                  ru: 'Системный таймер 0.5 мс',
                })}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {tx(lang, {
                tr: 'Windows saat tikini 0.50 ms seviyesine sabitleyerek giriş gecikmesini ve kare dalgalanmasını azaltır.',
                en: 'Locks Windows clock tick to 0.50 ms for lower input latency and smoother frame pacing.',
                de: 'Fixiert den Windows-Takt auf 0,50 ms für geringere Eingabeverzögerung.',
                es: 'Fija el reloj de Windows a 0.50 ms para menor latencia de entrada.',
                ru: 'Фиксирует системный таймер на 0.50 мс для снижения задержки ввода.',
              })}
            </p>
            <div className="text-[11px] text-slate-400 pt-1">
              {tx(lang, { tr: 'Mevcut:', en: 'Current:', de: 'Aktuell:', es: 'Actual:', ru: 'Текущий:' })}{' '}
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
              ? '0.5 ms ON'
              : tx(lang, {
                  tr: '0.5 ms Kilitle',
                  en: 'Lock 0.5 ms',
                  de: '0,5 ms aktivieren',
                  es: 'Fijar 0.5 ms',
                  ru: 'Включить 0.5 мс',
                })}
          </button>
        </div>

        <div className="glass-card-glow rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <MemoryStick className="w-4 h-4 text-violet-400" />
              <span className="text-sm font-black text-white">
                {tx(lang, {
                  tr: 'Standby RAM Bellek Temizleyici',
                  en: 'Standby RAM List Purger',
                  de: 'Standby-RAM-Speicherbereinigung',
                  es: 'Limpiador de Memoria RAM en Espera',
                  ru: 'Очистка кэша памяти Standby RAM',
                })}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {tx(lang, {
                tr: 'RAM’de takılı kalan Standby önbelleğini boşaltarak ağır oyunlardaki ani FPS düşüşlerini önler.',
                en: 'Purges cached Standby memory pages to prevent sudden 1% Low FPS drops in heavy games.',
                de: 'Leert den Standby-Speicher, um plötzliche FPS-Einbrüche in großen Spielen zu verhindern.',
                es: 'Libera la caché RAM en espera para evitar caídas bruscas de FPS en juegos pesados.',
                ru: 'Очищает резервный кэш ОЗУ для устранения резких просадок FPS в тяжёлых играх.',
              })}
            </p>
            <div className="text-[11px] text-emerald-300 font-semibold pt-1">
              {lastRamFreed
                ? lastRamFreed
                : tx(lang, {
                    tr: 'Oyun açmadan önce tek tıkla RAM tazele',
                    en: 'Purge cached RAM with 1 click before gaming',
                    de: 'RAM vor dem Spielen mit 1 Klick bereinigen',
                    es: 'Libera RAM en 1 clic antes de jugar',
                    ru: 'Очистите ОЗУ в 1 клик перед запуском игры',
                  })}
            </div>
          </div>

          <button
            onClick={handlePurgeRam}
            disabled={purgingRam}
            className="shrink-0 px-4 py-2.5 rounded-xl text-xs font-black bg-violet-500/25 hover:bg-violet-500/35 text-violet-100 border border-violet-400/45 transition cursor-pointer disabled:opacity-40"
          >
            {purgingRam
              ? '...'
              : tx(lang, {
                  tr: 'Standby RAM Temizle',
                  en: 'Purge Standby RAM',
                  de: 'RAM bereinigen',
                  es: 'Limpiar RAM',
                  ru: 'Очистить RAM',
                })}
          </button>
        </div>
      </div>

      {/* 8 Kernel Switches */}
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
                item.active ? 'bg-emerald-500/12 border-emerald-400/40' : 'glass-card'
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
                    {isBusy
                      ? '...'
                      : item.active
                      ? tx(lang, { tr: 'AKTİF', en: 'ACTIVE', de: 'AKTIV', es: 'ACTIVO', ru: 'ВКЛ' })
                      : item.badge}
                  </span>
                </div>
                <div className="text-xs font-bold text-white">{item.title}</div>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{item.desc}</p>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Junk Cleaner + Startup Manager */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 glass-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-amber-400" />
                  {tx(lang, {
                    tr: 'Gereksiz Dosya & Önbellek Temizleyici',
                    en: 'Junk & Cache Cleaner',
                    de: 'Junk- & Cache-Bereinigung',
                    es: 'Limpiador de Archivos Basura y Caché',
                    ru: 'Очистка временных файлов и кэша',
                  })}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {tx(lang, {
                    tr: 'Temp, CrashDumps ve Shader önbelleklerini güvenle temizler',
                    en: 'Safely cleans Windows Temp, CrashDumps, and Shader caches',
                    de: 'Bereinigt sicher Temp-, CrashDump- und Shader-Caches',
                    es: 'Limpia de forma segura carpetas Temp, CrashDumps y Shader',
                    ru: 'Безопасно очищает папки Temp, CrashDumps и кэш шейдеров',
                  })}
                </p>
              </div>
              <span className="text-sm font-black text-amber-300 tabular-nums">{totalSelectedMB} MB</span>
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
                        className={`w-4 h-4 shrink-0 ${checked ? 'text-amber-400' : 'text-slate-600'}`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{cat.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {cat.fileCount} • {cat.path}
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
              {cleaning
                ? '...'
                : tx(lang, {
                    tr: `Seçili ${totalSelectedMB} MB Dosyayı Temizle`,
                    en: `Clean ${totalSelectedMB} MB Selected Junk`,
                    de: `Ausgewählte ${totalSelectedMB} MB bereinigen`,
                    es: `Limpiar ${totalSelectedMB} MB Seleccionados`,
                    ru: `Очистить выбранные ${totalSelectedMB} МБ`,
                  })}
            </span>
          </button>
        </div>

        <div className="lg:col-span-6 glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3.5">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Power className="w-4 h-4 text-cyan-400" />
                {tx(lang, {
                  tr: `Windows Başlangıç Programları (${startups.length})`,
                  en: `Windows Startup Apps (${startups.length})`,
                  de: `Windows-Autostart (${startups.length})`,
                  es: `Programas de Inicio (${startups.length})`,
                  ru: `Автозагрузка Windows (${startups.length})`,
                })}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {tx(lang, {
                  tr: 'PC açılışını yavaşlatan uygulamaları tek tıkla kapat veya geri aç',
                  en: 'Toggle apps that slow down Windows boot time with 1 click',
                  de: 'Autostart-Programme mit einem Klick deaktivieren oder aktivieren',
                  es: 'Activa o desactiva aplicaciones del arranque en 1 clic',
                  ru: 'Отключайте или включайте программы автозагрузки в 1 клик',
                })}
              </p>
            </div>
          </div>

          {startups.length === 0 ? (
            <div className="text-xs text-slate-400 py-8 text-center">--</div>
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
                    {st.enabled
                      ? tx(lang, { tr: 'Açık', en: 'Enabled', de: 'Aktiv', es: 'Activo', ru: 'Вкл' })
                      : tx(lang, { tr: 'Kapalı', en: 'Disabled', de: 'Aus', es: 'Inactivo', ru: 'Выкл' })}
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
