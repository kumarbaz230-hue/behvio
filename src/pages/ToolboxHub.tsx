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
import { BehvioRemotePanel } from '../components/BehvioRemotePanel';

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
  const [macroMode, setMacroMode] = useState<'mouse-left' | 'mouse-right' | 'keyboard' | 'sequence'>('sequence');
  const [macroCps, setMacroCps] = useState(12);
  const [macroKeys, setMacroKeys] = useState('W, Space');
  const [macroHotkey, setMacroHotkey] = useState(0x77); // F8
  const [macroRepeat, setMacroRepeat] = useState(0); // 0 = infinite toggle
  const [macroSteps, setMacroSteps] = useState<
    Array<{ type: 'key' | 'mouse-left' | 'mouse-right' | 'delay'; value: string | number }>
  >([
    { type: 'mouse-left', value: '' },
    { type: 'delay', value: 45 },
    { type: 'key', value: 'R' },
    { type: 'delay', value: 120 },
  ]);

  // Recovery
  const [mediaItems, setMediaItems] = useState<
    Array<{ id: string; name: string; path: string; sizeMB: number; ext: string; modifiedAt: string }>
  >([]);
  const [selectedMedia, setSelectedMedia] = useState<Record<string, boolean>>({});
  const [scanningMedia, setScanningMedia] = useState(false);

  // Error Fixer
  const [errors, setErrors] = useState<
    Array<{
      time: string;
      app: string;
      code: string;
      summary: string;
      suggestedFix?: 'vcredist' | 'sfc' | 'network-winsock' | 'shader-temp';
      fixLabel?: string;
    }>
  >([]);
  const [scanningErr, setScanningErr] = useState(false);
  const [repairBusy, setRepairBusy] = useState<string | null>(null);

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
      repeatCount: macroRepeat,
      steps: macroSteps,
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

  const handleRepairAll = async () => {
    setRepairBusy('ALL');
    try {
      const uniqueFixes = Array.from(
        new Set(errors.map((e) => e.suggestedFix || 'shader-temp'))
      ) as Array<'vcredist' | 'sfc' | 'network-winsock' | 'shader-temp'>;
      const toRun: Array<'vcredist' | 'sfc' | 'network-winsock' | 'shader-temp'> =
        uniqueFixes.length > 0 ? uniqueFixes : ['shader-temp', 'vcredist', 'network-winsock'];
      for (const fix of toRun) {
        const res = await window.behvio.toolbox.runRepair(fix);
        onNotify(res.message, res.ok ? 'success' : 'error');
      }
    } finally {
      setRepairBusy(null);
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
            Reklam Engelleyici, Klavye/Fare Makro, Silinmiş Medya Kurtarma, Hata Çözücü ve Behvio Uzaktan Bağlantı.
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
            ['remote', 'Behvio Uzaktan Bağlantı', MonitorSmartphone],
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

      {/* 2. Pro Macro Studio */}
      {subTab === 'macro' && (
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-white">Pro Klavye & Fare Makro Stüdyosu</h2>
              <p className="text-xs text-slate-400">
                Adım adım özel tuş/tıklama/bekleme zinciri kur, tekrar sayısını seç ve oyun içinde kısayolla tetikle.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => {
                  setMacroMode('sequence');
                  setMacroSteps([
                    { type: 'mouse-left', value: '' },
                    { type: 'delay', value: 35 },
                    { type: 'mouse-left', value: '' },
                    { type: 'delay', value: 60 },
                  ]);
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 cursor-pointer"
              >
                Hızlı Çift Tık
              </button>
              <button
                onClick={() => {
                  setMacroMode('sequence');
                  setMacroSteps([
                    { type: 'key', value: 'SPACE' },
                    { type: 'delay', value: 80 },
                    { type: 'key', value: 'E' },
                    { type: 'delay', value: 120 },
                  ]);
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 cursor-pointer"
              >
                Oto-Zıpla + E
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1">Makro Modu</label>
              <select
                value={macroMode}
                onChange={(e) =>
                  setMacroMode(e.target.value as 'mouse-left' | 'mouse-right' | 'keyboard' | 'sequence')
                }
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#0a0e18] border border-white/10 text-white"
              >
                <option value="sequence">Özel Adım Zinciri (Combo Makro)</option>
                <option value="mouse-left">Fare Sol Tık (Auto-Clicker)</option>
                <option value="mouse-right">Fare Sağ Tık (Auto-Clicker)</option>
                <option value="keyboard">Basit Klavye Tuş Tekrarı</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                Tekrar Sayısı (0 = Sürekli Döngü)
              </label>
              <input
                type="number"
                min={0}
                max={999}
                value={macroRepeat}
                onChange={(e) => setMacroRepeat(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#0a0e18] border border-white/10 text-white"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1">Aç/Kapat Kısayol Tuşu</label>
              <select
                value={macroHotkey}
                onChange={(e) => setMacroHotkey(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl text-xs bg-[#0a0e18] border border-white/10 text-white"
              >
                <option value={0x75}>F6</option>
                <option value={0x76}>F7</option>
                <option value={0x77}>F8</option>
                <option value={0x78}>F9</option>
                <option value={0x79}>F10</option>
              </select>
            </div>
          </div>

          {macroMode === 'sequence' ? (
            <div className="space-y-3 bg-black/30 border border-white/[0.08] rounded-xl p-4">
              {/* Visual Interactive Keyboard & Mouse Picker */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pb-2 border-b border-white/[0.07]">
                <div className="lg:col-span-2 space-y-1.5">
                  <div className="text-[11px] font-bold text-cyan-300">Görsel Klavye (Tıklayarak Makroya Ekle)</div>
                  {[
                    ['ESC', '1', '2', '3', '4', '5', '6', 'F1', 'F2', 'F3'],
                    ['TAB', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O'],
                    ['SHIFT', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'ENTER'],
                    ['CTRL', 'ALT', 'Z', 'X', 'C', 'V', 'B', 'N', 'SPACE'],
                  ].map((row, rIdx) => (
                    <div key={rIdx} className="flex flex-wrap gap-1">
                      {row.map((k) => (
                        <button
                          key={k}
                          onClick={() =>
                            setMacroSteps((s) => [...s, { type: 'key', value: k }, { type: 'delay', value: 40 }])
                          }
                          className="px-2 py-1 rounded-md text-[10px] font-black bg-white/[0.06] hover:bg-cyan-500/30 border border-white/10 text-slate-200 cursor-pointer"
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-violet-300">Görsel Fare (Tıklayarak Ekle)</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() =>
                        setMacroSteps((s) => [...s, { type: 'mouse-left', value: '' }, { type: 'delay', value: 35 }])
                      }
                      className="p-2.5 rounded-xl text-[11px] font-black bg-violet-500/20 hover:bg-violet-500/35 border border-violet-400/40 text-violet-100 cursor-pointer"
                    >
                      Sol Tık
                    </button>
                    <button
                      onClick={() =>
                        setMacroSteps((s) => [...s, { type: 'mouse-right', value: '' }, { type: 'delay', value: 35 }])
                      }
                      className="p-2.5 rounded-xl text-[11px] font-black bg-violet-500/20 hover:bg-violet-500/35 border border-violet-400/40 text-violet-100 cursor-pointer"
                    >
                      Sağ Tık
                    </button>
                    <button
                      onClick={() => setMacroSteps((s) => [...s, { type: 'delay', value: 50 }])}
                      className="col-span-2 p-2 rounded-xl text-[11px] font-bold bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/35 text-amber-200 cursor-pointer"
                    >
                      + Bekleme Ekle (50 ms)
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-300">Makro Adımları ({macroSteps.length})</span>
                <button
                  onClick={() => setMacroSteps([])}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-500/15 border border-rose-400/30 text-rose-200 cursor-pointer"
                >
                  Listeyi Temizle
                </button>
              </div>

              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {macroSteps.map((st, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white/[0.04] border border-white/[0.06] text-xs"
                  >
                    <span className="text-slate-400 font-mono w-6">#{idx + 1}</span>
                    <span className="font-bold text-white flex-1">
                      {st.type === 'mouse-left'
                        ? 'Fare Sol Tık'
                        : st.type === 'mouse-right'
                        ? 'Fare Sağ Tık'
                        : st.type === 'delay'
                        ? 'Bekle (ms)'
                        : 'Tuşa Bas'}
                    </span>
                    {(st.type === 'key' || st.type === 'delay') && (
                      <input
                        type={st.type === 'delay' ? 'number' : 'text'}
                        value={st.value}
                        onChange={(e) => {
                          const val = st.type === 'delay' ? Number(e.target.value) : e.target.value;
                          setMacroSteps((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, value: val } : item))
                          );
                        }}
                        className="w-24 px-2 py-1 rounded bg-[#0a0e18] border border-white/10 text-white text-xs"
                      />
                    )}
                    <button
                      onClick={() => setMacroSteps((prev) => prev.filter((_, i) => i !== idx))}
                      className="px-2 py-1 rounded text-[11px] font-bold text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                    >
                      Sil
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleScanErrors}
                disabled={scanningErr}
                className="px-4 py-2 rounded-xl text-xs font-black bg-white/10 hover:bg-white/15 text-white cursor-pointer"
              >
                {scanningErr ? 'Taranıyor...' : 'Son Hataları Tara'}
              </button>
              <button
                onClick={handleRepairAll}
                disabled={repairBusy !== null}
                className="px-4 py-2 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer disabled:opacity-50"
              >
                {repairBusy === 'ALL' ? 'Tüm Hatalar Onarılıyor...' : 'Tüm Hataları Otomatik Onar'}
              </button>
            </div>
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
            <div className="max-h-60 overflow-y-auto space-y-1.5 pt-2">
              {errors.map((e, i) => (
                <div
                  key={i}
                  className="p-2.5 rounded-xl bg-black/30 border border-rose-500/20 text-[11px] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-rose-300">
                      {e.time} • {e.app} ({e.code})
                    </div>
                    <div className="text-slate-400 truncate">{e.summary}</div>
                  </div>
                  <button
                    onClick={() => handleRepair(e.suggestedFix || 'sfc')}
                    disabled={repairBusy !== null}
                    className="shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-black bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer disabled:opacity-50"
                  >
                    {e.fixLabel || 'Onar'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. Behvio Uzaktan Bağlantı */}
      {subTab === 'remote' && <BehvioRemotePanel onNotify={onNotify} />}
    </div>
  );
};
