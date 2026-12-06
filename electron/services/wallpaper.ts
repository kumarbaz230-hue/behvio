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
        webSecurity: false,
      },
    });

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
      { headers: { 'User-Agent': 'BehvioStudio/1.4' } }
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
  topic = 'Ataturk'
): Promise<{
  ok: boolean;
  items: Array<{ id: string; title: string; thumbUrl: string; fullUrl: string; resolution: string }>;
}> {
  try {
    const q = encodeURIComponent(topic.trim() || 'Ataturk');
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${q}&gsrnamespace=6&gsrlimit=36&prop=imageinfo&iiprop=url|size&iiurlwidth=640&format=json`;
    const res = await net.fetch(url, { headers: { 'User-Agent': 'BehvioStudio/1.4 (contact@behvio.app)' } });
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
            }>;
          }
        >;
      };
    };
    const pages = Object.values(json.query?.pages || {});
    const items = pages
      .map((p) => {
        const info = p.imageinfo?.[0];
        if (!info?.url || !/\.(jpg|jpeg|png|webp)(\?|$)/i.test(info.url)) return null;
        if ((info.width || 0) < 800 || (info.height || 0) < 500) return null;
        return {
          id: String(p.pageid),
          title: (p.title || 'HD Wallpaper').replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '').slice(0, 48),
          thumbUrl: info.thumburl || info.url,
          fullUrl: info.url,
          resolution: `${info.width}x${info.height}`,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    return { ok: true, items };
  } catch {
    return { ok: false, items: [] };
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
