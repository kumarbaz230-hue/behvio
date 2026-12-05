import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  RefreshCw,
  ShieldAlert,
  Snowflake,
  Trash2,
  Bug,
  Gauge,
  Moon,
} from 'lucide-react';
import {
  BoosterState,
  CrashEventItem,
  HardwareAuditReport,
  StaticHardwareInfo,
} from '../types/behvio';
import { TranslationDict } from '../i18n/translations';

interface HardwareLabProps {
  hardware: StaticHardwareInfo | null;
  audit: HardwareAuditReport | null;
  booster: BoosterState | null;
  onRefreshAudit: () => void;
  onCleanShader: () => void;
  onToggleGameMode: () => void;
  onToggleLaptopCool: () => void;
  onLowerPriority: (procName: string) => void;
  busyAction: string | null;
  t: TranslationDict;
}

export const HardwareLab: React.FC<HardwareLabProps> = ({
  hardware,
  audit,
  booster,
  onRefreshAudit,
  onCleanShader,
  onToggleGameMode,
  onToggleLaptopCool,
  onLowerPriority,
  busyAction,
  t,
}) => {
  const [crashes, setCrashes] = useState<CrashEventItem[] | null>(null);
  const [scanningCrash, setScanningCrash] = useState(false);

  const handleScanCrashes = async () => {
    setScanningCrash(true);
    try {
      const list = await window.behvio.booster.scanCrashes();
      setCrashes(list);
    } finally {
      setScanningCrash(false);
    }
  };

  const handleFindingAction = (actionId?: string) => {
    if (actionId === 'clean-shader') onCleanShader();
    else if (actionId === 'enable-gamemode') onToggleGameMode();
    else if (actionId === 'laptop-cool') onToggleLaptopCool();
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-violet-400" />
            {t.hardware.title}
          </h1>
          <p className="text-xs text-slate-400 mt-1">{t.hardware.subtitle}</p>
        </div>
        <button
          onClick={onRefreshAudit}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-white border border-white/[0.08] transition cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{t.hardware.rescan}</span>
        </button>
      </div>

      {/* Audit Grid */}
      <div className="glass-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            {t.hardware.auditHeading(audit?.score ?? '--')}
          </h2>
          <div className="flex items-center gap-2 text-xs">
            <button
              onClick={onCleanShader}
              disabled={busyAction === 'shader'}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/30 font-semibold transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.hardware.cleanShaderBtn(audit?.shaderCacheMB ?? 0)}</span>
            </button>
            <button
              onClick={onToggleLaptopCool}
              disabled={busyAction === 'laptopcool'}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold transition cursor-pointer ${
                booster?.laptopCoolActive
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                  : 'bg-white/[0.06] hover:bg-white/[0.1] text-slate-200 border-white/[0.08]'
              }`}
            >
              <Snowflake className="w-3.5 h-3.5 text-cyan-400" />
              <span>{booster?.laptopCoolActive ? t.hardware.coolOn : t.hardware.coolOff}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(audit?.findings || []).map((f) => {
            const loc = t.hardware.findingMap[f.id];
            const title = loc?.title || f.title;
            const detail = loc?.detail || f.detail;
            const impact = loc?.impact || f.impact;
            const actionLabel = loc?.action || f.actionLabel;
            return (
              <div
                key={f.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  f.severity === 'critical'
                    ? 'bg-rose-500/[0.06] border-rose-500/25'
                    : f.severity === 'warning'
                    ? 'bg-amber-500/[0.06] border-amber-500/25'
                    : 'bg-emerald-500/[0.05] border-emerald-500/20'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-black/35 text-slate-300">
                      {t.hardware.auditCat[f.category] || f.category}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        f.severity === 'ok'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : f.severity === 'critical'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {impact}
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    {f.severity === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          f.severity === 'critical' ? 'text-rose-400' : 'text-amber-400'
                        }`}
                      />
                    )}
                    <div>
                      <div className="text-xs font-bold text-white">{title}</div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{detail}</p>
                    </div>
                  </div>
                </div>

                {f.actionId && actionLabel && (
                  <button
                    onClick={() => handleFindingAction(f.actionId)}
                    className="self-start text-[11px] font-bold px-3 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/35 text-violet-200 border border-violet-500/30 transition cursor-pointer"
                  >
                    {actionLabel}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Sleeper + Crash Detective */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 glass-card rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-1">
            <Moon className="w-4 h-4 text-cyan-400" />
            {t.hardware.sleeperTitle}
          </h3>
          <p className="text-[11px] text-slate-400 mb-3.5">{t.hardware.sleeperDesc}</p>

          {!booster?.backgroundHeavyApps?.length ? (
            <div className="text-xs text-slate-500 py-6 text-center">{t.hardware.sleeperEmpty}</div>
          ) : (
            <div className="space-y-2">
              {booster.backgroundHeavyApps.map((proc) => (
                <div
                  key={`${proc.name}-${proc.pid}`}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06]"
                >
                  <div>
                    <div className="text-xs font-bold text-white">{proc.name}</div>
                    <div className="text-[11px] text-slate-400">{t.hardware.ramUsing(proc.ramMB)}</div>
                  </div>
                  <button
                    onClick={() => onLowerPriority(proc.name)}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-500/30 transition cursor-pointer"
                  >
                    {t.hardware.lowerPriority}
                  </button>
                </div>
              ))}
            </div>
          )}

          {hardware && (
            <div className="mt-4 pt-3 border-t border-white/[0.06] text-[11px] text-slate-400 space-y-1">
              <div className="flex items-center gap-1.5 text-slate-300 font-bold">
                <Gauge className="w-3.5 h-3.5 text-violet-400" /> {t.hardware.cpuArch}
              </div>
              <div>{hardware.cpu.brand}</div>
              <div className="text-violet-300 font-medium">{hardware.cpu.architectureNote}</div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Bug className="w-4 h-4 text-rose-400" />
                {t.hardware.crashTitle}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">{t.hardware.crashDesc}</p>
            </div>
            <button
              onClick={handleScanCrashes}
              disabled={scanningCrash}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/30 transition cursor-pointer"
            >
              {scanningCrash ? t.hardware.crashScanning : t.hardware.crashScanBtn}
            </button>
          </div>

          {crashes === null ? (
            <div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-xs text-slate-400">
              {t.hardware.crashPrompt}
            </div>
          ) : crashes.length === 0 ? (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200 flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              {t.hardware.crashClean}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {crashes.map((c, idx) => (
                <div
                  key={`${c.time}-${idx}`}
                  className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{c.title}</span>
                    <span className="text-[10px] text-slate-400 shrink-0">{c.time}</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">{c.diagnosis}</p>
                  <div className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1.5">
                    <strong>{t.hardware.fixLabel}:</strong> {c.fixSuggestion}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
