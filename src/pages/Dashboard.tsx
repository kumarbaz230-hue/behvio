import React from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  Cpu,
  Flame,
  Gauge,
  MemoryStick,
  ShieldAlert,
  Snowflake,
  Layers,
  Trash2,
  Zap,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Leaf,
} from 'lucide-react';
import {
  BoosterState,
  HardwareAuditReport,
  InstalledGame,
  LiveTelemetry,
  NavTab,
  StaticHardwareInfo,
} from '../types/behvio';
import { TranslationDict } from '../i18n/translations';
import { RigScoreCard } from '../components/RigScoreCard';
import { LiveSparkline, RadialGauge } from '../components/TelemetryWidgets';

interface DashboardProps {
  hardware: StaticHardwareInfo | null;
  telemetry: LiveTelemetry | null;
  history: { cpu: number[]; gpu: number[]; ram: number[]; temp: number[] };
  audit: HardwareAuditReport | null;
  booster: BoosterState | null;
  games: InstalledGame[];
  onNavigate: (tab: NavTab) => void;
  onToggleGameMode: () => void;
  onToggleLaptopCool: () => void;
  onCleanShader: () => void;
  busyAction: string | null;
  t: TranslationDict;
}

export const Dashboard: React.FC<DashboardProps> = ({
  hardware,
  telemetry,
  history,
  audit,
  booster,
  games,
  onNavigate,
  onToggleGameMode,
  onToggleLaptopCool,
  onCleanShader,
  busyAction,
  t,
}) => {
  const warningFindings = (audit?.findings || []).filter((f) => f.severity !== 'ok');

  const getLocalizedFinding = (id: string, fallbackTitle: string, fallbackDetail: string, fallbackImpact: string) => {
    const mapped = t.hardware.findingMap[id];
    return {
      title: mapped?.title || fallbackTitle,
      detail: mapped?.detail || fallbackDetail,
      impact: mapped?.impact || fallbackImpact,
    };
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Top Hero Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7">
          <RigScoreCard hardware={hardware} audit={audit} t={t} />
        </div>

        {/* Quick Control Hub */}
        <div className="xl:col-span-5 glass-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-violet-400" />
                {t.dashboard.quickControls}
              </h3>
              <span className="text-[11px] text-slate-400">
                {t.dashboard.planLabel}:{' '}
                <strong className="text-slate-200">{booster?.activePowerPlanName || '...'}</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <motion.button
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={onToggleGameMode}
                disabled={busyAction === 'gamemode'}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  booster?.gameModeActive
                    ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-100'
                    : 'bg-white/[0.035] hover:bg-white/[0.07] border-white/[0.08] text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Gauge className="w-4 h-4 text-emerald-400" />
                  <span className="text-[10px] font-black tracking-wider">
                    {booster?.gameModeActive ? t.dashboard.on : t.dashboard.off}
                  </span>
                </div>
                <div className="text-xs font-bold mt-2">{t.dashboard.smartGameMode}</div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">{t.dashboard.gameModeSub}</div>
              </motion.button>

              <motion.button
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={onToggleLaptopCool}
                disabled={busyAction === 'laptopcool'}
                className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  booster?.laptopCoolActive
                    ? 'bg-cyan-500/15 border-cyan-400/45 text-cyan-100'
                    : 'bg-white/[0.035] hover:bg-white/[0.07] border-white/[0.08] text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Snowflake className="w-4 h-4 text-cyan-400" />
                  <span className="text-[10px] font-black tracking-wider">
                    {booster?.laptopCoolActive ? t.dashboard.cool : t.dashboard.normal}
                  </span>
                </div>
                <div className="text-xs font-bold mt-2">{t.dashboard.thermalShield}</div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">{t.dashboard.thermalSub}</div>
              </motion.button>

              <motion.button
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={onCleanShader}
                disabled={busyAction === 'shader'}
                className="p-3.5 rounded-xl border bg-white/[0.035] hover:bg-white/[0.07] border-white/[0.08] text-left transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Trash2 className="w-4 h-4 text-amber-400" />
                  <span className="text-[10px] font-black text-amber-300">
                    {audit ? `${audit.shaderCacheMB} MB` : '--'}
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-100 mt-2">
                  {busyAction === 'shader' ? t.dashboard.shaderCleaning : t.dashboard.shaderClean}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">{t.dashboard.shaderSub}</div>
              </motion.button>

              <motion.button
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onNavigate('upscaler')}
                className="p-3.5 rounded-xl border bg-white/[0.035] hover:bg-white/[0.07] border-white/[0.08] text-left transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <Layers className="w-4 h-4 text-fuchsia-400" />
                  <span className="text-[10px] font-black text-fuchsia-300">DLSS / FSR</span>
                </div>
                <div className="text-xs font-bold text-slate-100 mt-2">{t.dashboard.upscalerHub}</div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                  {t.dashboard.upscalerSub(games.length)}
                </div>
              </motion.button>
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center gap-1.5 text-[11px] text-emerald-300/90">
            <Leaf className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t.dashboard.ecoBanner}</span>
          </div>
        </div>
      </div>

      {/* Live Telemetry Gauges + Sparklines */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* CPU */}
        <div className="glass-card rounded-2xl p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                <Cpu className="w-4 h-4 text-cyan-400" /> {t.dashboard.cpuLoad}
              </div>
              <div className="text-[11px] text-cyan-300 font-semibold mt-1">
                {telemetry ? `${telemetry.cpuSpeedGHz} GHz` : '--'}
              </div>
              <div className="text-[10px] text-slate-400 mt-1 truncate max-w-[130px]">
                {hardware?.cpu.architectureNote || 'Multi-Core'}
              </div>
            </div>
            <RadialGauge
              id="cpu"
              value={telemetry?.cpuLoad ?? 0}
              size={68}
              strokeWidth={6}
              colorFrom="#22d3ee"
              colorTo="#3b82f6"
              label={telemetry ? `${telemetry.cpuLoad}%` : '--'}
            />
          </div>
          <LiveSparkline id="cpu" data={history.cpu} color="#22d3ee" />
        </div>

        {/* GPU */}
        <div className="glass-card rounded-2xl p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                <Activity className="w-4 h-4 text-violet-400" /> {t.dashboard.gpuVram}
              </div>
              <div className="text-[11px] text-violet-300 font-semibold mt-1">
                {telemetry?.gpuPowerW ? `${telemetry.gpuPowerW} W` : t.dashboard.live}
              </div>
              <div className="text-[10px] text-slate-400 mt-1 truncate max-w-[130px]">
                {telemetry?.gpuVramTotalMB
                  ? `${Math.round((telemetry.gpuVramUsedMB || 0) / 102.4) / 10} / ${Math.round(telemetry.gpuVramTotalMB / 102.4) / 10} GB`
                  : hardware?.gpus[0]?.name || 'GPU'}
              </div>
            </div>
            <RadialGauge
              id="gpu"
              value={telemetry?.gpuLoad ?? 0}
              size={68}
              strokeWidth={6}
              colorFrom="#a855f7"
              colorTo="#ec4899"
              label={telemetry?.gpuLoad !== null && telemetry?.gpuLoad !== undefined ? `${telemetry.gpuLoad}%` : t.dashboard.ready}
            />
          </div>
          <LiveSparkline id="gpu" data={history.gpu} color="#c084fc" />
        </div>

        {/* Thermal */}
        <div className="glass-card rounded-2xl p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                <Flame className="w-4 h-4 text-amber-400" /> {t.dashboard.thermalState}
              </div>
              <div
                className={`text-[11px] font-semibold mt-1 ${
                  (telemetry?.gpuTemp ?? 0) >= 82 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {(telemetry?.gpuTemp ?? 0) >= 82 ? t.dashboard.high : t.dashboard.stable}
              </div>
              <div className="text-[10px] text-slate-400 mt-1 truncate max-w-[130px]">
                {telemetry?.gpuTemp ? t.dashboard.gpuTempSub : t.dashboard.sensorsSub}
              </div>
            </div>
            <RadialGauge
              id="temp"
              value={telemetry?.gpuTemp ?? 42}
              max={100}
              size={68}
              strokeWidth={6}
              colorFrom={(telemetry?.gpuTemp ?? 0) >= 82 ? '#f43f5e' : '#10b981'}
              colorTo="#f59e0b"
              label={telemetry?.gpuTemp !== null && telemetry?.gpuTemp !== undefined ? `${telemetry.gpuTemp}°C` : 'OK'}
            />
          </div>
          <LiveSparkline
            id="temp"
            data={history.temp}
            color={(telemetry?.gpuTemp ?? 0) >= 82 ? '#fb7185' : '#fbbf24'}
          />
        </div>

        {/* RAM */}
        <div className="glass-card rounded-2xl p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                <MemoryStick className="w-4 h-4 text-emerald-400" /> {t.dashboard.ramUsage}
              </div>
              <div className="text-[11px] text-emerald-300 font-semibold mt-1">
                {hardware && hardware.ram.speedMHz > 0 ? `${hardware.ram.speedMHz} MHz` : hardware?.ram.type || 'DDR'}
              </div>
              <div className="text-[10px] text-slate-400 mt-1 truncate max-w-[130px]">
                {telemetry ? `${telemetry.ramUsedGB} / ${telemetry.ramTotalGB} GB` : t.dashboard.activeMem}
              </div>
            </div>
            <RadialGauge
              id="ram"
              value={telemetry?.ramPercent ?? 0}
              size={68}
              strokeWidth={6}
              colorFrom="#10b981"
              colorTo="#14b8a6"
              label={telemetry ? `${telemetry.ramPercent}%` : '--'}
            />
          </div>
          <LiveSparkline id="ram" data={history.ram} color="#34d399" />
        </div>
      </div>

      {/* Audit Alerts + Disk Health */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              {t.dashboard.auditTitle}
            </h3>
            <button
              onClick={() => onNavigate('hardware')}
              className="text-xs font-semibold text-violet-300 hover:text-violet-200 flex items-center gap-1 cursor-pointer"
            >
              {t.dashboard.fullLab} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!audit ? (
            <div className="text-xs text-slate-400 py-6 text-center">{t.dashboard.auditLoading}</div>
          ) : warningFindings.length === 0 ? (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <div className="text-sm font-bold text-emerald-200">{t.dashboard.auditCleanTitle}</div>
                <div className="text-xs text-slate-400 mt-0.5">{t.dashboard.auditCleanDesc}</div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {warningFindings.slice(0, 4).map((f) => {
                const loc = getLocalizedFinding(f.id, f.title, f.detail, f.impact);
                return (
                  <div
                    key={f.id}
                    className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.07] flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          f.severity === 'critical' ? 'text-rose-400' : 'text-amber-400'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-bold text-white">{loc.title}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{loc.detail}</div>
                      </div>
                    </div>
                    <span className="shrink-0 text-[10px] font-bold px-2 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/25">
                      {loc.impact}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 glass-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-white mb-4">{t.dashboard.storageTitle}</h3>
            <div className="space-y-3.5">
              {(hardware?.disks || []).map((disk) => (
                <div key={disk.mount} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">
                      {disk.mount} <span className="text-slate-500 font-normal">({disk.fsType})</span>
                    </span>
                    <span
                      className={disk.usedPercent >= 85 ? 'text-amber-400 font-semibold' : 'text-slate-300'}
                    >
                      {t.dashboard.freeOf(disk.freeGB, disk.sizeGB, disk.usedPercent)}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-white/[0.06] rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${disk.usedPercent}%` }}
                      transition={{ duration: 0.7, ease: 'easeOut' }}
                      className={`h-full rounded-full ${
                        disk.usedPercent >= 85
                          ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                          : 'bg-gradient-to-r from-violet-500 to-cyan-400'
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-white/[0.07] flex items-center justify-between">
            <div className="text-xs text-slate-400">
              {t.dashboard.detectedGames}: <strong className="text-white">{games.length}</strong>
            </div>
            <button
              onClick={() => onNavigate('games')}
              className="text-xs font-bold px-3.5 py-1.5 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 text-violet-200 border border-violet-500/30 transition cursor-pointer"
            >
              {t.dashboard.losslessCompressBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
