import React, { useEffect, useState } from 'react';
import {
  Settings as SettingsIcon,
  HardDrive,
  RotateCcw,
  Check,
  FolderOpen,
  Globe,
  ShieldCheck,
  DownloadCloud,
} from 'lucide-react';
import { BoosterState } from '../types/behvio';
import { LANGUAGES, LangCode, TranslationDict, tx } from '../i18n/translations';

interface SettingsProps {
  booster: BoosterState | null;
  onRestoreOriginal: () => void;
  lang: LangCode;
  onChangeLang: (lang: LangCode) => void;
  t: TranslationDict;
}

export const Settings: React.FC<SettingsProps> = ({
  booster,
  onRestoreOriginal,
  lang,
  onChangeLang,
  t,
}) => {
  const [dataDir, setDataDir] = useState<string>('...');
  const [updateInfo, setUpdateInfo] = useState<{
    state: string;
    message: string;
    version?: string;
    downloadUrl?: string;
    percent?: number;
  } | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  useEffect(() => {
    window.behvio?.shell
      .getDataDir?.()
      .then((dir) => {
        if (dir) setDataDir(dir);
      })
      .catch(() => {});
    const off = window.behvio?.updater?.onStatus?.((ev) => setUpdateInfo(ev));
    return () => {
      off?.();
    };
  }, []);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const res = await window.behvio?.updater?.check?.();
      if (res) {
        setUpdateInfo(res);
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const featuresList = [
    tx(lang, {
      tr: 'Canlı Donanım İzleme & Skor Kartı',
      en: 'Live Hardware Telemetry & Rig Score Card',
      de: 'Live-Hardware-Überwachung & Score-Karte',
      es: 'Telemetría de Hardware en Vivo y Puntuación',
      ru: 'Живой мониторинг железа и карточка оценки ПК',
    }),
    tx(lang, {
      tr: 'Performans Hırsızı Donanım Denetimi (XMP, Hz, HAGS, SSD)',
      en: 'Bottleneck Hardware Audit (XMP, Hz, HAGS, SSD)',
      de: 'Hardware-Engpass-Prüfung (XMP, Hz, HAGS, SSD)',
      es: 'Auditoría de Cuellos de Botella (XMP, Hz, HAGS, SSD)',
      ru: 'Аудит узких мест железа (XMP, Гц, HAGS, SSD)',
    }),
    tx(lang, {
      tr: '0.5 ms Sistem Zamanlayıcı & Standby RAM Temizleyici',
      en: '0.5 ms System Timer & Standby RAM Purger',
      de: '0,5 ms System-Timer & Standby-RAM-Bereinigung',
      es: 'Temporizador 0.5 ms y Limpiador de RAM en Espera',
      ru: 'Системный таймер 0.5 мс и очистка кэша Standby RAM',
    }),
    tx(lang, {
      tr: 'MMCSS, Power Throttling & TCP Nagle Çekirdek Ayarları',
      en: 'MMCSS, Power Throttling & TCP Nagle Kernel Tweaks',
      de: 'MMCSS, Power Throttling & TCP-Nagle Kernel-Tweaks',
      es: 'Ajustes de Kernel MMCSS, Energía y TCP Nagle',
      ru: 'Твики ядра MMCSS, питания и TCP Nagle',
    }),
    tx(lang, {
      tr: 'Tek Tıkla Oyun Hızlandır & Başlat + Kayıpsız SSD Sıkıştırma',
      en: '1-Click Boost & Launch + Lossless SSD Game Compression',
      de: '1-Klick Spiel-Boost & Verlustfreie SSD-Komprimierung',
      es: 'Impulso y Arranque en 1 Clic + Compresión SSD sin Pérdida',
      ru: 'Ускорение и запуск в 1 клик + сжатие игр без потерь',
    }),
    tx(lang, {
      tr: 'DLSS 4 / 4.5, FSR 3.1 & XeSS DLL Sürüm Yönetimi + Canlı FPS HUD',
      en: 'DLSS 4 / 4.5, FSR 3.1 & XeSS DLL Swapper + Live FPS HUD',
      de: 'DLSS 4 / 4.5, FSR 3.1 & XeSS DLL-Manager + Live-FPS-HUD',
      es: 'Gestor DLL DLSS 4 / 4.5, FSR 3.1 y XeSS + HUD FPS en Vivo',
      ru: 'Менеджер DLL DLSS 4 / 4.5, FSR 3.1 и XeSS + Живой FPS HUD',
    }),
    tx(lang, {
      tr: 'Otomatik Oyun İçi Yama & Yama Kataloğu',
      en: 'Automatic In-Game Patcher & Patch Catalog',
      de: 'Automatischer In-Game-Patcher & Patch-Katalog',
      es: 'Parcheador Automático y Catálogo de Parches',
      ru: 'Авто-установка патчей и каталог переводов',
    }),
    tx(lang, {
      tr: 'Ülke Rota Optimizasyonu & Behvio NetShield Filtresiz Mod',
      en: 'Country Route Optimizer & Behvio NetShield Unfiltered Mode',
      de: 'Länder-Routenoptimierer & Behvio NetShield',
      es: 'Optimizador de Ruta por País y Behvio NetShield',
      ru: 'Оптимизатор маршрутов по странам и Behvio NetShield',
    }),
  ];

  return (
    <div className="space-y-5 pb-6">
      <div>
        <h1 className="text-xl font-black text-white flex items-center gap-2.5">
          <SettingsIcon className="w-5 h-5 text-violet-400" />
          {t.settings.title}
        </h1>
        <p className="text-xs text-slate-400 mt-1">{t.settings.subtitle}</p>
      </div>

      {/* Language Selector Card */}
      <div className="glass-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-violet-400" />
              {t.settings.languageTitle}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">{t.settings.languageDesc}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {LANGUAGES.map((l) => {
            const active = l.code === lang;
            return (
              <button
                key={l.code}
                onClick={() => onChangeLang(l.code)}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  active
                    ? 'bg-gradient-to-br from-violet-500/25 to-cyan-500/15 border-violet-400/50 text-white shadow-md'
                    : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/[0.08] text-slate-300'
                }`}
              >
                <div className="text-[10px] font-black tracking-widest text-violet-300">{l.short}</div>
                <div className="text-xs font-bold mt-1">{l.label}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Snapshot & Storage */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-emerald-400" />
            {t.settings.snapshotTitle}
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">{t.settings.snapshotDesc}</p>
          <div className="p-3 rounded-xl bg-black/35 border border-white/[0.06] text-xs space-y-1">
            <div>
              {t.settings.activePlan}:{' '}
              <strong className="text-white">{booster?.activePowerPlanName || '--'}</strong>
            </div>
            <div>
              {t.settings.savedSnapshot}:{' '}
              <strong className="text-emerald-300">
                {booster?.hasSnapshot ? booster.snapshotTime : t.settings.noSnapshot}
              </strong>
            </div>
          </div>
          <button
            onClick={onRestoreOriginal}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-500/30 transition cursor-pointer"
          >
            {t.settings.restoreBtn}
          </button>
        </div>

        <div className="glass-card rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-cyan-400" />
            {t.settings.storageTitle}
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">{t.settings.storageDesc}</p>
          <div className="p-3 rounded-xl bg-black/35 border border-white/[0.06] text-xs font-mono text-slate-300 space-y-1">
            <div>
              {tx(lang, {
                tr: 'Yedekler',
                en: 'Backups',
                de: 'Backups',
                es: 'Copias',
                ru: 'Бэкапы',
              })}
              : {dataDir}\backups
            </div>
            <div>Snapshot: {dataDir}\state\snapshot.json</div>
          </div>
          <button
            onClick={() => window.behvio.shell.openPath(dataDir)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-white border border-white/[0.08] transition cursor-pointer"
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

      {/* Free Suite Overview */}
      <div className="glass-card-glow rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />{' '}
            {tx(lang, {
              tr: 'Behvio • Tamamen Ücretsiz Sürüm',
              en: 'Behvio • 100% Free Edition',
              de: 'Behvio • 100 % Kostenlose Version',
              es: 'Behvio • Edición 100% Gratuita',
              ru: 'Behvio • Полностью бесплатная версия',
            })}
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-200 border border-emerald-400/30">
            {tx(lang, {
              tr: 'Tüm Özellikler Açık & Sınırsız',
              en: 'All Features Unlocked & Unlimited',
              de: 'Alle Funktionen freigeschaltet',
              es: 'Todas las Funciones Desbloqueadas',
              ru: 'Все функции открыты без ограничений',
            })}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {featuresList.map((item) => (
            <div
              key={item}
              className="flex items-center gap-2 text-xs text-slate-200 p-2 rounded-lg bg-black/25"
            >
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Auto-Update Card */}
      <div className="glass-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <DownloadCloud className="w-4 h-4 text-cyan-400" />
            {tx(lang, {
              tr: 'Uygulama Güncellemeleri',
              en: 'Application Updates',
              de: 'Anwendungs-Updates',
              es: 'Actualizaciones de la Aplicación',
              ru: 'Обновления программы',
            })}
          </h3>
          <p className="text-xs text-slate-400">
            {updateInfo?.message ||
              tx(lang, {
                tr: 'Behvio yeni bir sürüm yayınlandığında tek tıkla indirip kurar.',
                en: 'Behvio automatically checks for new releases and installs them with 1 click.',
                de: 'Behvio prüft auf neue Versionen und installiert sie mit einem Klick.',
                es: 'Behvio comprueba nuevas versiones y las instala con un clic.',
                ru: 'Behvio проверяет новые версии и устанавливает их в один клик.',
              })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleCheckUpdate}
            disabled={checkingUpdate}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/[0.08] transition cursor-pointer disabled:opacity-40"
          >
            {checkingUpdate
              ? tx(lang, {
                  tr: 'Kontrol ediliyor...',
                  en: 'Checking...',
                  de: 'Wird geprüft...',
                  es: 'Comprobando...',
                  ru: 'Проверка...',
                })
              : tx(lang, {
                  tr: 'Güncellemeleri Denetle',
                  en: 'Check for Updates',
                  de: 'Nach Updates suchen',
                  es: 'Buscar Actualizaciones',
                  ru: 'Проверить обновления',
                })}
          </button>
          {updateInfo?.state === 'available' && updateInfo.downloadUrl && updateInfo.version && (
            <button
              onClick={() =>
                window.behvio?.updater?.downloadAndInstall?.(
                  updateInfo.downloadUrl!,
                  updateInfo.version!
                )
              }
              className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white transition cursor-pointer"
            >
              {tx(lang, {
                tr: `Uygulamayı Güncelle (v${updateInfo.version})`,
                en: `Update Now (v${updateInfo.version})`,
                de: `Jetzt aktualisieren (v${updateInfo.version})`,
                es: `Actualizar Ahora (v${updateInfo.version})`,
                ru: `Обновить (v${updateInfo.version})`,
              })}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
