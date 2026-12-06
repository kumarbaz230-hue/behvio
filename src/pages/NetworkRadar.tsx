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
  Globe2,
  Route,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { NetworkStatusReport, RouteOptimizeResult, ServerPingResult } from '../types/behvio';
import { LangCode, TranslationDict, tx } from '../i18n/translations';
import { pageCache } from '../utils/pageCache';

interface NetworkRadarProps {
  t: TranslationDict;
  lang: LangCode;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const COUNTRY_OPTIONS: Array<{
  id: string;
  flag: string;
  label: Record<LangCode, string>;
}> = [
  {
    id: 'tr-ist',
    flag: '🇹🇷',
    label: {
      tr: 'Türkiye — İstanbul',
      en: 'Turkey — Istanbul',
      de: 'Türkei — Istanbul',
      es: 'Turquía — Estambul',
      ru: 'Турция — Стамбул',
    },
  },
  {
    id: 'fr-par',
    flag: '🇫🇷',
    label: {
      tr: 'Fransa — Paris',
      en: 'France — Paris',
      de: 'Frankreich — Paris',
      es: 'Francia — París',
      ru: 'Франция — Париж',
    },
  },
  {
    id: 'de-fra',
    flag: '🇩🇪',
    label: {
      tr: 'Almanya — Frankfurt',
      en: 'Germany — Frankfurt',
      de: 'Deutschland — Frankfurt',
      es: 'Alemania — Fráncfort',
      ru: 'Германия — Франкфурт',
    },
  },
  {
    id: 'nl-ams',
    flag: '🇮🇪',
    label: {
      tr: 'İrlanda — Batı EU',
      en: 'Ireland — West EU',
      de: 'Irland — West-EU',
      es: 'Irlanda — Oeste EU',
      ru: 'Ирландия — Зап. Европа',
    },
  },
  {
    id: 'gb-lon',
    flag: '🇬🇧',
    label: {
      tr: 'İngiltere — Londra',
      en: 'United Kingdom — London',
      de: 'Großbritannien — London',
      es: 'Reino Unido — Londres',
      ru: 'Великобритания — Лондон',
    },
  },
  {
    id: 'pl-waw',
    flag: '🇨🇭',
    label: {
      tr: 'İsviçre — Zürih',
      en: 'Switzerland — Zurich',
      de: 'Schweiz — Zürich',
      es: 'Suiza — Zúrich',
      ru: 'Швейцария — Цюрих',
    },
  },
  {
    id: 'at-vie',
    flag: '🇦🇹',
    label: {
      tr: 'Avusturya — Viyana',
      en: 'Austria — Vienna',
      de: 'Österreich — Wien',
      es: 'Austria — Viena',
      ru: 'Австрия — Вена',
    },
  },
  {
    id: 'se-sto',
    flag: '🇸🇪',
    label: {
      tr: 'İsveç — Stokholm',
      en: 'Sweden — Stockholm',
      de: 'Schweden — Stockholm',
      es: 'Suecia — Estocolmo',
      ru: 'Швеция — Стокгольм',
    },
  },
  {
    id: 'bh-me',
    flag: '🇮🇹',
    label: {
      tr: 'İtalya — Milano',
      en: 'Italy — Milan',
      de: 'Italien — Mailand',
      es: 'Italia — Milán',
      ru: 'Италия — Милан',
    },
  },
  {
    id: 'us-nyc',
    flag: '🇺🇸',
    label: {
      tr: 'ABD — Doğu (Virginia / NY)',
      en: 'USA — East (Virginia / NY)',
      de: 'USA — Ost (Virginia / NY)',
      es: 'EE. UU. — Este (Virginia / NY)',
      ru: 'США — Восток (Вирджиния / NY)',
    },
  },
  {
    id: 'sa-ruh',
    flag: '🇸🇦',
    label: {
      tr: 'Suudi Arabistan — Riyad',
      en: 'Saudi Arabia — Riyadh',
      de: 'Saudi-Arabien — Riad',
      es: 'Arabia Saudita — Riad',
      ru: 'Саудовская Аравия — Эр-Рияд',
    },
  },
  {
    id: 'in-bom',
    flag: '🇮🇳',
    label: {
      tr: 'Hindistan — Mumbai',
      en: 'India — Mumbai',
      de: 'Indien — Mumbai',
      es: 'India — Bombay',
      ru: 'Индия — Мумбаи',
    },
  },
  {
    id: 'za-cpt',
    flag: '🇿🇦',
    label: {
      tr: 'Güney Afrika — Cape Town',
      en: 'South Africa — Cape Town',
      de: 'Südafrika — Kapstadt',
      es: 'Sudáfrica — Ciudad del Cabo',
      ru: 'ЮАР — Кейптаун',
    },
  },
  {
    id: 'jp-tyo',
    flag: '🇯🇵',
    label: {
      tr: 'Japonya — Tokyo',
      en: 'Japan — Tokyo',
      de: 'Japan — Tokio',
      es: 'Japón — Tokio',
      ru: 'Япония — Токио',
    },
  },
];

export const NetworkRadar: React.FC<NetworkRadarProps> = ({ t, lang, onNotify }) => {
  const [pings, setPings] = useState<ServerPingResult[]>(() => pageCache.networkPings || []);
  const [status, setStatus] = useState<NetworkStatusReport | null>(() => pageCache.networkStatus);
  const [testing, setTesting] = useState(false);
  const [togglingDpi, setTogglingDpi] = useState(false);
  const [dpiMode, setDpiMode] = useState<'mode1' | 'mode2' | 'mode3'>('mode1');

  const [selectedRegion, setSelectedRegion] = useState<string>(
    () => pageCache.networkStatus?.activeRouteRegionId || 'fr-par'
  );
  const [useBackbone, setUseBackbone] = useState<boolean>(true);
  const [vpnMode, setVpnMode] = useState<'warp-scan' | 'country-cfon' | 'custom-wg'>('warp-scan');
  const [customWgPath, setCustomWgPath] = useState<string | null>(
    () => pageCache.networkStatus?.customWgPath || null
  );
  const [optimizingRoute, setOptimizingRoute] = useState<boolean>(false);
  const [routeResult, setRouteResult] = useState<RouteOptimizeResult | null>(null);

  const runFullTest = async () => {
    setTesting(true);
    try {
      const [pingRes, statusRes] = await Promise.all([
        window.behvio.network.pingServers(),
        window.behvio.network.getStatus(),
      ]);
      pageCache.networkPings = pingRes;
      pageCache.networkStatus = statusRes;
      setPings(pingRes);
      setStatus(statusRes);
      if (statusRes.activeRouteRegionId) {
        setSelectedRegion(statusRes.activeRouteRegionId);
      }
      if (statusRes.warpConnected) {
        setUseBackbone(true);
      }
    } finally {
      setTesting(false);
    }
  };

  useEffect(() => {
    if (!pageCache.networkPings || !pageCache.networkStatus) {
      runFullTest();
    }
  }, []);

  const handleToggleDpi = async (forceEnable = false) => {
    setTogglingDpi(true);
    try {
      const isCurrentlyActive = Boolean(status?.dpiActive);
      const res =
        isCurrentlyActive && !forceEnable
          ? await window.behvio.network.disableDpiBypass(status?.interfaceAlias || '')
          : await window.behvio.network.enableDpiBypass(status?.interfaceAlias || '', dpiMode);
      onNotify(res.message, res.ok ? 'success' : 'error');
      const refreshed = await window.behvio.network.getStatus();
      setStatus(refreshed);
    } finally {
      setTogglingDpi(false);
    }
  };

  const handlePickWgConf = async () => {
    const res = await window.behvio.network.pickWgConf();
    if (res.ok && res.path) {
      setCustomWgPath(res.path);
      setVpnMode('custom-wg');
      onNotify(`WireGuard profili seçildi: ${res.name}`, 'info');
    }
  };

  const handleOptimizeRoute = async () => {
    if (vpnMode === 'custom-wg' && !customWgPath) {
      onNotify('Önce bir WireGuard (.conf) profili seçmelisin.', 'error');
      return;
    }
    setOptimizingRoute(true);
    try {
      const res = await window.behvio.network.optimizeRoute(
        selectedRegion,
        status?.interfaceAlias || '',
        useBackbone,
        vpnMode,
        customWgPath
      );
      setRouteResult(res);
      onNotify(res.message, res.ok ? 'success' : 'error');
      const [pingRes, refreshed] = await Promise.all([
        window.behvio.network.pingServers(),
        window.behvio.network.getStatus(),
      ]);
      setPings(pingRes);
      setStatus(refreshed);
    } finally {
      setOptimizingRoute(false);
    }
  };

  const handleResetRoute = async () => {
    setOptimizingRoute(true);
    try {
      const res = await window.behvio.network.resetRoute(status?.interfaceAlias || '');
      setRouteResult(null);
      onNotify(res.message, res.ok ? 'info' : 'error');
      const [pingRes, refreshed] = await Promise.all([
        window.behvio.network.pingServers(),
        window.behvio.network.getStatus(),
      ]);
      setPings(pingRes);
      setStatus(refreshed);
    } finally {
      setOptimizingRoute(false);
    }
  };

  const handleFlushDns = async () => {
    const res = await window.behvio.network.flushDns();
    onNotify(res.message, res.ok ? 'success' : 'error');
  };

  const badgeStyle = (quality: ServerPingResult['quality']) => {
    if (quality === 'Mükemmel') return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
    if (quality === 'İyi') return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30';
    if (quality === 'Orta') return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
    return 'bg-rose-500/20 text-rose-300 border-rose-500/30';
  };

  const dpiActive = Boolean(status?.dpiActive);
  const routeActive = Boolean(status?.activeRouteRegionId || status?.stabilizerActive);
  const selectedPingObj = pings.find((p) => p.id === selectedRegion);

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <Wifi className="w-5 h-5 text-cyan-400" />
            {t.network.title}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {tx(lang, {
              tr: 'Ülke / Bölge Rota Optimizasyonu, Behvio NetShield ve 10 bölgeli canlı gecikme radarı',
              en: 'Country / Region Route Optimizer, Behvio NetShield, and 10-region live latency radar',
              de: 'Länder-Routenoptimierer, Behvio NetShield und Live-Ping-Radar für 10 Regionen',
              es: 'Optimizador de Ruta por País, Behvio NetShield y radar de latencia en 10 regiones',
              ru: 'Оптимизация маршрута по странам, Behvio NetShield и живой радар пинга в 10 регионах',
            })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleFlushDns}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 border border-white/[0.08] transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 text-amber-400" />
            <span>
              {tx(lang, {
                tr: 'Ağ Önbelleğini Temizle',
                en: 'Flush Network Cache',
                de: 'Netzwerk-Cache leeren',
                es: 'Limpiar Caché de Red',
                ru: 'Очистить кэш сети',
              })}
            </span>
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

      {/* HERO CARD: Country / Server Region Route & Ping Optimizer */}
      <div className="glass-card-glow rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Route className="w-5 h-5 text-cyan-400" />
              <h2 className="text-base font-black text-white">
                {tx(lang, {
                  tr: 'Ülke & Bölge Rota Optimizasyonu (Düşük MS & Sıfır Jitter)',
                  en: 'Country & Region Route Optimizer (Low MS & Zero Jitter)',
                  de: 'Länder- & Regionen-Routenoptimierer (Niedriger Ping & Null Jitter)',
                  es: 'Optimizador de Ruta por País y Región (Bajo MS y Cero Jitter)',
                  ru: 'Оптимизатор маршрута по странам (Низкий пинг и стабильность)',
                })}
              </h2>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
              {tx(lang, {
                tr: 'Bağlandığın ülkeyi seç (ör. Fransa - Paris, Almanya - Frankfurt, İngiltere - Londra). Behvio o bölgeye en hızlı Avrupa/Global IXP ağ geçidini bulur, DSCP 46 gerçek zamanlı paket önceliği verir ve bozuk ISS rotalarında (300-400ms) Omurga Tüneli ile doğrudan fiber hatta geçirir.',
                en: 'Select your target country (e.g. France - Paris, Germany - Frankfurt, UK - London). Behvio locks onto the fastest IXP Anycast gateway, applies DSCP 46 real-time packet priority, and optionally activates Backbone Tunneling to fix broken 300-400ms ISP routes.',
                de: 'Wähle dein Zielland (z. B. Paris, Frankfurt, London). Behvio wählt das schnellste IXP-Gateway, setzt DSCP-46-Paketpriorität und umgeht fehlerhafte 300-400ms ISP-Routen per Backbone-Tunnel.',
                es: 'Elige el país de destino (ej. París, Fráncfort, Londres). Behvio selecciona la pasarela IXP más rápida, aplica prioridad DSCP 46 y corrige rutas ISP rotas de 300-400ms mediante túnel troncal.',
                ru: 'Выберите целевую страну (Париж, Франкфурт, Лондон и др.). Behvio подбирает быстрый IXP-шлюз, включает приоритет пакетов DSCP 46 и исправляет проблемные маршруты провайдера (300-400 мс) через магистральный туннель.',
              })}
            </p>
          </div>

          <span
            className={`text-[11px] font-black px-3 py-1 rounded-full border ${
              status?.warpConnected
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : routeActive
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                : 'bg-white/[0.06] text-slate-400 border-white/10'
            }`}
          >
            {status?.warpConnected
              ? `BehvioVPN TUN AKTİF${status.vpnCountry ? ` (${status.vpnCountry})` : ''}`
              : routeActive
              ? tx(lang, {
                  tr: 'ROTA OPTİMİZE EDİLDİ',
                  en: 'ROUTE OPTIMIZED',
                  de: 'ROUTE OPTIMIERT',
                  es: 'RUTA OPTIMIZADA',
                  ru: 'МАРШРУТ АКТИВЕН',
                })
              : tx(lang, {
                  tr: 'VARSAYILAN ROTA',
                  en: 'DEFAULT ROUTE',
                  de: 'STANDARDROUTE',
                  es: 'RUTA ESTÁNDAR',
                  ru: 'СТАНДАРТНЫЙ',
                })}
          </span>
        </div>

        {/* Country Selector Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {COUNTRY_OPTIONS.map((c) => {
            const isSel = selectedRegion === c.id;
            const livePing = pings.find((p) => p.id === c.id);
            return (
              <button
                key={c.id}
                onClick={() => setSelectedRegion(c.id)}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-1 ${
                  isSel
                    ? 'bg-cyan-500/20 border-cyan-400/60 text-white shadow-md shadow-cyan-500/10'
                    : 'bg-black/30 hover:bg-white/[0.06] border-white/[0.08] text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm">{c.flag}</span>
                  <span className="text-[11px] font-black tabular-nums text-cyan-300">
                    {livePing?.avgMs != null ? `${livePing.avgMs} ms` : '--'}
                  </span>
                </div>
                <div className="text-[11px] font-bold truncate">{c.label[lang]}</div>
              </button>
            );
          })}
        </div>

        {/* Headless VPN Tunnel Mode Selector */}
        <div className="bg-black/30 border border-white/[0.08] rounded-xl p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
              BehvioVPN Tünel Modu (Harici Pencere Açılmaz)
            </span>
            <button
              onClick={handlePickWgConf}
              className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 cursor-pointer"
            >
              {customWgPath
                ? `Profil: ${customWgPath.split(/[\\/]/).pop()}`
                : 'WireGuard (.conf) İçe Aktar'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              onClick={() => setVpnMode('warp-scan')}
              className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                vpnMode === 'warp-scan'
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-white'
                  : 'bg-white/[0.03] border-white/[0.07] text-slate-300 hover:bg-white/[0.06]'
              }`}
            >
              <div className="text-xs font-bold">WARP Omurgası (--scan)</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                En düşük pingli Cloudflare Anycast WireGuard çıkışını tarar; bozuk ISS rotalarını aşar.
              </div>
            </button>
            <button
              onClick={() => setVpnMode('country-cfon')}
              className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                vpnMode === 'country-cfon'
                  ? 'bg-violet-500/20 border-violet-400/60 text-white'
                  : 'bg-white/[0.03] border-white/[0.07] text-slate-300 hover:bg-white/[0.06]'
              }`}
            >
              <div className="text-xs font-bold">Ülke Çıkışlı VPN (Psiphon)</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Seçili ülkeden gerçek çıkış IP’si verir (bölge kilidi / sansür aşımı). Not: Aktarma ping ekleyebilir.
              </div>
            </button>
            <button
              onClick={() => setVpnMode('custom-wg')}
              className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                vpnMode === 'custom-wg'
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-white'
                  : 'bg-white/[0.03] border-white/[0.07] text-slate-300 hover:bg-white/[0.06]'
              }`}
            >
              <div className="text-xs font-bold">Özel WireGuard (.conf)</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Seçtiğin .conf sunucusuna BehvioVPN TUN ile direkt bağlanır; düşük pingli özel sunucular için idealdir.
              </div>
            </button>
          </div>
        </div>

        {/* Controls + Backbone Toggle + Before/After Telemetry */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/[0.08]">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={useBackbone}
              onChange={(e) => setUseBackbone(e.target.checked)}
              className="w-4 h-4 accent-cyan-400 rounded cursor-pointer"
            />
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5 text-violet-400" />
                {tx(lang, {
                  tr: 'Behvio NIC Donanım Gecikme Kilidi (EEE / Interrupt Mod. / RSC Kapalı)',
                  en: 'Behvio NIC Hardware Latency Lock (Disable EEE / Interrupt Mod / RSC)',
                  de: 'Behvio NIC-Hardware-Latenzsperre (EEE / Interrupt Mod / RSC Aus)',
                  es: 'Bloqueo de Latencia NIC Behvio (Desactivar EEE / RSC / Interrupción)',
                  ru: 'Аппаратная оптимизация NIC Behvio (Откл. EEE / RSC / прерывания)',
                })}
              </div>
              <div className="text-[11px] text-slate-400">
                {tx(lang, {
                  tr: 'Harici program açmadan tamamen Behvio içinde ağ kartı enerji tasarrufunu ve paket bekletmeyi kapatır.',
                  en: 'Runs 100% natively inside Behvio with zero third-party popups — disables NIC power saving & packet coalescing.',
                  de: 'Läuft 100 % nativ in Behvio ohne externe Programme — deaktiviert Stromsparmodus und Paketpufferung.',
                  es: 'Se ejecuta 100 % dentro de Behvio sin programas externos — elimina el ahorro de energía y buffer de red.',
                  ru: 'Работает полностью внутри Behvio без сторонних окон — отключает энергосбережение и задержку пакетов NIC.',
                })}
              </div>
            </div>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            {routeResult && routeResult.ok && (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs font-bold text-emerald-200 flex items-center gap-2 tabular-nums">
                <span>{routeResult.beforeMs ?? '--'} ms</span>
                <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-white font-black">{routeResult.afterMs ?? '--'} ms</span>
              </div>
            )}

            {routeActive && (
              <button
                onClick={handleResetRoute}
                disabled={optimizingRoute}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 border border-white/10 transition cursor-pointer disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5 text-rose-300" />
                <span>
                  {tx(lang, {
                    tr: 'Rotayı Sıfırla',
                    en: 'Reset Route',
                    de: 'Route zurücksetzen',
                    es: 'Restablecer Ruta',
                    ru: 'Сбросить маршрут',
                  })}
                </span>
              </button>
            )}

            <button
              onClick={handleOptimizeRoute}
              disabled={optimizingRoute}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-cyan-600 to-violet-600 hover:from-cyan-500 hover:to-violet-500 text-white shadow-lg shadow-cyan-600/25 transition cursor-pointer disabled:opacity-50"
            >
              <Zap className="w-4 h-4 fill-current" />
              <span>
                {optimizingRoute
                  ? tx(lang, {
                      tr: 'Rota Optimize Ediliyor...',
                      en: 'Optimizing Route...',
                      de: 'Route wird optimiert...',
                      es: 'Optimizando Ruta...',
                      ru: 'Оптимизация маршрута...',
                    })
                  : tx(lang, {
                      tr: `Seçili Bölgeyi Sabitle (${selectedPingObj?.avgMs ?? '--'} ms)`,
                      en: `Optimize Selected Region (${selectedPingObj?.avgMs ?? '--'} ms)`,
                      de: `Ausgewählte Region optimieren (${selectedPingObj?.avgMs ?? '--'} ms)`,
                      es: `Optimizar Región Elegida (${selectedPingObj?.avgMs ?? '--'} ms)`,
                      ru: `Оптимизировать регион (${selectedPingObj?.avgMs ?? '--'} ms)`,
                    })}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Adapter Guard + Behvio NetShield */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 glass-card rounded-2xl p-5 space-y-3">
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
        </div>

        {/* Behvio NetShield */}
        <div className="lg:col-span-7 glass-card rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                {dpiActive ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                ) : (
                  <ShieldOff className="w-5 h-5 text-violet-400" />
                )}
                <h3 className="text-base font-black text-white">
                  {tx(lang, {
                    tr: 'Behvio NetShield — Tek Tıkla Filtresiz İnternet',
                    en: 'Behvio NetShield — 1-Click Unfiltered Internet',
                    de: 'Behvio NetShield — Ungefiltertes Internet mit 1 Klick',
                    es: 'Behvio NetShield — Internet Sin Filtros en 1 Clic',
                    ru: 'Behvio NetShield — Интернет без ограничений в 1 клик',
                  })}
                </h3>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed max-w-xl">
                {tx(lang, {
                  tr: 'VPN kullanmadan ve oyun pingini yükseltmeden internet kısıtlamalarını ve paket filtrelerini aşar.',
                  en: 'Bypasses ISP packet restrictions without a VPN and with zero extra latency in games.',
                  de: 'Umgeht Netzwerksperren ohne VPN und ohne zusätzlichen Ping in Spielen.',
                  es: 'Evita bloqueos de red sin usar VPN y sin añadir latencia extra en tus partidas.',
                  ru: 'Обходит сетевые блокировки без VPN и без увеличения пинга в играх.',
                })}
              </p>
            </div>
            <span
              className={`text-[11px] font-black px-3 py-1 rounded-full border ${
                dpiActive
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-white/[0.06] text-slate-400 border-white/10'
              }`}
            >
              {dpiActive
                ? tx(lang, {
                    tr: 'AKTİF • FİLTRESİZ',
                    en: 'ACTIVE • UNFILTERED',
                    de: 'AKTIV • OFFEN',
                    es: 'ACTIVO • LIBRE',
                    ru: 'АКТИВЕН',
                  })
                : tx(lang, {
                    tr: 'KAPALI',
                    en: 'OFF',
                    de: 'AUS',
                    es: 'APAGADO',
                    ru: 'ВЫКЛ',
                  })}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['mode1', 'Mod 1: Standart (-5 + DNS)'],
                ['mode2', 'Mod 2: Katı ISS (-5 + TTL 3)'],
                ['mode3', 'Mod 3: Alternatif (-9 + DNS)'],
              ] as const
            ).map(([mId, mLbl]) => (
              <button
                key={mId}
                onClick={() => setDpiMode(mId)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  dpiMode === mId
                    ? 'bg-violet-500/25 border-violet-400/60 text-white'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
                }`}
              >
                {mLbl}
              </button>
            ))}
            {dpiActive && (
              <button
                onClick={() => handleToggleDpi(true)}
                disabled={togglingDpi}
                className="px-2.5 py-1 rounded-lg text-[11px] font-black bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-200 cursor-pointer"
              >
                Seçili Modla Yenile
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-[11px] text-slate-400">
              {dpiActive
                ? tx(lang, {
                    tr: 'Behvio NetShield şu an arka planda çalışıyor.',
                    en: 'Behvio NetShield is currently running in the background.',
                    de: 'Behvio NetShield läuft aktuell im Hintergrund.',
                    es: 'Behvio NetShield está activo en segundo plano.',
                    ru: 'Behvio NetShield сейчас работает в фоновом режиме.',
                  })
                : tx(lang, {
                    tr: 'İlk aktivasyonda yönetici (UAC) onayı istenir.',
                    en: 'Administrator (UAC) confirmation is requested on activation.',
                    de: 'Beim Aktivieren wird eine Administrator-Bestätigung (UAC) angefordert.',
                    es: 'Se solicitará confirmación de administrador (UAC) al activar.',
                    ru: 'При включении потребуется подтверждение администратора (UAC).',
                  })}
            </div>
            <button
              onClick={() => handleToggleDpi()}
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
                  ? '...'
                  : dpiActive
                  ? tx(lang, {
                      tr: 'Filtresiz Modu Kapat',
                      en: 'Disable NetShield',
                      de: 'NetShield ausschalten',
                      es: 'Desactivar NetShield',
                      ru: 'Выключить NetShield',
                    })
                  : tx(lang, {
                      tr: 'Tek Tıkla Filtresiz Yap',
                      en: 'Enable NetShield',
                      de: 'NetShield einschalten',
                      es: 'Activar NetShield',
                      ru: 'Включить NetShield',
                    })}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Multi-Country Ping Grid */}
      <div className="glass-card rounded-2xl p-5">
        <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
          <Activity className="w-4 h-4 text-emerald-400" />
          {t.network.pingGridTitle}
        </h3>

        {pings.length === 0 ? (
          <div className="text-xs text-slate-400 py-8 text-center">{t.network.sendingPings}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
            {pings.map((srv) => {
              const countryMeta = COUNTRY_OPTIONS.find((c) => c.id === srv.id);
              return (
                <div
                  key={srv.id}
                  onClick={() => setSelectedRegion(srv.id)}
                  className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 cursor-pointer transition ${
                    selectedRegion === srv.id
                      ? 'bg-cyan-500/12 border-cyan-400/45'
                      : 'bg-white/[0.03] border-white/[0.07] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {countryMeta ? `${countryMeta.flag} ${countryMeta.label[lang]}` : srv.region}
                      </div>
                    </div>
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border shrink-0 ${badgeStyle(srv.quality)}`}>
                      {t.network.quality[srv.quality] || srv.quality}
                    </span>
                  </div>

                  <div className="flex items-end justify-between">
                    <div className="tabular-nums">
                      <span className="text-2xl font-black text-white">{srv.avgMs !== null ? srv.avgMs : '--'}</span>
                      <span className="text-xs text-slate-400 ml-1">ms</span>
                    </div>
                    <div className="text-right text-[10px] text-slate-400 tabular-nums">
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
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
