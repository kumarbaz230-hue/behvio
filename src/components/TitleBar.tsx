import React, { useState } from 'react';
import { Minus, Square, X, Zap, ShieldCheck, Activity, Globe, Leaf } from 'lucide-react';
import { LiveTelemetry } from '../types/behvio';
import { LANGUAGES, LangCode, TranslationDict } from '../i18n/translations';

interface TitleBarProps {
  telemetry: LiveTelemetry | null;
  gameModeActive: boolean;
  isIdle: boolean;
  lang: LangCode;
  onChangeLang: (lang: LangCode) => void;
  t: TranslationDict;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  telemetry,
  gameModeActive,
  isIdle,
  lang,
  onChangeLang,
  t,
}) => {
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const currentLangObj = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];

  return (
    <header className="titlebar-drag h-12 shrink-0 bg-[#080b14]/95 border-b border-white/[0.06] flex items-center justify-between px-4 relative z-40">
      {/* Brand */}
      <div className="flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-violet-500/30">
          <Zap className="w-4 h-4 text-white fill-white" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="font-black tracking-[0.14em] text-sm text-white">BEHVIO</span>
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-violet-500/15 text-violet-300 border border-violet-500/25">
            v1.1
          </span>
        </div>
      </div>

      {/* Center Live Telemetry Capsule */}
      <div className="flex items-center gap-2.5 text-xs">
        <div className="hidden md:flex items-center gap-3 px-3.5 py-1.5 rounded-full bg-white/[0.035] border border-white/[0.07] text-slate-300 shadow-inner">
          <Activity className="w-3.5 h-3.5 text-cyan-400" />
          <span className="tabular-nums">
            CPU <strong className="text-white">{telemetry ? `${telemetry.cpuLoad}%` : '--'}</strong>
          </span>
          <span className="text-slate-700">|</span>
          <span className="tabular-nums">
            GPU{' '}
            <strong className="text-white">
              {telemetry?.gpuLoad !== null && telemetry?.gpuLoad !== undefined ? `${telemetry.gpuLoad}%` : '--'}
            </strong>
          </span>
          {telemetry?.gpuTemp !== null && telemetry?.gpuTemp !== undefined && (
            <>
              <span className="text-slate-700">|</span>
              <span
                className={`tabular-nums font-bold ${
                  telemetry.gpuTemp >= 82 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {telemetry.gpuTemp}°C
              </span>
            </>
          )}
          <span className="text-slate-700">|</span>
          <span className="tabular-nums">
            RAM <strong className="text-white">{telemetry ? `${telemetry.ramPercent}%` : '--'}</strong>
          </span>
        </div>

        {isIdle ? (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border bg-cyan-500/10 text-cyan-300 border-cyan-500/25">
            <Leaf className="w-3 h-3" />
            <span>{t.titlebar.ecoSleep}</span>
          </div>
        ) : (
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
              gameModeActive
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                : 'bg-white/[0.04] text-slate-300 border-white/[0.08]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>{gameModeActive ? t.titlebar.gameModeActive : t.titlebar.antiCheatSafe}</span>
          </div>
        )}
      </div>

      {/* Right Controls: Language Switcher + Window Buttons */}
      <div className="titlebar-no-drag flex items-center gap-1.5">
        <div className="relative mr-1">
          <button
            onClick={() => setLangMenuOpen((v) => !v)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 border border-white/[0.08] transition cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-violet-400" />
            <span>{currentLangObj.short}</span>
          </button>

          {langMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-36 rounded-xl bg-[#0e1320] border border-white/10 shadow-2xl p-1.5 z-50">
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  onClick={() => {
                    onChangeLang(l.code);
                    setLangMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    lang === l.code
                      ? 'bg-violet-500/25 text-white'
                      : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <span>{l.label}</span>
                  <span className="text-[10px] text-slate-400">{l.short}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={() => window.behvio?.window.minimize()}
          className="w-8 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
          title={t.titlebar.minimize}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => window.behvio?.window.maximize()}
          className="w-8 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-white/10 hover:text-white transition cursor-pointer"
          title={t.titlebar.maximize}
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          onClick={() => window.behvio?.window.close()}
          className="w-8 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-rose-500/85 hover:text-white transition cursor-pointer"
          title={t.titlebar.close}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
