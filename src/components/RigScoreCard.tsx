import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Award, Copy, Check, Cpu, Monitor, HardDrive } from 'lucide-react';
import { HardwareAuditReport, StaticHardwareInfo } from '../types/behvio';
import { TranslationDict } from '../i18n/translations';
import { RadialGauge } from './TelemetryWidgets';

interface RigScoreCardProps {
  hardware: StaticHardwareInfo | null;
  audit: HardwareAuditReport | null;
  t: TranslationDict;
}

export const RigScoreCard: React.FC<RigScoreCardProps> = ({ hardware, audit, t }) => {
  const [copied, setCopied] = useState(false);

  const score = audit?.score ?? 0;
  const tier = audit?.tier ?? 'A';

  const handleCopyCard = async () => {
    if (!hardware || !audit) return;
    const mainGpu = hardware.gpus[0]?.name || 'GPU';
    const primaryDisp = hardware.displays.find((d) => d.isPrimary) || hardware.displays[0];
    const ramSpeedText = hardware.ram.speedMHz > 0 ? `${hardware.ram.speedMHz} MHz` : 'Auto';
    const summary = [
      `BEHVIO RIG SCORE: ${audit.score}/100 [${audit.tier} TIER]`,
      `• CPU: ${hardware.cpu.brand} (${hardware.cpu.physicalCores}C/${hardware.cpu.cores}T)`,
      `• GPU: ${mainGpu}`,
      `• RAM: ${hardware.ram.totalGB} GB ${hardware.ram.type} (${ramSpeedText} • ${hardware.ram.channelMode})`,
      `• Display: ${primaryDisp ? `${primaryDisp.resolution} @ ${primaryDisp.currentHz}Hz` : 'Standard'}`,
      `• Power Plan: ${audit.powerPlanName}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="glass-card-glow rounded-2xl p-5 relative overflow-hidden">
      <div className="flex items-center justify-between gap-4 relative">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold text-violet-200 uppercase tracking-widest px-2.5 py-1 rounded-full bg-violet-500/15 border border-violet-400/25 mb-2">
            <Award className="w-3.5 h-3.5 text-amber-300" />
            <span>{t.rigCard.badge}</span>
          </div>
          <h2 className="text-xl font-black text-white tracking-tight truncate">
            {hardware?.os.hostname || t.rigCard.scanning}
          </h2>
          <p className="text-xs text-slate-300/80 mt-0.5 truncate">
            {hardware?.isLaptop ? t.rigCard.laptop : t.rigCard.desktop} • {hardware?.os.distro || 'Windows'}
          </p>
        </div>

        <RadialGauge
          id="rig-score"
          value={score}
          size={84}
          strokeWidth={7}
          colorFrom="#a78bfa"
          colorTo="#22d3ee"
          label={audit ? tier : '--'}
          subLabel={audit ? `${score} ${t.rigCard.points}` : t.rigCard.calculating}
        />
      </div>

      <div className="grid grid-cols-3 gap-2.5 mt-4 relative">
        <div className="rounded-xl bg-black/35 border border-white/[0.07] p-3">
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 uppercase font-bold tracking-wider">
            <Cpu className="w-3 h-3 text-cyan-400" /> {t.rigCard.cpu}
          </div>
          <div className="text-xs font-bold text-white truncate mt-1.5" title={hardware?.cpu.brand}>
            {hardware?.cpu.brand || t.rigCard.reading}
          </div>
        </div>
        <div className="rounded-xl bg-black/35 border border-white/[0.07] p-3">
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 uppercase font-bold tracking-wider">
            <Monitor className="w-3 h-3 text-violet-400" /> {t.rigCard.gpu}
          </div>
          <div className="text-xs font-bold text-white truncate mt-1.5" title={hardware?.gpus[0]?.name}>
            {hardware?.gpus[0]?.name || t.rigCard.reading}
          </div>
        </div>
        <div className="rounded-xl bg-black/35 border border-white/[0.07] p-3">
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 uppercase font-bold tracking-wider">
            <HardDrive className="w-3 h-3 text-emerald-400" /> {t.rigCard.ram}
          </div>
          <div className="text-xs font-bold text-white truncate mt-1.5">
            {hardware
              ? `${hardware.ram.totalGB} GB • ${hardware.ram.speedMHz > 0 ? `${hardware.ram.speedMHz} MHz` : hardware.ram.type}`
              : t.rigCard.reading}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between mt-4 pt-3.5 border-t border-white/[0.08] relative">
        <span className="text-[11px] text-slate-400">{t.rigCard.shareHint}</span>
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={handleCopyCard}
          disabled={!audit}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white/[0.1] hover:bg-white/[0.16] text-white border border-white/[0.12] transition cursor-pointer disabled:opacity-40"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? t.rigCard.copiedBtn : t.rigCard.copyBtn}</span>
        </motion.button>
      </div>
    </div>
  );
};
