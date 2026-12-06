import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Search,
  RefreshCw,
  FolderOpen,
  Square,
  Volume2,
  VolumeX,
  Gamepad2,
  Download,
  CheckCircle2,
  Loader2,
  Monitor,
} from 'lucide-react';
import { CommunityWallpaperItem, WallpaperState } from '../types/behvio';
import { LangCode } from '../i18n/translations';

interface WallpaperStudioProps {
  lang: LangCode;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const PAGE_SIZE = 24;

const GALLERY_CHIPS: Array<{ query: string; label: string }> = [
  { query: '4K Gaming', label: 'Oyun 4K' },
  { query: 'Cyberpunk', label: 'Cyberpunk' },
  { query: 'Anime', label: 'Anime' },
  { query: 'Supercar', label: 'Arabalar' },
  { query: 'Space Galaxy', label: 'Uzay & Galaksi' },
  { query: 'Nature Landscape', label: 'Doğa & Manzara' },
  { query: 'Minimalist Dark', label: 'Minimalist' },
  { query: 'AMOLED Black', label: 'AMOLED Siyah' },
  { query: 'Ataturk', label: 'Atatürk' },
  { query: 'Istanbul Turkey', label: 'Türkiye & İstanbul' },
];

export const WallpaperStudio: React.FC<WallpaperStudioProps> = ({ onNotify }) => {
  const [items, setItems] = useState<CommunityWallpaperItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Per-monitor targeting
  const [displays, setDisplays] = useState<
    Array<{ id: number; label: string; width: number; height: number; isPrimary: boolean }>
  >([]);
  const [targetDisplay, setTargetDisplay] = useState<number | 'all'>('all');

  // 2 clean tabs: Animated Workshop vs Unified 4K/8K World Gallery
  const [sourceTab, setSourceTab] = useState<'live' | 'gallery'>('live');
  const [galQuery, setGalQuery] = useState('4K Gaming');
  const [galPage, setGalPage] = useState(1);
  const [galItems, setGalItems] = useState<
    Array<{ id: string; title: string; thumbUrl: string; fullUrl: string; resolution: string }>
  >([]);
  const [galLoading, setGalLoading] = useState(false);

  const [state, setState] = useState<WallpaperState>({
    active: false,
    title: null,
    sourcePath: null,
    kind: null,
    muted: true,
    autoPauseOnGame: true,
    pausedByGame: false,
  });

  const loadAll = async (force = false) => {
    setLoading(true);
    try {
      const [catRes, st, dispList] = await Promise.all([
        window.behvio.wallpaper.fetchCommunity(force),
        window.behvio.wallpaper.getState(),
        window.behvio.wallpaper.listDisplays(),
      ]);
      setState(st);
      setDisplays(dispList);
      if (dispList.length > 0) {
        const primary = dispList.find((d) => d.isPrimary) || dispList[0];
        setTargetDisplay((cur) => (cur === 'all' && dispList.length > 1 ? primary.id : cur));
      }
      if (catRes.ok) {
        setItems(catRes.items);
        setCategories(catRes.categories);
      } else if (catRes.message) {
        onNotify(catRes.message, 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(false);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (selectedCategory !== 'ALL' && it.category !== selectedCategory) return false;
      if (q && !it.title.toLowerCase().includes(q) && !it.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [items, selectedCategory, query]);

  const visibleItems = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  const runGallerySearch = async (qStr?: string, nextPage = 1, append = false) => {
    const q = (qStr ?? galQuery).trim() || '4K Gaming';
    setGalQuery(q);
    setGalPage(nextPage);
    setGalLoading(true);
    try {
      const [whRes, wmRes] = await Promise.all([
        window.behvio.wallpaper.searchWallhaven(q, nextPage, 'relevance'),
        nextPage === 1 ? window.behvio.wallpaper.searchReddit(q) : Promise.resolve({ ok: true, items: [] }),
      ]);
      const merged = [
        ...(whRes.ok ? whRes.items : []),
        ...(wmRes.ok ? wmRes.items.slice(0, 12) : []),
      ];
      if (merged.length > 0) {
        setGalItems((prev) => {
          const base = append ? prev : [];
          const seen = new Set(base.map((x) => x.fullUrl));
          return [...base, ...merged.filter((m) => !seen.has(m.fullUrl))];
        });
      } else if (!append) {
        setGalItems([]);
        onNotify('Bu aramada görsel bulunamadı, farklı bir anahtar kelime dene.', 'info');
      }
    } finally {
      setGalLoading(false);
    }
  };

  const handleApplyCommunity = async (item: CommunityWallpaperItem) => {
    setApplyingId(item.id);
    try {
      const res = await window.behvio.wallpaper.applyCommunity(item, targetDisplay);
      setState(res.state);
      onNotify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setApplyingId(null);
    }
  };

  const handleApplyStatic = async (url: string, title: string) => {
    setApplyingId(url);
    try {
      const res = await window.behvio.wallpaper.applyStatic(url, title);
      onNotify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setApplyingId(null);
    }
  };

  const handlePickLocal = async () => {
    const res = await window.behvio.wallpaper.pickLocal(targetDisplay);
    setState(res.state);
    if (res.ok) onNotify(res.message, 'success');
  };

  const handleStop = async () => {
    const st = await window.behvio.wallpaper.stop(targetDisplay);
    setState(st);
    onNotify('Seçili ekrandaki canlı duvar kağıdı durduruldu.', 'info');
  };

  const handleToggleMuted = async () => {
    const st = await window.behvio.wallpaper.setSettings({ muted: !state.muted });
    setState(st);
  };

  const handleToggleAutoPause = async () => {
    const st = await window.behvio.wallpaper.setSettings({ autoPauseOnGame: !state.autoPauseOnGame });
    setState(st);
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/[0.06]">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-fuchsia-400" />
            Canlı Duvar Kağıdı & 4K Atölyesi
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            İstediğin monitörü seç, hareketli topluluk atölyesinden veya sınırsız 4K/8K dünya galerisinden tek tıkla uygula.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handlePickLocal}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 transition cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-cyan-400" />
            Yerel Video / GIF Seç
          </button>
          <button
            onClick={() => loadAll(true)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-fuchsia-400 ${loading ? 'animate-spin' : ''}`} />
            Yenile
          </button>
        </div>
      </div>

      {/* Active Control Bar + Per-Monitor Selector */}
      <div className="glass-card rounded-2xl p-4 space-y-3 border border-fuchsia-500/20">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                state.active
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                  : 'bg-white/[0.05] border-white/10 text-slate-400'
              }`}
            >
              {state.active ? <CheckCircle2 className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
            </div>
            <div>
              <div className="text-xs font-black text-white">
                {state.active ? `Aktif: ${state.title}` : 'Canlı Duvar Kağıdı Hazır'}
              </div>
              <div className="text-[11px] text-slate-400">
                {items.length} hareketli duvar kağıdı • Sınırsız 4K/8K arama • {displays.length || 1} monitör
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleToggleAutoPause}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                state.autoPauseOnGame
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-white/[0.04] border-white/10 text-slate-400'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              Oyunda Duraklat
            </button>
            <button
              onClick={handleToggleMuted}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                !state.muted
                  ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                  : 'bg-white/[0.04] border-white/10 text-slate-400'
              }`}
            >
              {state.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {state.muted ? 'Sessiz' : 'Ses Açık'}
            </button>
            {state.active && (
              <button
                onClick={handleStop}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Durdur
              </button>
            )}
          </div>
        </div>

        {/* Per-Monitor Target Picker */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.07]">
          <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
            <Monitor className="w-3.5 h-3.5 text-cyan-400" />
            Hedef Ekran:
          </span>
          {displays.map((d) => (
            <button
              key={d.id}
              onClick={() => setTargetDisplay(d.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                targetDisplay === d.id
                  ? 'bg-cyan-500/25 border-cyan-400/60 text-white'
                  : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:text-white'
              }`}
            >
              {d.label}
            </button>
          ))}
          <button
            onClick={() => setTargetDisplay('all')}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
              targetDisplay === 'all'
                ? 'bg-fuchsia-500/25 border-fuchsia-400/60 text-white'
                : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:text-white'
            }`}
          >
            Tüm Monitörler
          </button>
        </div>
      </div>

      {/* Clean 2-Tab Workshop Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setSourceTab('live')}
          className={`px-4 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
            sourceTab === 'live'
              ? 'bg-fuchsia-600/30 border-fuchsia-400/60 text-white'
              : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white'
          }`}
        >
          Hareketli Atölye (Canlı Video • {items.length})
        </button>
        <button
          onClick={() => {
            setSourceTab('gallery');
            if (galItems.length === 0) runGallerySearch('4K Gaming', 1, false);
          }}
          className={`px-4 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
            sourceTab === 'gallery'
              ? 'bg-cyan-600/30 border-cyan-400/60 text-white'
              : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white'
          }`}
        >
          4K / 8K Dünya Galerisi (Sınırsız Arama)
        </button>
      </div>

      {sourceTab === 'gallery' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {GALLERY_CHIPS.map((c) => (
              <button
                key={c.query}
                onClick={() => runGallerySearch(c.query, 1, false)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  galQuery.toLowerCase() === c.query.toLowerCase()
                    ? 'bg-cyan-500/25 border-cyan-400/60 text-white'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:text-white'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={galQuery}
              onChange={(e) => setGalQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runGallerySearch(galQuery, 1, false)}
              placeholder="İstediğin herhangi bir konuyu ara (Cyberpunk, Valorant, BMW, Atatürk, Anime, Space...)"
              className="flex-1 px-4 py-2.5 rounded-xl text-xs bg-[#0a0e18] border border-white/10 text-white focus:outline-none focus:border-cyan-500/60"
            />
            <button
              onClick={() => runGallerySearch(galQuery, 1, false)}
              disabled={galLoading}
              className="px-5 py-2.5 rounded-xl text-xs font-black bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer disabled:opacity-50"
            >
              {galLoading ? 'Aranıyor...' : 'Ara'}
            </button>
          </div>

          {galLoading && galItems.length === 0 ? (
            <div className="glass-card rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
              <span className="text-xs font-semibold">4K/8K galeri yükleniyor...</span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {galItems.map((wh) => (
                  <div
                    key={wh.fullUrl}
                    className="glass-card rounded-2xl overflow-hidden border border-white/[0.08] hover:border-cyan-400/45 transition flex flex-col"
                  >
                    <div className="relative aspect-video bg-[#070a12]">
                      <img src={wh.thumbUrl} alt={wh.title} loading="lazy" className="w-full h-full object-cover" />
                      <span className="absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded bg-black/70 text-cyan-200 border border-white/10">
                        {wh.resolution}
                      </span>
                    </div>
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-white truncate">{wh.title}</div>
                      <button
                        onClick={() => handleApplyStatic(wh.fullUrl, wh.title)}
                        disabled={applyingId === wh.fullUrl}
                        className="shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-black bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer disabled:opacity-50"
                      >
                        {applyingId === wh.fullUrl ? 'İniyor' : 'Uygula'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-center pt-2">
                <button
                  onClick={() => runGallerySearch(galQuery, galPage + 1, true)}
                  disabled={galLoading}
                  className="px-6 py-2.5 rounded-xl text-xs font-black bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-400/40 text-cyan-200 cursor-pointer disabled:opacity-50"
                >
                  {galLoading ? 'Yükleniyor...' : `Daha Fazla 4K Yükle (Sayfa ${galPage + 1})`}
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder="Hareketli duvar kağıdı veya kategori ara (Anime, Game, Space, Matrix, Cyberpunk...)"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl text-xs bg-[#0a0e18] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-fuchsia-500/60"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
              <button
                onClick={() => {
                  setSelectedCategory('ALL');
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                  selectedCategory === 'ALL'
                    ? 'bg-fuchsia-500/25 border-fuchsia-400/60 text-white'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
                }`}
              >
                Tümü ({items.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setSelectedCategory(cat);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-fuchsia-500/25 border-fuchsia-400/60 text-white'
                      : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {loading && items.length === 0 ? (
            <div className="glass-card rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-7 h-7 animate-spin text-fuchsia-400" />
              <span className="text-xs font-semibold">Hareketli atölye yükleniyor...</span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {visibleItems.map((item) => {
                  const isBusy = applyingId === item.id;
                  const isHovered = hoveredId === item.id;
                  return (
                    <div
                      key={item.id}
                      onMouseEnter={() => setHoveredId(item.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      className="glass-card rounded-2xl overflow-hidden border border-white/[0.08] hover:border-fuchsia-400/45 transition group flex flex-col"
                    >
                      <div className="relative aspect-video bg-[#070a12] overflow-hidden">
                        <img
                          src={isHovered ? item.liveUrl : item.coverUrl}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <span className="absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded-md bg-black/70 text-slate-200 border border-white/10">
                          {item.category}
                        </span>
                      </div>
                      <div className="p-3 flex items-center justify-between gap-2">
                        <div className="text-xs font-bold text-white truncate" title={item.title}>
                          {item.title}
                        </div>
                        <button
                          onClick={() => handleApplyCommunity(item)}
                          disabled={isBusy}
                          className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black bg-gradient-to-r from-fuchsia-600 to-violet-600 hover:from-fuchsia-500 hover:to-violet-500 text-white shadow transition cursor-pointer disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          {isBusy ? 'İniyor' : 'Uygula'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {visibleCount < filtered.length && (
                <div className="flex justify-center pt-2">
                  <button
                    onClick={() => setVisibleCount((v) => v + PAGE_SIZE)}
                    className="px-6 py-2.5 rounded-xl text-xs font-black bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-white transition cursor-pointer"
                  >
                    Daha Fazla Göster ({filtered.length - visibleCount} kaldı)
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
};
