import React, { useEffect, useState } from 'react';
import {
  Wrench,
  ShieldBan,
  MousePointerClick,
  ImagePlus,
  Stethoscope,
  MonitorSmartphone,
  Play,
  Square,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { LangCode } from '../i18n/translations';

interface ToolboxHubProps {
  lang: LangCode;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type ToolTab = 'adblock' | 'macro' | 'recovery' | 'fixer' | 'remote';

export const ToolboxHub: React.FC<ToolboxHubProps> = ({ onNotify }) => {
  const [subTab, setSubTab] = useState<ToolTab>('adblock');

  // AdBlock
  const [adActive, setAdActive] = useState(false);
  const [blockedDomains, setBlockedDomains] = useState(0);
  const [adBusy, setAdBusy] = useState(false);

  // Macro
  const [macroRunning, setMacroRunning] = useState(false);
  const [macroMode, setMacroMode] = useState<'mouse-left' | 'mouse-right' | 'keyboard'>('mouse-left');
  const [macroCps, setMacroCps] = useState(12);
  const [macroKeys, setMacroKeys] = useState('W, Space');
  const [macroHotkey, setMacroHotkey] = useState(0x77); // F8

  // Recovery
  const [mediaItems, setMediaItems] = useState<
    Array<{ id: string; name: string; path: string; sizeMB: number; ext: string; modifiedAt: string }>
  >([]);
  const [selectedMedia, setSelectedMedia] = useState<Record<string, boolean>>({});
  const [scanningMedia, setScanningMedia] = useState(false);

  // Error Fixer
  const [errors, setErrors] = useState<
    Array<{ time: string; app: string; code: string; summary: string }>
  >([]);
  const [scanningErr, setScanningErr] = useState(false);
  const [repairBusy, setRepairBusy] = useState<string | null>(null);

  // Remote Desktop
  const [remoteId, setRemoteId] = useState('');
  const [remoteBusy, setRemoteBusy] = useState(false);

  useEffect(() => {
    window.behvio.toolbox.getAdBlockStatus().then((s) => {
      setAdActive(s.active);
      setBlockedDomains(s.blockedDomains);
    });
    window.behvio.toolbox.getMacroStatus().then((s) => setMacroRunning(s.running));
  }, []);

  const handleToggleAdBlock = async () => {
    setAdBusy(true);
    try {
      const res = await window.behvio.toolbox.toggleAdBlock(!adActive);
      setAdActive(res.active);
      setBlockedDomains(res.blockedDomains);
      onNotify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setAdBusy(false);
    }
  };

  const handleStartMacro = async () => {
    const res = await window.behvio.toolbox.startMacro({
      mode: macroMode,
      cps: macroCps,
      keys: macroKeys,
      hotkeyVk: macroHotkey,
    });
    setMacroRunning(res.running);
    onNotify(res.message, res.ok ? 'success' : 'error');
  };

  const handleStopMacro = async () => {
    const res = await window.behvio.toolbox.stopMacro();
    setMacroRunning(res.running);
    onNotify(res.message, 'info');
  };

  const handleScanMedia = async () => {
    setScanningMedia(true);
    try {
      const list = await window.behvio.toolbox.scanDeletedMedia();
      setMediaItems(list);
      const sel: Record<string, boolean> = {};
      list.slice(0, 20).forEach((m) => (sel[m.path] = true));
      setSelectedMedia(sel);
      onNotify(`${list.length} kurtarılabilir medya dosyası bulundu.`, 'info');
    } finally {
      setScanningMedia(false);
    }
  };

  const handleRecoverSelected = async () => {
    const paths = Object.entries(selectedMedia)
      .filter(([, v]) => v)
      .map(([k]) => k);
    const res = await window.behvio.toolbox.recoverMedia(paths);
    onNotify(res.message, res.ok ? 'success' : 'error');
  };

  const handleScanErrors = async () => {
    setScanningErr(true);
    try {
      const list = await window.behvio.toolbox.scanErrors();
      setErrors(list);
      onNotify(`${list.length} son uygulama/oyun hatası listelendi.`, 'info');
    } finally {
      setScanningErr(false);
    }
  };

  const handleRepair = async (id: 'vcredist' | 'sfc' | 'network-winsock' | 'shader-temp') => {
    setRepairBusy(id);
    try {
      const res = await window.behvio.toolbox.runRepair(id);
      onNotify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setRepairBusy(null);
    }
  };

  const handleLaunchRemote = async () => {
    setRemoteBusy(true);
    try {
      const res = await window.behvio.toolbox.launchRemote(remoteId);
      onNotify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setRemoteBusy(false);
    }
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/[0.06]">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <Wrench className="w-5 h-5 text-amber-400" />
            Behvio Araç Kutusu (Pro Yardımcılar)
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Reklam Engelleyici, Klavye/Fare Makro, Silinmiş Medya Kurtarma, Hata Çözücü ve AnyDesk tarzı Uzak Masaüstü.
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['adblock', 'Reklam Engelleyici', ShieldBan],
            ['macro', 'Makro Stüdyosu', MousePointerClick],
            ['recovery', 'Dosya Kurtarma', ImagePlus],
            ['fixer', 'Hata Çözücü', Stethoscope],
            ['remote', 'Uzak Masaüstü (AnyDesk)', MonitorSmartphone],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setSubTab(id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black border transition cursor-pointer ${
              subTab === id
                ? 'bg-amber-500/20 border-amber-400/60 text-white'
                : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08]'
            }`}
          >
            <Icon className="w-4 h-4 text-amber-400" />
            {label}
          </button>
        ))}
      </div>

      {/* 1. AdBlock */}
      {subTab === 'adblock' && (
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-black text-white flex items-center gap-2">
                <ShieldBan className="w-5 h-5 text-emerald-400" />
                Sistem Geneli Reklam & İzleyici Engelleyici
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Chrome, Edge, Brave, Opera ve uygulamalardaki reklamları StevenBlack Hosts listesiyle sistem seviyesinde engeller.
              </p>
            </div>
            <button
              onClick={handleToggleAdBlock}
              disabled={adBusy}
              className={`px-6 py-3 rounded-xl text-xs font-black transition cursor-pointer disabled:opacity-50 ${
                adActive
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              {adBusy ? 'İşleniyor...' : adActive ? 'Reklam Engelleyiciyi Kapat' : 'Reklam Engelleyiciyi Aç'}
            </button>
          </div>
          <div className="p-4 rounded-xl bg-black/30 border border-white/[0.08] flex items-center gap-3">
            <CheckCircle2 className={`w-5 h-5 ${adActive ? 'text-emerald-400' : 'text-slate-500'}`} />
            <div className="text-xs text-slate-300">
              Durum: <strong className="text-white">{adActive ? 'AKTİF' : 'KAPALI'}</strong>
              {adActive && ` • ${blockedDomains.toLocaleString('tr-TR')} reklam alan adı engelleniyor`}
            </div>
          </div>
        </div>
      )}

      {/* 2. Macro */}
      {subTab === 'macro' && (
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-black text-white">Klavye & Fare Makro Stüdyosu</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1">Mod</label>
              <select
                value={macroMode}
                onChange={(e) => setMacroMode(e.target.value as 'mouse-left' | 'mouse-right' | 'keyboard')}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#0a0e18] border border-white/10 text-white"
              >
                <option value="mouse-left">Fare Sol Tık (Auto-Clicker)</option>
                <option value="mouse-right">Fare Sağ Tık (Auto-Clicker)</option>
                <option value="keyboard">Klavye Tuş Makrosu</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1">Hız (CPS: {macroCps})</label>
              <input
                type="range"
                min={1}
                max={40}
                value={macroCps}
                onChange={(e) => setMacroCps(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1">Aç/Kapat Kısayol Tuşu</label>
              <select
                value={macroHotkey}
                onChange={(e) => setMacroHotkey(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#0a0e18] border border-white/10 text-white"
              >
                <option value={0x77}>F8</option>
                <option value={0x78}>F9</option>
                <option value={0x79}>F10</option>
              </select>
            </div>
          </div>
          {macroMode === 'keyboard' && (
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                Tuş Dizisi (Virgülle ayır: örn. W, E, R)
              </label>
              <input
                type="text"
                value={macroKeys}
                onChange={(e) => setMacroKeys(e.target.value)}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#0a0e18] border border-white/10 text-white"
              />
            </div>
          )}
          <div className="flex gap-2">
            {!macroRunning ? (
              <button
                onClick={handleStartMacro}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" /> Makro Motorunu Başlat
              </button>
            ) : (
              <button
                onClick={handleStopMacro}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" /> Makroyu Durdur
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3. Recovery */}
      {subTab === 'recovery' && (
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-white">Silinmiş Resim & Video Kurtarma</h2>
              <p className="text-xs text-slate-400">
                Tüm disklerdeki Geri Dönüşüm Kutusu ve sistem artıklarından silinmiş fotoğraf/videoları tarar.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleScanMedia}
                disabled={scanningMedia}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanningMedia ? 'animate-spin' : ''}`} />
                {scanningMedia ? 'Taranıyor...' : 'Diskleri Tara'}
              </button>
              {mediaItems.length > 0 && (
                <button
                  onClick={handleRecoverSelected}
                  className="px-4 py-2 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                >
                  Seçilenleri Kurtar
                </button>
              )}
            </div>
          </div>
          <div className="max-h-72 overflow-y-auto space-y-1.5">
            {mediaItems.map((m) => (
              <label
                key={m.path}
                className="flex items-center justify-between p-2.5 rounded-xl bg-black/30 border border-white/[0.06] text-xs cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedMedia[m.path])}
                    onChange={(e) => setSelectedMedia((s) => ({ ...s, [m.path]: e.target.checked }))}
                    className="accent-cyan-400"
                  />
                  <span className="font-bold text-white truncate">{m.name}</span>
                </div>
                <span className="text-slate-400 shrink-0 ml-2">
                  {m.sizeMB} MB • {m.modifiedAt}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* 4. Error Fixer */}
      {subTab === 'fixer' && (
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-white">Oyun & Sistem Hata Çözücü</h2>
              <p className="text-xs text-slate-400">
                Açılmayan oyunlar ve çökme hataları için eksik VC++, DirectX önbelleği ve Windows dosyalarını onarır.
              </p>
            </div>
            <button
              onClick={handleScanErrors}
              disabled={scanningErr}
              className="px-4 py-2 rounded-xl text-xs font-black bg-white/10 hover:bg-white/15 text-white cursor-pointer"
            >
              {scanningErr ? 'Taranıyor...' : 'Son Hataları Tara'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                ['vcredist', 'Visual C++ 2015-2022 (x64) Kur / Onar'],
                ['shader-temp', 'DirectX Shader & Temp Önbelleği Temizle'],
                ['network-winsock', 'Winsock & Ağ Hatalarını Sıfırla'],
                ['sfc', 'Windows Sistem Dosyalarını Onar (SFC)'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => handleRepair(id)}
                disabled={repairBusy !== null}
                className="p-3 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/30 border border-emerald-400/30 text-left text-xs font-bold text-emerald-200 cursor-pointer disabled:opacity-50"
              >
                {repairBusy === id ? 'Onarılıyor...' : label}
              </button>
            ))}
          </div>
          {errors.length > 0 && (
            <div className="max-h-56 overflow-y-auto space-y-1.5 pt-2">
              {errors.map((e, i) => (
                <div key={i} className="p-2.5 rounded-xl bg-black/30 border border-rose-500/20 text-[11px]">
                  <div className="font-bold text-rose-300">
                    {e.time} • {e.app} ({e.code})
                  </div>
                  <div className="text-slate-400 truncate">{e.summary}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. Remote Desktop (RustDesk) */}
      {subTab === 'remote' && (
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-black text-white">AnyDesk Tarzı Uzak Masaüstü (RustDesk Açık Kaynak)</h2>
          <p className="text-xs text-slate-400">
            Açık kaynaklı RustDesk motorunu doğrudan Behvio içinden başlatarak ID/şifre ile başka bir PC&apos;ye bağlanabilir veya kendi PC&apos;ne erişim verebilirsin.
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={remoteId}
              onChange={(e) => setRemoteId(e.target.value)}
              placeholder="Bağlanılacak ID (boş bırakırsan kendi ID/Şifren açılır)"
              className="flex-1 min-w-[240px] px-4 py-2.5 rounded-xl text-xs bg-[#0a0e18] border border-white/10 text-white"
            />
            <button
              onClick={handleLaunchRemote}
              disabled={remoteBusy}
              className="px-6 py-2.5 rounded-xl text-xs font-black bg-violet-600 hover:bg-violet-500 text-white cursor-pointer disabled:opacity-50"
            >
              {remoteBusy ? 'Başlatılıyor...' : remoteId.trim() ? 'ID ile Bağlan' : 'Uzak Masaüstünü Başlat'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
