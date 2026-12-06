import fs from 'fs';
import path from 'path';
import { app, BrowserWindow, dialog, net, screen } from 'electron';
import { getCacheDir, getStateDir } from '../paths';
import { runPowerShellUtf8 } from './ps';
import { CommunityWallpaperItem, WallpaperState } from '../types';

const STORE_JSON_URL = 'https://raw.githubusercontent.com/Taiizor/Store/develop/src/Store.json';
const RAW_BASE = 'https://raw.githubusercontent.com/Taiizor/Store/develop';
const INDEX_CACHE_FILE = getCacheDir('wallpapers', 'store_index.json');
const ACTIVE_STATE_FILE = getStateDir('active_wallpaper.json');

const wpWindows = new Map<number, BrowserWindow>();
let pauseTimer: ReturnType<typeof setInterval> | null = null;
let isPausedByGame = false;
let currentState: WallpaperState = loadSavedState();

export function listWallpaperDisplays(): Array<{
  id: number;
  label: string;
  width: number;
  height: number;
  isPrimary: boolean;
}> {
  const primaryId = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, idx) => ({
    id: d.id,
    label: `Monitör ${idx + 1} (${d.size.width}x${d.size.height})${d.id === primaryId ? ' • Ana' : ''}`,
    width: d.size.width,
    height: d.size.height,
    isPrimary: d.id === primaryId,
  }));
}

function loadSavedState(): WallpaperState {
  try {
    if (fs.existsSync(ACTIVE_STATE_FILE)) {
      const data = JSON.parse(fs.readFileSync(ACTIVE_STATE_FILE, 'utf-8'));
      return {
        active: false,
        title: data.title || null,
        sourcePath: data.sourcePath || null,
        kind: data.kind || null,
        muted: data.muted ?? true,
        autoPauseOnGame: data.autoPauseOnGame ?? true,
        pausedByGame: false,
      };
    }
  } catch {
    // ignore
  }
  return {
    active: false,
    title: null,
    sourcePath: null,
    kind: null,
    muted: true,
    autoPauseOnGame: true,
    pausedByGame: false,
  };
}

function saveState(st: WallpaperState) {
  try {
    fs.mkdirSync(path.dirname(ACTIVE_STATE_FILE), { recursive: true });
    fs.writeFileSync(ACTIVE_STATE_FILE, JSON.stringify(st), 'utf-8');
  } catch {
    // ignore
  }
}

export function getWallpaperState(): WallpaperState {
  const anyActive = Array.from(wpWindows.values()).some((w) => !w.isDestroyed());
  return {
    ...currentState,
    active: anyActive,
    pausedByGame: isPausedByGame,
  };
}

function encodeGitPath(p: string): string {
  return p
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

export async function fetchCommunityWallpapers(
  force = false
): Promise<{ ok: boolean; items: CommunityWallpaperItem[]; categories: string[]; message?: string }> {
  try {
    if (!force && fs.existsSync(INDEX_CACHE_FILE)) {
      const stat = fs.statSync(INDEX_CACHE_FILE);
      if (Date.now() - stat.mtimeMs < 1000 * 60 * 60 * 6) {
        const cached = JSON.parse(fs.readFileSync(INDEX_CACHE_FILE, 'utf-8'));
        if (Array.isArray(cached.items) && cached.items.length > 0) {
          return { ok: true, items: cached.items, categories: cached.categories || [] };
        }
      }
    }

    const res = await net.fetch(STORE_JSON_URL, { headers: { 'User-Agent': 'BehvioStudio' } });
    if (!res.ok) {
      return { ok: false, items: [], categories: [], message: `Katalog sunucusu yanıt vermedi (${res.status})` };
    }
    const json = (await res.json()) as {
      Categories?: Record<
        string,
        {
          Wallpapers?: Record<
            string,
            { Source?: string; Cover?: string; Live?: string; Adult?: boolean }
          >;
        }
      >;
    };

    const items: CommunityWallpaperItem[] = [];
    const catSet = new Set<string>();
    const categoriesObj = json.Categories || {};

    for (const [categoryName, catData] of Object.entries(categoriesObj)) {
      const wallpapers = catData?.Wallpapers || {};
      for (const [folderName, meta] of Object.entries(wallpapers)) {
        if (meta?.Adult) continue;
        const src = (meta?.Source || `src/${categoryName}`).replace(/^\/+|\/+$/g, '');
        const encodedFolder = encodeURIComponent(folderName);
        const encodedSrc = encodeGitPath(src);
        const baseUrl = `${RAW_BASE}/${encodedSrc}/${encodedFolder}`;
        const coverFile = encodeURIComponent(meta?.Cover || 'thumbnail.jpg');
        const liveFile = encodeURIComponent(meta?.Live || 'preview.gif');

        catSet.add(categoryName);
        items.push({
          id: `${categoryName}/${folderName}`,
          title: folderName.replace(/-\d+$/, '').trim(),
          category: categoryName,
          folderName,
          baseUrl,
          coverUrl: `${baseUrl}/${coverFile}`,
          liveUrl: `${baseUrl}/${liveFile}`,
        });
      }
    }

    const categories = Array.from(catSet).sort((a, b) => a.localeCompare(b));
    fs.mkdirSync(path.dirname(INDEX_CACHE_FILE), { recursive: true });
    fs.writeFileSync(INDEX_CACHE_FILE, JSON.stringify({ items, categories }), 'utf-8');
    return { ok: true, items, categories };
  } catch (err) {
    return {
      ok: false,
      items: [],
      categories: [],
      message: `Topluluk kataloğu alınamadı: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

function ensurePlayerHtml(): string {
  const playerPath = getCacheDir('wallpapers', 'player.html');
  fs.mkdirSync(path.dirname(playerPath), { recursive: true });
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 100vw; height: 100vh; overflow: hidden; background: #050811; }
  video, img { width: 100vw; height: 100vh; object-fit: cover; display: block; will-change: transform; transform: translateZ(0); }
</style>
</head>
<body>
<script>
  const p = new URLSearchParams(location.search);
  const src = p.get('src') || '';
  const kind = p.get('kind') || 'video';
  const muted = p.get('muted') !== '0';
  let vid = null;
  if (kind === 'gif') {
    const img = document.createElement('img');
    img.src = src;
    document.body.appendChild(img);
  } else {
    vid = document.createElement('video');
    vid.src = src;
    vid.autoplay = true;
    vid.loop = true;
    vid.muted = muted;
    vid.playsInline = true;
    document.body.appendChild(vid);
    vid.play().catch(() => {});
  }
  window.__behvioPause = (pause) => {
    if (!vid) return;
    if (pause) vid.pause();
    else vid.play().catch(() => {});
  };
  window.__behvioSetMuted = (m) => {
    if (vid) vid.muted = Boolean(m);
  };
</script>
</body>
</html>`;
  fs.writeFileSync(playerPath, html, 'utf-8');
  return playerPath;
}

async function attachWindowToDesktop(
  win: BrowserWindow,
  disp: Electron.Display
): Promise<void> {
  const hwndBuf = win.getNativeWindowHandle();
  const hwndVal = hwndBuf.length >= 8 ? hwndBuf.readBigUInt64LE(0).toString() : hwndBuf.readUInt32LE(0).toString();
  const allDisplays = screen.getAllDisplays();
  const minX = Math.min(...allDisplays.map((d) => d.bounds.x));
  const minY = Math.min(...allDisplays.map((d) => d.bounds.y));
  const x = Math.round((disp.bounds.x - minX) * disp.scaleFactor);
  const y = Math.round((disp.bounds.y - minY) * disp.scaleFactor);
  const w = Math.round(disp.size.width * disp.scaleFactor);
  const h = Math.round(disp.size.height * disp.scaleFactor);

  const script = `
    Add-Type -TypeDefinition @"
      using System;
      using System.Runtime.InteropServices;
      public class BehvioDesktopWp {
        public delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);
        [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
        [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
        [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam, uint flags, uint timeout, out IntPtr result);
        [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
        [DllImport("user32.dll")] public static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);
        [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
        [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
        [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
        [DllImport("user32.dll")] public static extern bool SetLayeredWindowAttributes(IntPtr hwnd, uint crKey, byte bAlpha, uint dwFlags);
      }
"@
    $progman = [BehvioDesktopWp]::FindWindow("Progman", "Program Manager")
    if ($progman -eq [IntPtr]::Zero) { $progman = [BehvioDesktopWp]::FindWindow("Progman", $null) }
    [IntPtr]$res = [IntPtr]::Zero
    [BehvioDesktopWp]::SendMessageTimeout($progman, 0x052C, [IntPtr]::new(0x0D), [IntPtr]::new(1), 0, 1000, [ref]$res) | Out-Null

    $wp = [IntPtr]::new([int64]${hwndVal})
    $style = [BehvioDesktopWp]::GetWindowLong($wp, -16)
    $style = ($style -band (-bnot 0x80000000)) -bor 0x40000000
    [BehvioDesktopWp]::SetWindowLong($wp, -16, $style) | Out-Null

    # Check Windows 11 24H2/25H2 hierarchy: SHELLDLL_DefView is a direct child of Progman
    $shellInProgman = [BehvioDesktopWp]::FindWindowEx($progman, [IntPtr]::Zero, "SHELLDLL_DefView", $null)
    if ($shellInProgman -ne [IntPtr]::Zero) {
      $exStyle = [BehvioDesktopWp]::GetWindowLong($wp, -20)
      $exStyle = $exStyle -bor 0x00080000 -bor 0x00000020 -bor 0x00000080 -bor 0x08000000
      [BehvioDesktopWp]::SetWindowLong($wp, -20, $exStyle) | Out-Null
      [BehvioDesktopWp]::SetLayeredWindowAttributes($wp, 0, 255, 2) | Out-Null
      [BehvioDesktopWp]::SetParent($wp, $progman) | Out-Null
      # Place directly BEHIND SHELLDLL_DefView (behind desktop icons, never blocking clicks!)
      [BehvioDesktopWp]::SetWindowPos($wp, $shellInProgman, ${x}, ${y}, ${w}, ${h}, 0x0010 -bor 0x0040) | Out-Null
    } else {
      # Classic Windows 10 / Windows 11 23H2: top-level WorkerW sibling behind SHELLDLL_DefView
      $script:workerw = [IntPtr]::Zero
      $cb = [BehvioDesktopWp+EnumWindowsProc]{
        param([IntPtr]$tophandle, [IntPtr]$lparam)
        $shell = [BehvioDesktopWp]::FindWindowEx($tophandle, [IntPtr]::Zero, "SHELLDLL_DefView", $null)
        if ($shell -ne [IntPtr]::Zero) {
          $script:workerw = [BehvioDesktopWp]::FindWindowEx([IntPtr]::Zero, $tophandle, "WorkerW", $null)
        }
        return $true
      }
      [BehvioDesktopWp]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null
      if ($script:workerw -eq [IntPtr]::Zero) { $script:workerw = $progman }
      $exStyle = [BehvioDesktopWp]::GetWindowLong($wp, -20)
      [BehvioDesktopWp]::SetWindowLong($wp, -20, ($exStyle -bor 0x00000020 -bor 0x00000080 -bor 0x08000000)) | Out-Null
      [BehvioDesktopWp]::SetParent($wp, $script:workerw) | Out-Null
      [BehvioDesktopWp]::SetWindowPos($wp, [IntPtr]::Zero, ${x}, ${y}, ${w}, ${h}, 0x0010 -bor 0x0040) | Out-Null
    }
  `;
  await runPowerShellUtf8(script, 6000).catch(() => {});
}

function startPauseMonitor() {
  if (pauseTimer) clearInterval(pauseTimer);
  pauseTimer = setInterval(async () => {
    if (wpWindows.size === 0 || !currentState.autoPauseOnGame) return;
    try {
      const out = await runPowerShellUtf8(
        `
        Add-Type @"
          using System;
          using System.Runtime.InteropServices;
          public struct WRect { public int Left; public int Top; public int Right; public int Bottom; }
          public class BehvioFgWp {
            [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
            [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
            [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out WRect r);
            [DllImport("user32.dll")] public static extern int GetSystemMetrics(int n);
          }
"@
        $h = [BehvioFgWp]::GetForegroundWindow()
        if ($h -eq [IntPtr]::Zero) { Write-Output "NO"; exit }
        [uint32]$pid = 0
        [BehvioFgWp]::GetWindowThreadProcessId($h, [ref]$pid) | Out-Null
        $p = Get-Process -Id $pid -ErrorAction SilentlyContinue
        if ($p -and $p.ProcessName -match '^(explorer|ShellExperienceHost|SearchHost|Behvio|electron)$') {
          Write-Output "NO"; exit
        }
        $r = New-Object WRect
        [BehvioFgWp]::GetWindowRect($h, [ref]$r) | Out-Null
        $sw = [BehvioFgWp]::GetSystemMetrics(0)
        $sh = [BehvioFgWp]::GetSystemMetrics(1)
        $ww = ($r.Right - $r.Left)
        $wh = ($r.Bottom - $r.Top)
        if ($ww -ge ($sw - 8) -and $wh -ge ($sh - 8)) { Write-Output "FULL" } else { Write-Output "NO" }
      `,
        3000
      );
      const shouldPause = out.trim() === 'FULL';
      if (shouldPause !== isPausedByGame) {
        isPausedByGame = shouldPause;
        for (const w of wpWindows.values()) {
          if (!w.isDestroyed()) {
            await w.webContents
              .executeJavaScript(`window.__behvioPause?.(${shouldPause ? 'true' : 'false'})`)
              .catch(() => {});
          }
        }
      }
    } catch {
      // ignore
    }
  }, 5000);
}

async function launchWallpaperWindow(
  title: string,
  sourcePath: string,
  kind: 'video' | 'gif' | 'web',
  targetDisplayId: number | 'all' = 'all'
): Promise<void> {
  const allDisplays = screen.getAllDisplays();
  const targetDisplays =
    targetDisplayId === 'all'
      ? allDisplays
      : allDisplays.filter((d) => d.id === targetDisplayId);
  const chosenDisplays = targetDisplays.length > 0 ? targetDisplays : [screen.getPrimaryDisplay()];

  const playerHtml = ensurePlayerHtml();
  const fileUrl = sourcePath.startsWith('http')
    ? sourcePath
    : `file:///${sourcePath.replace(/\\/g, '/')}`;

  for (const disp of chosenDisplays) {
    const existing = wpWindows.get(disp.id);
    if (existing && !existing.isDestroyed()) {
      try {
        existing.destroy();
      } catch {}
    }
    wpWindows.delete(disp.id);

    const win = new BrowserWindow({
      x: disp.bounds.x,
      y: disp.bounds.y,
      width: disp.bounds.width,
      height: disp.bounds.height,
      frame: false,
      skipTaskbar: true,
      focusable: false,
      show: false,
      backgroundColor: '#050811',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        backgroundThrottling: false,
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

    if (kind === 'web') {
      await win.loadURL(sourcePath);
    } else {
      await win.loadFile(playerHtml, {
        query: {
          src: fileUrl,
          kind,
          muted: currentState.muted ? '1' : '0',
        },
      });
    }

    if (win.isDestroyed()) continue;
    win.setIgnoreMouseEvents(true);
    await attachWindowToDesktop(win, disp);
    win.showInactive();
    wpWindows.set(disp.id, win);
  }

  currentState = {
    ...currentState,
    active: wpWindows.size > 0,
    title,
    sourcePath,
    kind,
    pausedByGame: false,
  };
  saveState(currentState);
  startPauseMonitor();
}

export async function applyCommunityWallpaper(
  item: CommunityWallpaperItem,
  targetDisplayId: number | 'all' = 'all'
): Promise<{ ok: boolean; message: string; state: WallpaperState }> {
  try {
    const infoRes = await net.fetch(`${item.baseUrl}/SucroseInfo.json`, {
      headers: { 'User-Agent': 'BehvioStudio' },
    });
    let sourceFile = '';
    let sucroseType = 3;
    let title = item.title;

    if (infoRes.ok) {
      const info = (await infoRes.json()) as {
        Title?: string;
        Type?: number;
        Source?: string;
      };
      if (info.Title) title = info.Title;
      if (typeof info.Type === 'number') sucroseType = info.Type;
      if (info.Source) sourceFile = info.Source;
    }

    if (!sourceFile) {
      const safeDir = getCacheDir('wallpapers', item.id.replace(/[^a-zA-Z0-9_-]/g, '_'));
      fs.mkdirSync(safeDir, { recursive: true });
      const localGif = path.join(safeDir, 'preview.gif');
      if (!fs.existsSync(localGif)) {
        const gRes = await net.fetch(item.liveUrl);
        if (!gRes.ok) throw new Error('Duvar kağıdı dosyası indirilemedi');
        fs.writeFileSync(localGif, Buffer.from(await gRes.arrayBuffer()));
      }
      await launchWallpaperWindow(title, localGif, 'gif', targetDisplayId);
      return { ok: true, message: `${title} seçili ekrana uygulandı!`, state: getWallpaperState() };
    }

    if (sucroseType === 0 || sucroseType === 1 || /^https?:\/\//i.test(sourceFile)) {
      const webUrl = /^https?:\/\//i.test(sourceFile)
        ? sourceFile
        : `${item.baseUrl}/${encodeGitPath(sourceFile)}`;
      await launchWallpaperWindow(title, webUrl, 'web', targetDisplayId);
      return { ok: true, message: `${title} seçili ekrana uygulandı!`, state: getWallpaperState() };
    }

    const safeDir = getCacheDir('wallpapers', item.id.replace(/[^a-zA-Z0-9_-]/g, '_'));
    fs.mkdirSync(safeDir, { recursive: true });
    const fileName = path.basename(sourceFile);
    const localFile = path.join(safeDir, fileName);

    if (!fs.existsSync(localFile)) {
      const dlUrl = `${item.baseUrl}/${encodeGitPath(sourceFile)}`;
      const dlRes = await net.fetch(dlUrl, { headers: { 'User-Agent': 'BehvioStudio' } });
      if (!dlRes.ok) throw new Error(`İndirme hatası (${dlRes.status})`);
      const buf = Buffer.from(await dlRes.arrayBuffer());
      fs.writeFileSync(localFile, buf);
    }

    const ext = path.extname(localFile).toLowerCase();
    const kind: 'video' | 'gif' = ext === '.gif' ? 'gif' : 'video';
    await launchWallpaperWindow(title, localFile, kind, targetDisplayId);
    return { ok: true, message: `${title} seçili ekrana uygulandı!`, state: getWallpaperState() };
  } catch (err) {
    return {
      ok: false,
      message: `Duvar kağıdı uygulanamadı: ${err instanceof Error ? err.message : String(err)}`,
      state: getWallpaperState(),
    };
  }
}

export async function pickAndApplyLocalWallpaper(
  parentWin: BrowserWindow | null,
  targetDisplayId: number | 'all' = 'all'
): Promise<{ ok: boolean; message: string; state: WallpaperState }> {
  const res = await dialog.showOpenDialog(parentWin || (undefined as unknown as BrowserWindow), {
    title: 'Canlı Duvar Kağıdı Seç (MP4 / WebM / GIF / HTML)',
    properties: ['openFile'],
    filters: [
      { name: 'Canlı Duvar Kağıdı', extensions: ['mp4', 'webm', 'mkv', 'gif', 'html', 'htm'] },
    ],
  });
  if (res.canceled || res.filePaths.length === 0) {
    return { ok: false, message: 'Seçim iptal edildi.', state: getWallpaperState() };
  }
  const chosen = res.filePaths[0];
  const ext = path.extname(chosen).toLowerCase();
  const kind: 'video' | 'gif' | 'web' =
    ext === '.gif' ? 'gif' : ext === '.html' || ext === '.htm' ? 'web' : 'video';
  const title = path.basename(chosen);
  await launchWallpaperWindow(title, chosen, kind, targetDisplayId);
  return { ok: true, message: `${title} seçili ekrana uygulandı!`, state: getWallpaperState() };
}

export async function setWallpaperSettings(opts: {
  muted?: boolean;
  autoPauseOnGame?: boolean;
}): Promise<WallpaperState> {
  if (typeof opts.muted === 'boolean') {
    currentState.muted = opts.muted;
    for (const w of wpWindows.values()) {
      if (!w.isDestroyed()) {
        await w.webContents
          .executeJavaScript(`window.__behvioSetMuted?.(${opts.muted ? 'true' : 'false'})`)
          .catch(() => {});
      }
    }
  }
  if (typeof opts.autoPauseOnGame === 'boolean') {
    currentState.autoPauseOnGame = opts.autoPauseOnGame;
  }
  saveState(currentState);
  return getWallpaperState();
}

export async function searchWallhaven(
  query: string,
  page = 1,
  sorting: 'relevance' | 'toplist' | 'random' = 'relevance'
): Promise<{
  ok: boolean;
  items: Array<{ id: string; title: string; thumbUrl: string; fullUrl: string; resolution: string }>;
}> {
  try {
    const q = encodeURIComponent(query.trim() || 'Ataturk');
    const res = await net.fetch(
      `https://wallhaven.cc/api/v1/search?q=${q}&purity=100&sorting=${sorting}&page=${page}`,
      {
        headers: { 'User-Agent': 'BehvioStudio/1.5' },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) return { ok: false, items: [] };
    const json = (await res.json()) as {
      data?: Array<{
        id: string;
        resolution?: string;
        path: string;
        thumbs?: { large?: string; original?: string };
      }>;
    };
    const items = (json.data || []).map((d) => ({
      id: d.id,
      title: `${query.trim() || 'Wallhaven'} #${d.id}`,
      thumbUrl: d.thumbs?.large || d.thumbs?.original || d.path,
      fullUrl: d.path,
      resolution: d.resolution || 'HD',
    }));
    return { ok: true, items };
  } catch {
    return { ok: false, items: [] };
  }
}

export async function searchRedditWallpapers(
  topic = 'Ataturk',
  page = 1
): Promise<{
  ok: boolean;
  items: Array<{ id: string; title: string; thumbUrl: string; fullUrl: string; resolution: string }>;
}> {
  const cleanTopic = topic.trim() || 'Ataturk';
  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const offset = (safePage - 1) * 24;
  const collected: Array<{ id: string; title: string; thumbUrl: string; fullUrl: string; resolution: string }> = [];

  try {
    const q = encodeURIComponent(cleanTopic);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${q}&gsrnamespace=6&gsrlimit=24&gsroffset=${offset}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=640&format=json`;
    const res = await net.fetch(url, {
      headers: { 'User-Agent': 'BehvioStudio/1.5 (contact@behvio.app)' },
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        query?: {
          pages?: Record<
            string,
            {
              pageid: number;
              title?: string;
              imageinfo?: Array<{
                url?: string;
                thumburl?: string;
                width?: number;
                height?: number;
                mime?: string;
              }>;
            }
          >;
        };
      };
      const pages = Object.values(json.query?.pages || {});
      for (const p of pages) {
        const info = p.imageinfo?.[0];
        if (!info?.url) continue;
        const isImg = /^image\/(jpeg|png|webp)$/i.test(info.mime || '') || /\.(jpg|jpeg|png|webp)(\?|$)/i.test(info.url);
        if (!isImg) continue;
        if ((info.width || 0) < 600 || (info.height || 0) < 400) continue;
        collected.push({
          id: `wm_${p.pageid}`,
          title: (p.title || 'HD Wallpaper').replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').slice(0, 48),
          thumbUrl: info.thumburl || info.url,
          fullUrl: info.url,
          resolution: `${info.width}x${info.height}`,
        });
      }
    }
  } catch {
    // continue to secondary source if needed
  }

  // Secondary high-res 4K source (NASA Image API — fast & never ISP-blocked)
  if (collected.length < 12) {
    try {
      const nRes = await net.fetch(
        `https://images-api.nasa.gov/search?q=${encodeURIComponent(cleanTopic)}&media_type=image&page=${safePage}`,
        {
          headers: { 'User-Agent': 'BehvioStudio/1.5' },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (nRes.ok) {
        const nJson = (await nRes.json()) as {
          collection?: {
            items?: Array<{
              data?: Array<{ nasa_id?: string; title?: string }>;
              links?: Array<{ href?: string; rel?: string }>;
            }>;
          };
        };
        const nItems = (nJson.collection?.items || []).slice(0, 16);
        for (const it of nItems) {
          const d = it.data?.[0];
          const link = it.links?.find((l) => l.href && /\.(jpg|jpeg|png)$/i.test(l.href));
          if (!d?.nasa_id || !link?.href) continue;
          const origUrl = link.href.replace(/~thumb\.jpg$/i, '~large.jpg');
          collected.push({
            id: `nasa_${d.nasa_id}`,
            title: (d.title || cleanTopic).slice(0, 48),
            thumbUrl: link.href,
            fullUrl: origUrl,
            resolution: '4K HD',
          });
        }
      }
    } catch {
      // ignore
    }
  }

  return { ok: collected.length > 0, items: collected };
}

export async function searchOnlineLiveVideos(
  query = 'Space',
  page = 1
): Promise<{
  ok: boolean;
  items: Array<{ id: string; title: string; thumbUrl: string; videoUrl: string; resolution: string }>;
}> {
  try {
    const cleanQ = query.trim() || 'Space';
    const safePage = Math.max(1, Math.floor(Number(page) || 1));
    const offset = (safePage - 1) * 24;
    const gsr = encodeURIComponent(`filetype:video ${cleanQ}`);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${gsr}&gsrnamespace=6&gsrlimit=24&gsroffset=${offset}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=640&format=json`;
    const res = await net.fetch(url, {
      headers: { 'User-Agent': 'BehvioStudio/1.5 (contact@behvio.app)' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return { ok: false, items: [] };
    const json = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            pageid: number;
            title?: string;
            imageinfo?: Array<{
              url?: string;
              thumburl?: string;
              width?: number;
              height?: number;
              mime?: string;
            }>;
          }
        >;
      };
    };
    const pages = Object.values(json.query?.pages || {});
    const items = pages
      .map((p) => {
        const info = p.imageinfo?.[0];
        if (!info?.url) return null;
        const isVid = /^video\/(webm|mp4)/i.test(info.mime || '') || /\.(webm|mp4)(\?|$)/i.test(info.url);
        if (!isVid) return null;
        return {
          id: `livevid_${p.pageid}`,
          title: (p.title || 'Canlı Video').replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').slice(0, 48),
          thumbUrl: info.thumburl || '',
          videoUrl: info.url,
          resolution: info.width && info.height ? `${info.width}x${info.height}` : 'HD Video',
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    return { ok: true, items };
  } catch {
    return { ok: false, items: [] };
  }
}

export async function applyRemoteVideoWallpaper(
  videoUrl: string,
  title: string,
  targetDisplayId: number | 'all' = 'all'
): Promise<{ ok: boolean; message: string; state: WallpaperState }> {
  try {
    const safeName = title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'live';
    const extMatch = videoUrl.match(/\.(webm|mp4|ogv|gif)(\?|$)/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'webm';
    const hash = Math.abs(
      videoUrl.split('').reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0)
    ).toString(36);
    const cacheDir = getCacheDir('wallpapers', 'online_videos');
    fs.mkdirSync(cacheDir, { recursive: true });
    const localFile = path.join(cacheDir, `${safeName}_${hash}.${ext}`);

    if (!fs.existsSync(localFile) || fs.statSync(localFile).size < 1024) {
      const res = await net.fetch(videoUrl, {
        headers: { 'User-Agent': 'BehvioStudio/1.5 (contact@behvio.app)' },
      });
      if (!res.ok) throw new Error(`Video indirilemedi (HTTP ${res.status})`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(localFile, buf);
    }

    const kind: 'video' | 'gif' = ext === 'gif' ? 'gif' : 'video';
    await launchWallpaperWindow(title, localFile, kind, targetDisplayId);
    return { ok: true, message: `${title} canlı video duvar kağıdı olarak uygulandı!`, state: getWallpaperState() };
  } catch (err) {
    return {
      ok: false,
      message: `Canlı video uygulanamadı: ${err instanceof Error ? err.message : String(err)}`,
      state: getWallpaperState(),
    };
  }
}

function ensureShaderHtml(shaderId: string): string {
  const safeId = shaderId.replace(/[^a-z0-9_-]/gi, '') || 'galaxy';
  const shaderPath = getCacheDir('wallpapers', `behvio_shader_${safeId}.html`);
  fs.mkdirSync(path.dirname(shaderPath), { recursive: true });
  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body, canvas { margin: 0; padding: 0; width: 100vw; height: 100vh; overflow: hidden; background: #03050a; display: block; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<script>
const mode = ${JSON.stringify(safeId)};
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, paused = false, t = 0;
function resize() { W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight; }
window.addEventListener('resize', resize);
resize();
window.__behvioPause = (p) => { paused = Boolean(p); };
window.__behvioSetMuted = () => {};

const pts = Array.from({ length: 180 }, () => ({
  x: Math.random(), y: Math.random(), z: Math.random() * 1.5 + 0.3,
  vx: (Math.random() - 0.5) * 0.002, vy: (Math.random() - 0.5) * 0.002,
  s: Math.random() * 2.5 + 0.8, h: Math.random() * 360
}));
const cols = Array.from({ length: 120 }, () => Math.random() * -80);

function draw() {
  if (!paused) {
    t += 0.016;
    if (mode === 'matrix') {
      ctx.fillStyle = 'rgba(2, 8, 5, 0.14)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#10f58c';
      ctx.font = 'bold 16px monospace';
      const step = Math.max(14, Math.floor(W / cols.length));
      for (let i = 0; i < cols.length; i++) {
        const ch = String.fromCharCode(0x30A0 + Math.floor(Math.random() * 96));
        ctx.fillText(ch, i * step, cols[i] * 18);
        if (cols[i] * 18 > H && Math.random() > 0.96) cols[i] = 0;
        cols[i] += 0.75;
      }
    } else if (mode === 'synthwave' || mode === 'cybergrid') {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, mode === 'cybergrid' ? '#04081a' : '#120326');
      g.addColorStop(0.55, mode === 'cybergrid' ? '#071d3a' : '#3b0b59');
      g.addColorStop(1, '#05020b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const hy = H * 0.54;
      if (mode === 'synthwave') {
        const sun = ctx.createRadialGradient(W/2, hy - 70, 10, W/2, hy - 70, 160);
        sun.addColorStop(0, '#fff275'); sun.addColorStop(0.5, '#ff4d8d'); sun.addColorStop(1, 'rgba(255,0,128,0)');
        ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(W/2, hy - 70, 160, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = mode === 'cybergrid' ? 'rgba(0, 235, 255, 0.45)' : 'rgba(255, 60, 220, 0.48)';
      ctx.lineWidth = 1.2;
      for (let i = -14; i <= 14; i++) {
        ctx.beginPath(); ctx.moveTo(W/2 + i * 40, hy); ctx.lineTo(W/2 + i * 260, H); ctx.stroke();
      }
      for (let j = 0; j < 18; j++) {
        const p = ((j / 18 + t * 0.12) % 1);
        const y = hy + Math.pow(p, 2.2) * (H - hy);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
    } else if (mode === 'aurora' || mode === 'plasma' || mode === 'ocean') {
      ctx.fillStyle = mode === 'ocean' ? '#02101c' : '#040714';
      ctx.fillRect(0, 0, W, H);
      const bands = 6;
      for (let b = 0; b < bands; b++) {
        ctx.beginPath();
        const baseY = H * (0.25 + b * 0.11);
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 24) {
          const y = baseY + Math.sin(x * 0.004 + t * (0.7 + b * 0.15) + b) * 70 + Math.cos(x * 0.009 - t * 0.5) * 35;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W, H);
        ctx.closePath();
        const hue = mode === 'ocean' ? (190 + b * 8) : mode === 'plasma' ? ((t * 25 + b * 45) % 360) : (135 + b * 24);
        ctx.fillStyle = \`hsla(\${hue}, 85%, 52%, 0.16)\`;
        ctx.fill();
      }
    } else if (mode === 'rain') {
      ctx.fillStyle = 'rgba(5, 10, 22, 0.25)';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(110, 210, 255, 0.55)';
      ctx.lineWidth = 1.4;
      for (const p of pts) {
        p.y += 0.018 * p.z;
        p.x -= 0.002 * p.z;
        if (p.y > 1) { p.y = 0; p.x = Math.random(); }
        if (p.x < 0) p.x = 1;
        ctx.beginPath();
        ctx.moveTo(p.x * W, p.y * H);
        ctx.lineTo(p.x * W - 6, p.y * H + 26 * p.z);
        ctx.stroke();
      }
    } else if (mode === 'ember' || mode === 'goldendust') {
      ctx.fillStyle = mode === 'ember' ? 'rgba(18, 4, 2, 0.2)' : 'rgba(8, 8, 12, 0.2)';
      ctx.fillRect(0, 0, W, H);
      for (const p of pts) {
        p.y -= 0.0025 * p.z;
        p.x += Math.sin(t + p.h) * 0.0008;
        if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
        const r = p.s * 2.2;
        ctx.fillStyle = mode === 'ember' ? \`rgba(255, \${100 + Math.floor(p.z * 80)}, 20, 0.85)\` : \`rgba(255, 212, 85, 0.8)\`;
        ctx.beginPath(); ctx.arc(p.x * W, p.y * H, r, 0, Math.PI * 2); ctx.fill();
      }
    } else if (mode === 'crimsonmoon') {
      const g = ctx.createRadialGradient(W * 0.5, H * 0.42, 40, W * 0.5, H * 0.42, H * 0.7);
      g.addColorStop(0, '#450618'); g.addColorStop(0.5, '#14030c'); g.addColorStop(1, '#040206');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const pulse = 130 + Math.sin(t * 0.8) * 8;
      const m = ctx.createRadialGradient(W * 0.5, H * 0.42, 10, W * 0.5, H * 0.42, pulse);
      m.addColorStop(0, '#ff4d6d'); m.addColorStop(0.7, '#990f2b'); m.addColorStop(1, 'rgba(153,15,43,0)');
      ctx.fillStyle = m; ctx.beginPath(); ctx.arc(W * 0.5, H * 0.42, pulse, 0, Math.PI * 2); ctx.fill();
      for (const p of pts) {
        p.x = (p.x + 0.0003 * p.z) % 1;
        ctx.fillStyle = 'rgba(255, 210, 220, 0.6)';
        ctx.fillRect(p.x * W, p.y * H, p.s, p.s);
      }
    } else {
      // galaxy & starfield warp
      ctx.fillStyle = 'rgba(3, 5, 14, 0.28)';
      ctx.fillRect(0, 0, W, H);
      const cx = W / 2, cy = H / 2;
      for (const p of pts) {
        if (mode === 'starfield') {
          p.z -= 0.008;
          if (p.z <= 0.05) { p.x = Math.random(); p.y = Math.random(); p.z = 1.6; }
          const sx = cx + ((p.x - 0.5) * W) / p.z;
          const sy = cy + ((p.y - 0.5) * H) / p.z;
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath(); ctx.arc(sx, sy, Math.max(0.8, 2.8 - p.z), 0, Math.PI * 2); ctx.fill();
        } else {
          const ang = Math.atan2(p.y - 0.5, p.x - 0.5) + 0.004 * p.z;
          const rad = Math.hypot(p.x - 0.5, p.y - 0.5);
          p.x = 0.5 + Math.cos(ang) * rad;
          p.y = 0.5 + Math.sin(ang) * rad;
          ctx.fillStyle = \`hsla(\${(p.h + t * 20) % 360}, 90%, 72%, 0.85)\`;
          ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.s * 1.3, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }
  requestAnimationFrame(draw);
}
draw();
</script>
</body>
</html>`;
  fs.writeFileSync(shaderPath, html, 'utf-8');
  return shaderPath;
}

export async function applyBuiltinShaderWallpaper(
  shaderId: string,
  title: string,
  targetDisplayId: number | 'all' = 'all'
): Promise<{ ok: boolean; message: string; state: WallpaperState }> {
  try {
    const htmlPath = ensureShaderHtml(shaderId);
    const fileUrl = `file:///${htmlPath.replace(/\\/g, '/')}`;
    await launchWallpaperWindow(title, fileUrl, 'web', targetDisplayId);
    return { ok: true, message: `${title} (60 FPS Canlı GPU Sahnesi) uygulandı!`, state: getWallpaperState() };
  } catch (err) {
    return {
      ok: false,
      message: `Canlı sahne uygulanamadı: ${err instanceof Error ? err.message : String(err)}`,
      state: getWallpaperState(),
    };
  }
}

export async function applyStaticWallpaper(
  imageUrl: string,
  title: string
): Promise<{ ok: boolean; message: string }> {
  try {
    stopWallpaper();
    const res = await net.fetch(imageUrl, { headers: { 'User-Agent': 'BehvioStudio/1.3' } });
    if (!res.ok) return { ok: false, message: `Görsel indirilemedi (${res.status})` };
    const ext = imageUrl.toLowerCase().includes('.png') ? 'png' : 'jpg';
    const dest = getCacheDir('wallpapers', `static_${Date.now()}.${ext}`);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));

    const ps = `
      Add-Type @"
        using System.Runtime.InteropServices;
        public class BehvioStaticWp {
          [DllImport("user32.dll", CharSet=CharSet.Unicode)]
          public static extern bool SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
        }
"@
      [BehvioStaticWp]::SystemParametersInfo(20, 0, '${dest.replace(/'/g, "''")}', 3) | Out-Null
    `;
    await runPowerShellUtf8(ps, 6000);
    return { ok: true, message: `${title} masaüstü duvar kağıdı olarak ayarlandı!` };
  } catch (err) {
    return {
      ok: false,
      message: `Duvar kağıdı ayarlanamadı: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export function stopWallpaper(targetDisplayId: number | 'all' = 'all'): WallpaperState {
  if (targetDisplayId === 'all') {
    if (pauseTimer) {
      clearInterval(pauseTimer);
      pauseTimer = null;
    }
    isPausedByGame = false;
    for (const w of wpWindows.values()) {
      if (!w.isDestroyed()) {
        try {
          w.destroy();
        } catch {}
      }
    }
    wpWindows.clear();
  } else {
    const w = wpWindows.get(targetDisplayId);
    if (w && !w.isDestroyed()) {
      try {
        w.destroy();
      } catch {}
    }
    wpWindows.delete(targetDisplayId);
  }
  currentState = { ...currentState, active: wpWindows.size > 0, pausedByGame: false };
  saveState(currentState);
  return getWallpaperState();
}
