import React, { useEffect, useState } from 'react';
import {
  Wifi,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ShieldOff,
  ShieldCheck,
  Activity,
  Radio,
  Zap,
  Trash2,
  Gauge,
} from 'lucide-react';
import { NetworkStatusReport, ServerPingResult } from '../types/behvio';
import { TranslationDict } from '../i18n/translations';

interface NetworkRadarProps {
  t: TranslationDict;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const NetworkRadar: React.FC<NetworkRadarProps> = ({ t, onNotify }) => {
  const [pings, setPings] = useState<ServerPingResult[]>([]);
  const [status, setStatus] = useState<NetworkStatusReport | null>(null);
  const [testing, setTesting] = useState(false);
  const [togglingDpi, setTogglingDpi] = useState(false);
  const [togglingStab, setTogglingStab] = useState(false);

  const runFullTest = async () => {
    setTesting(true);
    try {
      const [pingRes, statusRes] = await Promise.all([
        window.behvio.network.pingServers(),
        window.behvio.network.getStatus(),
      ]);
      setPings(pingRes);
      setStatus(statusRes);
    } finally {
      setTesting(false);
    }
  };

  useEffect(() => {
    runFullTest();
  }, []);

  const handleToggleDpi = async () => {
    setTogglingDpi(true);
    try {
      const isCurrentlyActive = Boolean(status?.dpiActive);
      const res = isCurrentlyActive
        ? await window.behvio.network.disableDpiBypass(status?.interfaceAlias || '')
        : await window.behvio.network.enableDpiBypass(status?.interfaceAlias || '');
      onNotify(res.message, res.ok ? 'success' : 'error');
      const refreshed = await window.behvio.network.getStatus();
      setStatus(refreshed);
    } finally {
      setTogglingDpi(false);
    }
  };

  const handleToggleStabilizer = async () => {
    setTogglingStab(true);
    try {
      const isCurrentlyActive = Boolean(status?.stabilizerActive);
      const res = isCurrentlyActive
        ? await window.behvio.network.disableStabilizer(status?.interfaceAlias || '')
        : await window.behvio.network.enableStabilizer(status?.interfaceAlias || '');
      onNotify(res.message, res.ok ? 'success' : 'error');
      const refreshed = await window.behvio.network.getStatus();
      setStatus(refreshed);
    } finally {
      setTogglingStab(false);
    }
  };

  const handleFlushDns = async () => {
    const res = await window.behvio.network.flushDns();
    onNotify(res.message, res.ok ? 'success' : 'error');
  };

  const badgeStyle = (quality: ServerPingResult['quality']) => {
    switch (quality) {
      case 'Mükemmel':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
      case 'İyi':
        return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30';
      case 'Orta':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
      default:
        return 'bg-rose-500/20 text-rose-300 border-rose-500/30';
    }
  };

  const dpiActive = Boolean(status?.dpiActive);
  const stabActive = Boolean(status?.stabilizerActive);

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <Wifi className="w-5 h-5 text-cyan-400" />
            {t.network.title}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            TR / Avrupa oyun sunucuları canlı ping radarı, Ping &amp; Jitter Sabitleyici ve Behvio NetShield
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleFlushDns}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 border border-white/[0.08] transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Ağ Önbelleğini Temizle</span>
          </button>
          <button
            onClick={runFullTest}
            disabled={testing}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/30 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
            <span>{testing ? t.network.testing : t.network.startTest}</span>
          </button>
        </div>
      </div>

      {/* Adapter Guard + Ping Stabilizer + NetShield */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 glass-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-cyan-400" /> {t.network.guardTitle}
            </h3>
            <span
              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                status?.connectionType === 'Ethernet'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}
            >
              {status?.connectionType || t.network.checking}
            </span>
          </div>
          <div className="text-xs text-slate-400">{status?.adapterName || t.network.checking}</div>

          {status?.connectionType === 'Wi-Fi' && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{t.network.wifiWarn}</span>
            </div>
          )}

          {status && status.pingSabotageRisk.length > 0 ? (
            <div className="space-y-2">
              {status.pingSabotageRisk.map((risk, i) => (
                <div
                  key={i}
                  className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200 flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{t.network.sabotageMap[risk] || risk}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {t.network.guardClean}
            </div>
          )}

          {/* 1-Click Ping & Jitter Stabilizer */}
          <div className="pt-2 border-t border-white/[0.06] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Gauge className="w-4 h-4 text-emerald-400" />
                <span>Ping &amp; Jitter Sabitleyici</span>
              </div>
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                  stabActive
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-white/[0.06] text-slate-400 border-white/10'
                }`}
              >
                {stabActive ? 'AKTİF' : 'KAPALI'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              TCP Nagle gecikmesini, Windows ağ kısıtlamasını ve RSC paket birikmesini kapatarak ani ping sıçramalarını (jitter) dengeler.
            </p>
            <button
              onClick={handleToggleStabilizer}
              disabled={togglingStab}
              className={`w-full py-2 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                stabActive
                  ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/35'
                  : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/35'
              }`}
            >
              {togglingStab
                ? 'Uygulanıyor...'
                : stabActive
                ? 'Sabitleyiciyi Kapat'
                : 'Ping Sabitleyiciyi Aç'}
            </button>
          </div>
        </div>

        {/* 1-Click Unfiltered Internet (Behvio NetShield) */}
        <div className="lg:col-span-8 glass-card-glow rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                {dpiActive ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                ) : (
                  <ShieldOff className="w-5 h-5 text-violet-400" />
                )}
                <h3 className="text-base font-black text-white">
                  Behvio NetShield — Tek Tıkla Filtresiz İnternet
                </h3>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed max-w-xl">
                VPN kullanmadan ve oyun pingini yükseltmeden internet kısıtlamalarını ve paket
                filtrelerini aşar. Tek tıkla arka planda güvenli tünel-dışı paket yönlendirmesini
                devreye alır.
              </p>
            </div>
            <span
              className={`text-[11px] font-black px-3 py-1 rounded-full border ${
                dpiActive
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-white/[0.06] text-slate-400 border-white/10'
              }`}
            >
              {dpiActive ? 'AKTİF • FİLTRESİZ' : 'KAPALI'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
            <div className="p-3 rounded-xl bg-black/30 border border-white/[0.06]">
              <div className="font-bold text-white">1. Akıllı Paket Bölme</div>
              <div className="text-slate-400 mt-0.5">
                Bağlantı isteklerini optimize ederek servis sağlayıcı filtrelerini aşar.
              </div>
            </div>
            <div className="p-3 rounded-xl bg-black/30 border border-white/[0.06]">
              <div className="font-bold text-white">2. Sıfır Hız Kaybı</div>
              <div className="text-slate-400 mt-0.5">
                Trafik VPN sunucusundan geçmez, doğrudan kendi internet hızını kullanır.
              </div>
            </div>
            <div className="p-3 rounded-xl bg-black/30 border border-white/[0.06]">
              <div className="font-bold text-white">3. Tek Tıkla Geri Al</div>
              <div className="text-slate-400 mt-0.5">
                İstediğin an kapatarak Windows ağ servisini temiz şekilde durdurur.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-[11px] text-slate-400">
              {dpiActive
                ? 'Behvio NetShield şu an arka planda çalışıyor.'
                : 'İlk aktivasyonda yönetici (UAC) onayı istenir.'}
            </div>
            <button
              onClick={handleToggleDpi}
              disabled={togglingDpi}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black transition cursor-pointer disabled:opacity-50 ${
                dpiActive
                  ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40'
                  : 'bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white shadow-lg shadow-violet-600/25'
              }`}
            >
              <Zap className="w-4 h-4 fill-current" />
              <span>
                {togglingDpi
                  ? 'Uygulanıyor...'
                  : dpiActive
                  ? 'Filtresiz Modu Kapat'
                  : 'Tek Tıkla Filtresiz Yap'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Game Server Ping Grid */}
      <div className="glass-card rounded-2xl p-5">
        <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
          <Activity className="w-4 h-4 text-emerald-400" />
          {t.network.pingGridTitle} (TR &amp; Avrupa Bölgeleri)
        </h3>

        {pings.length === 0 ? (
          <div className="text-xs text-slate-400 py-8 text-center">{t.network.sendingPings}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {pings.map((srv) => (
              <div
                key={srv.id}
                className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.07] flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">{srv.game}</div>
                    <div className="text-[11px] text-slate-400">{srv.region}</div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeStyle(srv.quality)}`}>
                    {t.network.quality[srv.quality] || srv.quality}
                  </span>
                </div>

                <div className="flex items-end justify-between">
                  <div className="tabular-nums">
                    <span className="text-2xl font-black text-white">{srv.avgMs !== null ? srv.avgMs : '--'}</span>
                    <span className="text-xs text-slate-400 ml-1">ms</span>
                  </div>
                  <div className="text-right text-[11px] text-slate-400 tabular-nums">
                    <div>
                      {t.network.jitter}: <strong className="text-slate-200">{srv.jitterMs ?? '--'} ms</strong>
                    </div>
                    <div>
                      {t.network.packetLoss}:{' '}
                      <strong className={srv.lossPercent > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                        {srv.lossPercent}%
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
