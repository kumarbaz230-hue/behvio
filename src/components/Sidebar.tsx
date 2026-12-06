import React from 'react';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  Cpu,
  Gamepad2,
  Layers,
  MonitorPlay,
  Gauge,
  Sparkles,
  Wrench,
  FileCode2,
  SlidersHorizontal,
  PackageX,
  Wifi,
  Settings,
  Zap,
  Hexagon,
} from 'lucide-react';
import { NavTab } from '../types/behvio';
import { LangCode, TranslationDict, tx } from '../i18n/translations';

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  gameModeActive: boolean;
  onToggleGameMode: () => void;
  busyGameMode: boolean;
  gamesCount: number;
  auditIssuesCount: number;
  lang: LangCode;
  t: TranslationDict;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelect,
  gameModeActive,
  onToggleGameMode,
  busyGameMode,
  gamesCount,
  auditIssuesCount,
  lang,
  t,
}) => {
  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'hardware', label: t.nav.hardware, icon: Cpu },
    { id: 'games', label: t.nav.games, icon: Gamepad2 },
    { id: 'upscaler', label: t.nav.upscaler, icon: Layers },
    { id: 'framegen', label: t.nav.framegen, icon: MonitorPlay },
    {
      id: 'osd',
      label: tx(lang, {
        tr: 'Canlı OSD (FPS)',
        en: 'Live OSD (FPS)',
        de: 'Live-OSD (FPS)',
        es: 'OSD en Vivo (FPS)',
        ru: 'Живой OSD (FPS)',
      }),
      icon: Gauge,
    },
    {
      id: 'wallpaper',
      label: tx(lang, {
        tr: 'Canlı Duvar Kağıdı',
        en: 'Live Wallpapers',
        de: 'Live-Wallpaper',
        es: 'Fondos Animados',
        ru: 'Живые обои',
      }),
      icon: Sparkles,
    },
    {
      id: 'toolbox',
      label: tx(lang, {
        tr: 'Araç Kutusu',
        en: 'Toolbox',
        de: 'Werkzeuge',
        es: 'Herramientas',
        ru: 'Инструменты',
      }),
      icon: Wrench,
    },
    { id: 'patchhub', label: t.nav.patchhub, icon: FileCode2 },
    { id: 'optimizer', label: t.nav.optimizer, icon: SlidersHorizontal },
    { id: 'uninstaller', label: t.nav.uninstaller, icon: PackageX },
    { id: 'network', label: t.nav.network, icon: Wifi },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  return (
    <aside className="w-60 shrink-0 bg-[#080b14]/85 border-r border-white/[0.06] flex flex-col justify-between p-3.5 overflow-y-auto">
      <div className="space-y-4">
        {/* Reactor Game Mode Button */}
        <motion.button
          whileHover={{ scale: 1.015 }}
          whileTap={{ scale: 0.98 }}
          onClick={onToggleGameMode}
          disabled={busyGameMode}
          className={`w-full rounded-xl p-3 text-left transition-colors border relative overflow-hidden cursor-pointer ${
            gameModeActive
              ? 'bg-gradient-to-br from-emerald-600/30 via-teal-600/20 to-cyan-600/15 border-emerald-400/45 shadow-lg shadow-emerald-500/15'
              : 'bg-gradient-to-br from-violet-600/28 via-fuchsia-600/18 to-indigo-600/15 border-violet-500/35 hover:border-violet-400/60 shadow-lg shadow-violet-500/15'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  gameModeActive ? 'bg-emerald-400 animate-pulse' : 'bg-violet-400'
                }`}
              />
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
                {gameModeActive ? t.sidebar.activeProtection : t.sidebar.oneClickBoost}
              </span>
            </div>
            <Zap
              className={`w-3.5 h-3.5 ${
                gameModeActive ? 'text-emerald-300 fill-emerald-300' : 'text-violet-300 fill-violet-300'
              }`}
            />
          </div>
          <div className="font-black text-xs text-white tracking-tight">
            {busyGameMode
              ? t.sidebar.applying
              : gameModeActive
              ? t.sidebar.gameModeOn
              : t.sidebar.startGameMode}
          </div>
          <div className="text-[10px] text-slate-300/80 mt-0.5">
            {gameModeActive ? t.sidebar.restoreOriginalHint : t.sidebar.powerAndPriorityHint}
          </div>
        </motion.button>

        {/* Animated Sliding Navigation */}
        <nav className="space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelect(item.id)}
                className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="activeNavPill"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-violet-500/22 to-cyan-500/12 border border-violet-400/30 shadow-sm"
                  />
                )}
                <div className="relative z-10 flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-violet-300' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </div>
                {item.id === 'games' && gamesCount > 0 && (
                  <span className="relative z-10 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-white/[0.08] text-slate-200">
                    {gamesCount}
                  </span>
                )}
                {item.id === 'hardware' && auditIssuesCount > 0 && (
                  <span className="relative z-10 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    {auditIssuesCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Free Edition Info Card */}
      <motion.div
        whileHover={{ y: -2 }}
        className="mt-3 rounded-xl p-3.5 bg-gradient-to-br from-violet-950/60 via-[#111626] to-cyan-950/35 border border-violet-400/20 shadow-lg"
      >
        <div className="flex items-center gap-2 mb-1">
          <Hexagon className="w-3.5 h-3.5 text-cyan-300" />
          <span className="text-[11px] font-black text-white tracking-wider">BEHVIO FREE</span>
        </div>
        <p className="text-[10px] text-slate-400 leading-relaxed mb-2.5">
          {tx(lang, {
            tr: 'Tüm performans, yama, upscaler ve sistem araçları tamamen ücretsiz ve sınırsızdır.',
            en: 'All performance, patch, upscaler, and system tools are 100% free and unlimited.',
            de: 'Alle Leistungs-, Patch-, Upscaler- und Systemtools sind kostenlos und unbegrenzt.',
            es: 'Todas las herramientas de rendimiento, parches y sistema son gratuitas e ilimitadas.',
            ru: 'Все функции ускорения, патчей, апскейлера и системы полностью бесплатны.',
          })}
        </p>
        <button
          onClick={() => onSelect('settings')}
          className="w-full py-1.5 rounded-lg text-[11px] font-bold bg-white/[0.07] hover:bg-white/[0.12] text-slate-200 border border-white/[0.1] transition cursor-pointer"
        >
          {tx(lang, {
            tr: 'Yedekler & Ayarlar',
            en: 'Backups & Settings',
            de: 'Backups & Einstellungen',
            es: 'Copias y Ajustes',
            ru: 'Резерв и Настройки',
          })}
        </button>
      </motion.div>
    </aside>
  );
};
