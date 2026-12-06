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
} from 'lucide-react';
import { CommunityWallpaperItem, WallpaperState } from '../types/behvio';
import { LangCode, tx } from '../i18n/translations';

interface WallpaperStudioProps {
  lang: LangCode;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const PAGE_SIZE = 24;

export const WallpaperStudio: React.FC<WallpaperStudioProps> = ({ lang, onNotify }) => {
  const [items, setItems] = useState<CommunityWallpaperItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [sourceTab, setSourceTab] = useState<'live' | 'wallhaven' | 'reddit'>('live');
  const [displaysCount, setDisplaysCount] = useState(1);
  const [whQuery, setWhQuery] = useState('Ataturk');
  const [whPage, setWhPage] = useState(1);
  const [whItems, setWhItems] = useState<
    Array<{ id: string; title: string; thumbUrl: string; fullUrl: string; resolution: string }>
  >([]);
  const [whLoading, setWhLoading] = useState(false);
  const [redditSub, setRedditSub] = useState('wallpapers');
  const [redditItems, setRedditItems] = useState<
    Array<{ id: string; title: string; thumbUrl: string; fullUrl: string; resolution: string }>
  >([]);
  const [redditLoading, setRedditLoading] = useState(false);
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
      const [catRes, st] = await Promise.all([
        window.behvio.wallpaper.fetchCommunity(force),
        window.behvio.wallpaper.getState(),
      ]);
      setState(st);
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
    window.behvio.wallpaper.listDisplays().then((d) => setDisplaysCount(Math.max(1, d.length))).catch(() => {});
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

  const handleApplyCommunity = async (item: CommunityWallpaperItem) => {
    setApplyingId(item.id);
    try {
      const res = await window.behvio.wallpaper.applyCommunity(item);
      setState(res.state);
      onNotify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setApplyingId(null);
    }
  };

  const handlePickLocal = async () => {
    const res = await window.behvio.wallpaper.pickLocal();
    setState(res.state);
    if (res.ok) onNotify(res.message, 'success');
  };

  const handleStop = async () => {
    const st = await window.behvio.wallpaper.stop();
    setState(st);
    onNotify(
      tx(lang, {
        tr: 'Canlı duvar kağıdı durduruldu.',
        en: 'Live wallpaper stopped.',
        de: 'Live-Hintergrund gestoppt.',
        es: 'Fondo animado detenido.',
        ru: 'Живые обои остановлены.',
      }),
      'info'
    );
  };

  const handleToggleMuted = async () => {
    const st = await window.behvio.wallpaper.setSettings({ muted: !state.muted });
    setState(st);
  };

  const handleToggleAutoPause = async () => {
    const st = await window.behvio.wallpaper.setSettings({ autoPauseOnGame: !state.autoPauseOnGame });
    setState(st);
  };

  const runWallhavenSearch = async (qStr?: string, nextPage = 1, append = false) => {
    const q = (qStr ?? whQuery).trim() || 'Ataturk';
    setWhQuery(q);
    setWhPage(nextPage);
    setWhLoading(true);
    try {
      const res = await window.behvio.wallpaper.searchWallhaven(q, nextPage, 'relevance');
      if (res.ok) {
        setWhItems((prev) => (append ? [...prev, ...res.items] : res.items));
      } else onNotify('Wallhaven araması başarısız oldu.', 'error');
    } finally {
      setWhLoading(false);
    }
  };

  const runRedditSearch = async (sub?: string) => {
    const targetSub = sub || redditSub;
    setRedditSub(targetSub);
    setRedditLoading(true);
    try {
      const res = await window.behvio.wallpaper.searchReddit(targetSub);
      if (res.ok) setRedditItems(res.items);
      else onNotify('Reddit 4K galerisi alınamadı.', 'error');
    } finally {
      setRedditLoading(false);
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

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/[0.06]">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-fuchsia-400" />
            {tx(lang, {
              tr: 'Canlı Duvar Kağıdı Stüdyosu (Topluluk Kütüphanesi)',
              en: 'Live Wallpaper Studio (Community Library)',
              de: 'Live-Wallpaper-Studio (Community-Bibliothek)',
              es: 'Estudio de Fondos Animados (Comunidad)',
              ru: 'Студия Живых Обоев (Сообщество)',
            })}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {tx(lang, {
              tr: 'Açık kaynak Taiizor/Store topluluğundan yüzlerce animasyonlu duvar kağıdı veya kendi MP4/GIF dosyan — oyun açılınca 0 FPS kaybı için otomatik duraklar.',
              en: 'Hundreds of community wallpapers from open-source Taiizor/Store or your own MP4/GIF — auto-pauses when a fullscreen game launches.',
              de: 'Hunderte Community-Wallpaper aus Taiizor/Store oder eigene MP4/GIFs — pausiert automatisch im Vollbild-Spiel.',
              es: 'Cientos de fondos de Taiizor/Store o tus propios MP4/GIF — se pausa automáticamente al abrir juegos.',
              ru: 'Сотни обоев из открытой базы Taiizor/Store или свои MP4/GIF — автопауза в играх.',
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handlePickLocal}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 transition cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-cyan-400" />
            {tx(lang, {
              tr: 'Yerel Video / GIF Seç',
              en: 'Pick Local Video / GIF',
              de: 'Lokales Video / GIF',
              es: 'Elegir Video / GIF',
              ru: 'Выбрать Видео / GIF',
            })}
          </button>

          <button
            onClick={() => loadAll(true)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-fuchsia-400 ${loading ? 'animate-spin' : ''}`} />
            {tx(lang, { tr: 'Yenile', en: 'Refresh', de: 'Aktualisieren', es: 'Actualizar', ru: 'Обновить' })}
          </button>
        </div>
      </div>

      {/* Active Control Bar */}
      <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 border border-fuchsia-500/20">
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
            <div className="text-xs font-black text-white flex items-center gap-2">
              {state.active ? `Aktif: ${state.title}` : 'Canlı Duvar Kağıdı Kapalı'}
              {state.active && state.pausedByGame && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30">
                  Oyun Nedeniyle Duraklatıldı
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-400">
              {items.length > 0
                ? `${items.length} hareketli + Wallhaven 4K & Reddit • ${displaysCount} monitör algılandı (tüm ekranlara otomatik uygulanır)`
                : 'Topluluk kataloğu yükleniyor...'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleToggleAutoPause}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
              state.autoPauseOnGame
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                : 'bg-white/[0.04] border-white/10 text-slate-400'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            Oyun Açılınca Duraklat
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
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/25 transition cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Durdur
            </button>
          )}
        </div>
      </div>

      {/* Source Switcher: Live Animated vs Wallhaven 4K (Atatürk / Türkiye / Gaming) */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setSourceTab('live')}
          className={`px-4 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
            sourceTab === 'live'
              ? 'bg-fuchsia-600/30 border-fuchsia-400/60 text-white'
              : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white'
          }`}
        >
          Hareketli Topluluk (Taiizor/Store)
        </button>
        <button
          onClick={() => {
            setSourceTab('wallhaven');
            if (whItems.length === 0) runWallhavenSearch('Ataturk', 1, false);
          }}
          className={`px-4 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
            sourceTab === 'wallhaven'
              ? 'bg-cyan-600/30 border-cyan-400/60 text-white'
              : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white'
          }`}
        >
          Wallhaven 4K/8K (Atatürk / Türkiye / Oyun)
        </button>
        <button
          onClick={() => {
            setSourceTab('reddit');
            if (redditItems.length === 0) runRedditSearch('Ataturk');
          }}
          className={`px-4 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
            sourceTab === 'reddit'
              ? 'bg-amber-600/30 border-amber-400/60 text-white'
              : 'bg-white/[0.04] border-white/10 text-slate-400 hover:text-white'
          }`}
        >
          🇹🇷 Atatürk & Türkiye Ultra-HD Arşivi
        </button>
      </div>

      {sourceTab === 'reddit' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              ['Ataturk', '🇹🇷 Atatürk'],
              ['Anitkabir', '🇹🇷 Anıtkabir'],
              ['Istanbul sunset', '🇹🇷 İstanbul'],
              ['Turkish flag', '🇹🇷 Türk Bayrağı'],
              ['Cappadocia', '🇹🇷 Kapadokya'],
              ['Milky Way galaxy', '🌌 Uzay & Galaksi'],
              ['Aurora borealis', '✨ Kuzey Işıkları'],
            ].map(([sub, lbl]) => (
              <button
                key={sub}
                onClick={() => runRedditSearch(sub)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  redditSub === sub
                    ? 'bg-amber-500/25 border-amber-400/60 text-white'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          {redditLoading ? (
            <div className="glass-card rounded-2xl p-10 text-center text-xs text-slate-400">Yükleniyor...</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {redditItems.map((rd) => (
                <div
                  key={rd.id}
                  className="glass-card rounded-2xl overflow-hidden border border-white/[0.08] hover:border-amber-400/45 transition flex flex-col"
                >
                  <div className="relative aspect-video bg-[#070a12]">
                    <img src={rd.thumbUrl} alt={rd.title} loading="lazy" className="w-full h-full object-cover" />
                    <span className="absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded bg-black/70 text-amber-200 border border-white/10">
                      {rd.resolution}
                    </span>
                  </div>
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-white truncate">{rd.title}</div>
                    <button
                      onClick={() => handleApplyStatic(rd.fullUrl, rd.title)}
                      disabled={applyingId === rd.fullUrl}
                      className="shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-black bg-amber-600 hover:bg-amber-500 text-white cursor-pointer disabled:opacity-50"
                    >
                      {applyingId === rd.fullUrl ? 'İniyor' : 'Uygula'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : sourceTab === 'wallhaven' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {['Ataturk', 'Turkey', 'Istanbul', 'Cyberpunk', '4K Gaming', 'Anime'].map((preset) => (
              <button
                key={preset}
                onClick={() => runWallhavenSearch(preset)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  whQuery.toLowerCase() === preset.toLowerCase()
                    ? 'bg-cyan-500/25 border-cyan-400/60 text-white'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:text-white'
                }`}
              >
                {preset === 'Ataturk' ? '🇹🇷 Atatürk' : preset === 'Turkey' ? '🇹🇷 Türkiye' : preset}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={whQuery}
              onChange={(e) => setWhQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runWallhavenSearch()}
              placeholder="Wallhaven'da ara (Ataturk, Istanbul, Valorant, Space...)"
              className="flex-1 px-4 py-2.5 rounded-xl text-xs bg-[#0a0e18] border border-white/10 text-white focus:outline-none focus:border-cyan-500/60"
            />
            <button
              onClick={() => runWallhavenSearch()}
              disabled={whLoading}
              className="px-5 py-2.5 rounded-xl text-xs font-black bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer disabled:opacity-50"
            >
              {whLoading ? 'Aranıyor...' : 'Ara'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {whItems.map((wh) => (
              <div
                key={wh.id}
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
                    {applyingId === wh.fullUrl ? 'İniyor' : 'Duvar Kağıdı Yap'}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-center pt-2">
            <button
              onClick={() => runWallhavenSearch(whQuery, whPage + 1, true)}
              disabled={whLoading}
              className="px-6 py-2.5 rounded-xl text-xs font-black bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-400/40 text-cyan-200 cursor-pointer disabled:opacity-50"
            >
              {whLoading ? 'Yükleniyor...' : `Daha Fazla 4K Yükle (Sayfa ${whPage + 1})`}
            </button>
          </div>
        </div>
      ) : (
        <>
      {/* Search + Category Filters */}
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
            placeholder={tx(lang, {
              tr: 'Duvar kağıdı veya kategori ara (örn: Anime, Cyberpunk, Matrix, Space)...',
              en: 'Search wallpapers or categories (e.g. Anime, Cyberpunk, Matrix, Space)...',
              de: 'Wallpaper oder Kategorie suchen...',
              es: 'Buscar fondos o categorías...',
              ru: 'Поиск обоев или категорий...',
            })}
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

      {/* Grid */}
      {loading && items.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 className="w-7 h-7 animate-spin text-fuchsia-400" />
          <span className="text-xs font-semibold">Topluluk duvar kağıtları yükleniyor...</span>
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
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate" title={item.title}>
                        {item.title}
                      </div>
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
