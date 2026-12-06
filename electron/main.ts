import {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  net,
  Notification,
  session,
  shell,
  Tray,
} from 'electron';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { getAppDataRoot, getCacheDir } from './paths';
import {
  cleanShaderCache,
  getLiveTelemetry,
  getStaticHardwareInfo,
  runHardwareAudit,
} from './services/hardware';
import {
  addCustomGamePath,
  boostAndLaunchGame,
  cancelActiveCompression,
  compressGameFolderLive,
  scanInstalledGames,
} from './services/games';
import {
  backupUpscalerDll,
  downloadAndApplyManifestDll,
  fetchUpscalerManifest,
  restoreUpscalerDll,
  scanUpscalers,
  swapUpscalerDll,
} from './services/upscaler';
import {
  getBoosterState,
  lowerBackgroundPriority,
  scanCrashDetective,
  toggleGameMode,
  toggleLaptopCoolMode,
} from './services/booster';
import {
  disableDpiBypass,
  disablePingStabilizer,
  enableDpiBypass,
  enablePingStabilizer,
  flushDnsCache,
  getNetworkStatus,
  optimizeCountryRoute,
  pickWireGuardConf,
  pingGameServers,
  resetCountryRoute,
  runNetShieldDiagnostics,
} from './services/network';
import {
  getFrameGenEnvironment,
  restoreScaledWindow,
  scaleForegroundWindow,
  setFrameGenMetricsListener,
  startHudOverlay,
  stopHudOverlay,
} from './services/framegen';
import {
  getDesktopSourceId,
  getRemoteIdentity,
  injectRemoteInput,
  regenerateRemotePassword,
  stopRemoteInput,
} from './services/remote';
import {
  getAdBlockStatus,
  getMacroStatus,
  launchRemoteDesktop,
  recoverMediaFiles,
  runErrorRepair,
  scanDeletedMedia,
  scanSystemErrors,
  startMacroEngine,
  stopMacroEngine,
  toggleAdBlock,
} from './services/toolbox';
import {
  applyBuiltinShaderWallpaper,
  applyCommunityWallpaper,
  applyRemoteVideoWallpaper,
  applyStaticWallpaper,
  fetchCommunityWallpapers,
  getWallpaperState,
  listWallpaperDisplays,
  pickAndApplyLocalWallpaper,
  searchOnlineLiveVideos,
  searchRedditWallpapers,
  searchWallhaven,
  setWallpaperSettings,
  stopWallpaper,
} from './services/wallpaper';
import {
  applyProGamingBundle,
  cleanJunkCategories,
  getGamingTweaks,
  listStartupApps,
  purgeStandbyRam,
  scanJunkCategories,
  setGamingTweak,
  shutdownOptimizer,
  toggleStartupApp,
} from './services/optimizer';
import {
  executeForceRemove,
  listInstalledPrograms,
  previewForceRemove,
  runStandardUninstall,
} from './services/uninstaller';
import {
  installAutoPatch,
  installCommunityPatch,
  installLocalArchivePatch,
  scanAutoPatchGames,
  searchCommunityPatches,
  uninstallAutoPatch,
  uninstallCommunityPatch,
} from './services/autopatch';
import {
  ForceRemovePreview,
  FrameGenOptions,
  InstalledGame,
  InstalledProgramItem,
  StartupAppItem,
} from './types';

// In local dev on this machine, keep userData on D:\Behvio so C:\ stays untouched;
// in packaged builds on any user's PC, use OS-standard %APPDATA%\Behvio.
if (!app.isPackaged) {
  app.setPath('userData', 'D:\\Behvio\\.cache\\userData');
}

let mainWindow: BrowserWindow | null = null;
let appTray: Tray | null = null;
let isQuitting = false;
let cachedGames: InstalledGame[] = [];

function createWindow() {
  const iconCandidate = path.join(__dirname, '..', 'build', 'icon.ico');
  const icon = fs.existsSync(iconCandidate) ? iconCandidate : undefined;

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    frame: false,
    show: false,
    backgroundColor: '#06080f',
    title: 'Behvio — PC Gaming Performance Studio',
    icon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, navUrl) => {
    const allowedDev = devUrl && navUrl.startsWith(devUrl);
    const allowedFile = navUrl.startsWith('file:///');
    if (!allowedDev && !allowedFile) {
      event.preventDefault();
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

function safeSendToMain(channel: string, ...args: unknown[]) {
  try {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send(channel, ...args);
    }
  } catch {
    // ignore destroyed window sends during shutdown/update
  }
}

  mainWindow.on('minimize', () => safeSendToMain('window:idle', true));
  mainWindow.on('restore', () => safeSendToMain('window:idle', false));
  mainWindow.on('blur', () => safeSendToMain('window:idle', true));
  mainWindow.on('focus', () => safeSendToMain('window:idle', false));

  setFrameGenMetricsListener((metrics) => {
    safeSendToMain('framegen:metrics', metrics);
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting && getWallpaperState().active) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    stopHudOverlay();
    stopWallpaper();
    stopRemoteInput();
    shutdownOptimizer();
  });

  if (!appTray) {
    try {
      const iconPath = app.isPackaged
        ? path.join(process.resourcesPath, 'app.asar', 'build', 'icon.ico')
        : path.join(app.getAppPath(), 'build', 'icon.ico');
      const icon = nativeImage.createFromPath(iconPath);
      appTray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon);
      appTray.setToolTip('Behvio — Oyun Performans Stüdyosu');
      const trayMenu = Menu.buildFromTemplate([
        {
          label: 'Behvio Penceresini Göster',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.show();
              mainWindow.focus();
            }
          },
        },
        {
          label: 'OSD Göstergesini Aç (Şeffaf)',
          click: () => startHudOverlay({ showFps: true, hudStyle: 'transparent', hudClickThrough: true }),
        },
        {
          label: 'OSD Göstergesini Kapat',
          click: () => stopHudOverlay(),
        },
        { type: 'separator' },
        {
          label: 'Çıkış',
          click: () => {
            isQuitting = true;
            stopHudOverlay();
            stopWallpaper();
            stopRemoteInput();
            app.quit();
          },
        },
      ]);
      appTray.setContextMenu(trayMenu);
      appTray.on('double-click', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.show();
          mainWindow.focus();
        }
      });
    } catch {
      // ignore tray init errors
    }
  }
}

function isNewerVersion(remoteTag: string, currentVer: string): boolean {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('.')
      .map((n) => parseInt(n.replace(/\D.*$/, ''), 10) || 0);
  const r = parse(remoteTag);
  const c = parse(currentVer);
  const len = Math.max(r.length, c.length);
  for (let i = 0; i < len; i++) {
    const rv = r[i] ?? 0;
    const cv = c[i] ?? 0;
    if (rv > cv) return true;
    if (rv < cv) return false;
  }
  return false;
}

function sendUpdaterStatus(payload: {
  state: 'checking' | 'available' | 'latest' | 'downloading' | 'error';
  message: string;
  version?: string;
  downloadUrl?: string;
  percent?: number;
}) {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send('updater:status', payload);
  }
  if (payload.state === 'available' && Notification.isSupported()) {
    try {
      const n = new Notification({
        title: `Behvio Yeni Güncelleme Hazır (v${payload.version || ''})`,
        body: 'Yeni özellikler ve düzeltmeler mevcut. Güncellemek için Behvio’yu aç.',
      });
      n.on('click', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.show();
          mainWindow.focus();
        }
      });
      n.show();
    } catch {
      // ignore
    }
  }
}

async function checkGithubReleaseUpdate(): Promise<{
  ok: boolean;
  state: 'available' | 'latest' | 'error';
  message: string;
  version?: string;
  downloadUrl?: string;
}> {
  sendUpdaterStatus({ state: 'checking', message: 'Güncellemeler kontrol ediliyor...' });
  try {
    const currentVer = app.getVersion();
    let remoteTag = '';
    let downloadUrl = '';

    // 1. Primary: Rate-limit-free GitHub web redirect (https://github.com/kumarbaz230-hue/behvio/releases/latest)
    try {
      const webRes = await net.fetch('https://github.com/kumarbaz230-hue/behvio/releases/latest', {
        method: 'HEAD',
        redirect: 'follow',
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache',
          'User-Agent': 'Behvio-Updater',
        },
      });
      const match = webRes.url.match(/\/releases\/tag\/([^/?#]+)/i);
      if (match && match[1]) {
        remoteTag = decodeURIComponent(match[1]).trim();
        const verNoV = remoteTag.replace(/^v/i, '');
        downloadUrl = `https://github.com/kumarbaz230-hue/behvio/releases/download/${remoteTag}/Behvio-Setup-${verNoV}.exe`;
      }
    } catch {
      // fallback below
    }

    // 2. Fallback: GitHub REST API
    if (!remoteTag) {
      const apiRes = await net.fetch(
        'https://api.github.com/repos/kumarbaz230-hue/behvio/releases/latest',
        {
          cache: 'no-store',
          headers: {
            Accept: 'application/vnd.github+json',
            'Cache-Control': 'no-cache',
            'User-Agent': 'Behvio-Updater',
          },
        }
      );
      if (!apiRes.ok) {
        const msg = 'Güncelleme sunucusuna şu an ulaşılamadı.';
        sendUpdaterStatus({ state: 'error', message: msg });
        return { ok: false, state: 'error', message: msg };
      }
      const release = (await apiRes.json()) as {
        tag_name?: string;
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      };
      remoteTag = String(release.tag_name || '').trim();
      const setupAsset = (release.assets || []).find(
        (a) => typeof a.name === 'string' && /\.exe$/i.test(a.name) && a.browser_download_url
      );
      downloadUrl = setupAsset?.browser_download_url || '';
    }

    const remoteVer = remoteTag.replace(/^v/i, '');
    if (remoteVer && isNewerVersion(remoteVer, currentVer) && downloadUrl) {
      const msg = `Yeni güncelleme mevcut: v${remoteVer} (Mevcut: v${currentVer})`;
      sendUpdaterStatus({
        state: 'available',
        message: msg,
        version: remoteVer,
        downloadUrl,
      });
      return {
        ok: true,
        state: 'available',
        message: msg,
        version: remoteVer,
        downloadUrl,
      };
    }

    const msg = `En güncel sürümü kullanıyorsun (v${currentVer}).`;
    sendUpdaterStatus({ state: 'latest', message: msg, version: currentVer });
    return { ok: true, state: 'latest', message: msg, version: currentVer };
  } catch {
    const msg = 'Güncelleme kontrolü yapılamadı (internet bağlantını kontrol et).';
    sendUpdaterStatus({ state: 'error', message: msg });
    return { ok: false, state: 'error', message: msg };
  }
}

async function downloadAndLaunchUpdate(
  downloadUrl: string,
  version: string
): Promise<{ ok: boolean; message: string }> {
  try {
    if (!/^https:\/\/(github\.com|objects\.githubusercontent\.com)\//i.test(downloadUrl)) {
      return { ok: false, message: 'Geçersiz güncelleme bağlantısı.' };
    }
    const updatesDir = getCacheDir('updates');
    fs.mkdirSync(updatesDir, { recursive: true });
    const safeVer = version.replace(/[^0-9A-Za-z._-]/g, '');
    const outPath = path.join(updatesDir, `Behvio-Setup-${safeVer || 'latest'}.exe`);

    sendUpdaterStatus({
      state: 'downloading',
      message: `Behvio v${version} indiriliyor... %0`,
      version,
      percent: 0,
    });

    const res = await net.fetch(downloadUrl, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Behvio-Updater' },
    });
    if (!res.ok || !res.body) {
      const msg = `Güncelleme indirilemedi (HTTP ${res.status}).`;
      sendUpdaterStatus({ state: 'error', message: msg });
      return { ok: false, message: msg };
    }

    const total = Number(res.headers.get('content-length') || 0);
    const reader = res.body.getReader();
    const tmpPath = `${outPath}.part`;
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
    const ws = fs.createWriteStream(tmpPath);
    let received = 0;
    let lastPct = -1;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        if (!ws.write(Buffer.from(value))) {
          await new Promise<void>((r) => ws.once('drain', () => r()));
        }
        received += value.byteLength;
        if (total > 0) {
          const pct = Math.min(100, Math.round((received / total) * 100));
          if (pct !== lastPct && (pct % 5 === 0 || pct === 100)) {
            lastPct = pct;
            sendUpdaterStatus({
              state: 'downloading',
              message: `Behvio v${version} indiriliyor... %${pct}`,
              version,
              percent: pct,
            });
          }
        }
      }
    }
    // Wait for 'close' (OS file handle released), not just 'finish' — otherwise Windows
    // returns ERROR_SHARING_VIOLATION when we try to execute the installer.
    await new Promise<void>((resolve, reject) => {
      ws.once('close', () => resolve());
      ws.once('error', reject);
      ws.end();
    });

    const size = fs.statSync(tmpPath).size;
    if (size < 10_000_000 || (total > 0 && size !== total)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {}
      const msg = `Güncelleme dosyası eksik indi (${Math.round(size / 1048576)} MB). Lütfen tekrar dene.`;
      sendUpdaterStatus({ state: 'error', message: msg });
      return { ok: false, message: msg };
    }
    try {
      if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
    } catch {}
    fs.renameSync(tmpPath, outPath);

    // Remove older downloaded installers
    try {
      for (const f of fs.readdirSync(updatesDir)) {
        const full = path.join(updatesDir, f);
        if (full !== outPath && /^Behvio-Setup-.*\.exe(\.part)?$/i.test(f)) {
          try {
            fs.unlinkSync(full);
          } catch {}
        }
      }
    } catch {}

    sendUpdaterStatus({
      state: 'downloading',
      message: `Behvio v${version} indirildi — kurulum başlatılıyor...`,
      version,
      percent: 100,
    });

    // Fully detached launcher: wscript (hidden) -> cmd waits for Behvio to exit, stops services,
    // kills helpers, then starts the installer. Survives Behvio's own process exit.
    const tempDir = app.getPath('temp');
    const cmdPath = path.join(tempDir, 'behvio_update_run.cmd');
    const vbsPath = path.join(tempDir, 'behvio_update_run.vbs');
    const logPath = path.join(tempDir, 'behvio_update_run.log');
    const cmdBody = [
      '@echo off',
      'chcp 65001 >nul',
      `echo [%date% %time%] updater started > "${logPath}"`,
      'ping 127.0.0.1 -n 3 >nul',
      'sc.exe stop GoodbyeDPI >nul 2>&1',
      'taskkill /F /IM Behvio.exe >nul 2>&1',
      'for %%P in (behvio-netshield.exe goodbyedpi.exe Magpie.exe PresentMon.exe tun2socks.exe warp-plus.exe) do taskkill /F /IM %%P /T >nul 2>&1',
      'ping 127.0.0.1 -n 2 >nul',
      `echo [%date% %time%] launching installer >> "${logPath}"`,
      `start "" "${outPath}"`,
      `echo [%date% %time%] start exit=%errorlevel% >> "${logPath}"`,
      '',
    ].join('\r\n');
    fs.writeFileSync(cmdPath, cmdBody, 'utf-8');
    const vbsBody = `CreateObject("WScript.Shell").Run """${cmdPath}""", 0, False\r\n`;
    fs.writeFileSync(vbsPath, vbsBody, 'utf-8');

    let launched = false;
    try {
      const child = spawn('wscript.exe', [vbsPath], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.on('error', () => {});
      child.unref();
      launched = true;
    } catch {
      launched = false;
    }
    if (!launched) {
      spawn('cmd.exe', ['/c', 'start', '""', '/min', cmdPath], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      }).unref();
    }

    setTimeout(() => {
      isQuitting = true;
      setFrameGenMetricsListener(() => {});
      mainWindow = null;
      try {
        stopHudOverlay();
      } catch {}
      try {
        stopWallpaper();
      } catch {}
      try {
        stopRemoteInput();
      } catch {}
      try {
        shutdownOptimizer();
      } catch {}
      app.exit(0);
    }, 800);
    return { ok: true, message: 'Uygulama kapatılıyor ve yeni sürüm kurulumu başlatılıyor...' };
  } catch (err) {
    const msg = `Güncelleme hatası: ${err instanceof Error ? err.message : String(err)}`;
    sendUpdaterStatus({ state: 'error', message: msg });
    return { ok: false, message: msg };
  }
}

function setupAutoUpdater() {
  setTimeout(() => {
    checkGithubReleaseUpdate().catch(() => {});
  }, 2500);
  setInterval(() => {
    checkGithubReleaseUpdate().catch(() => {});
  }, 1000 * 60 * 30);
}

app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');

app.whenReady().then(() => {
  session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
    desktopCapturer
      .getSources({ types: ['screen'] })
      .then((sources) => {
        if (sources[0]) callback({ video: sources[0] });
        else callback({});
      })
      .catch(() => callback({}));
  });
  createWindow();
  setupAutoUpdater();
  globalShortcut.register('CommandOrControl+Alt+S', () => {
    mainWindow?.webContents.send('framegen:hotkey');
  });
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  try { stopHudOverlay(); } catch {}
  try { stopWallpaper(); } catch {}
  try { stopRemoteInput(); } catch {}
  try { shutdownOptimizer(); } catch {}
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Window Controls
ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:minimizeToTray', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.hide();
  }
});
ipcMain.handle('window:maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.handle('window:close', () => mainWindow?.close());
ipcMain.handle('shell:openPath', async (_e, targetPath: string) => {
  if (typeof targetPath !== 'string' || !targetPath.trim()) return;
  const resolved = path.resolve(targetPath.trim());
  if (!fs.existsSync(resolved)) return;
  await shell.openPath(resolved);
});
ipcMain.handle('shell:getDataDir', async () => {
  const root = getAppDataRoot();
  fs.mkdirSync(root, { recursive: true });
  return root;
});
ipcMain.handle('shell:openExternal', async (_e, url: string) => {
  if (typeof url !== 'string' || !/^https:\/\//i.test(url.trim())) {
    throw new Error('Yalnızca güvenli HTTPS bağlantıları açılabilir.');
  }
  await shell.openExternal(url.trim());
});
ipcMain.handle('updater:check', async () => checkGithubReleaseUpdate());
ipcMain.handle(
  'updater:downloadAndInstall',
  async (_e, downloadUrl: string, version: string) => downloadAndLaunchUpdate(downloadUrl, version)
);

// Hardware & Audit
ipcMain.handle('hardware:getStatic', async (_e, force = false) => getStaticHardwareInfo(force));
ipcMain.handle('hardware:getLive', async () => getLiveTelemetry());
ipcMain.handle('hardware:runAudit', async () => runHardwareAudit());
ipcMain.handle('hardware:cleanShaderCache', async () => cleanShaderCache());

// Games & Live Compression
ipcMain.handle('games:scan', async () => {
  cachedGames = await scanInstalledGames();
  return cachedGames;
});
ipcMain.handle('games:addCustomFolder', async () => {
  if (!mainWindow) return { ok: false, message: 'Pencere bulunamadı.' };
  const picked = await dialog.showOpenDialog(mainWindow, {
    title: 'Oyun Klasörü Seç',
    properties: ['openDirectory'],
  });
  if (picked.canceled || picked.filePaths.length === 0) {
    return { ok: false, message: 'İptal edildi.' };
  }
  const addRes = addCustomGamePath(picked.filePaths[0]);
  if (addRes.ok) {
    cachedGames = await scanInstalledGames();
    return { ...addRes, games: cachedGames };
  }
  return addRes;
});
ipcMain.handle(
  'games:compress',
  async (_e, gameId: string, installPath: string, mode: 'LZX' | 'XPRESS8K' | 'UNCOMPRESS') =>
    compressGameFolderLive(gameId, installPath, mode, (ev) => {
      mainWindow?.webContents.send('games:compressProgress', ev);
    })
);
ipcMain.handle('games:cancelCompress', async () => cancelActiveCompression());
ipcMain.handle('games:boostAndLaunch', async (_e, game: InstalledGame) =>
  boostAndLaunchGame(game)
);

// Upscalers (DLSS Swapper live manifest + scan + download & swap)
ipcMain.handle('upscaler:scan', async () => {
  cachedGames = await scanInstalledGames();
  return scanUpscalers(cachedGames);
});
ipcMain.handle('upscaler:fetchManifest', async (_e, force = false) => fetchUpscalerManifest(force));
ipcMain.handle(
  'upscaler:downloadAndSwap',
  async (_e, targetPath: string, downloadUrl: string, version: string, hasAntiCheat: boolean) =>
    downloadAndApplyManifestDll(targetPath, downloadUrl, version, hasAntiCheat)
);
ipcMain.handle('upscaler:backup', async (_e, filePath: string) => backupUpscalerDll(filePath));
ipcMain.handle('upscaler:restore', async (_e, filePath: string) => restoreUpscalerDll(filePath));
ipcMain.handle('upscaler:pickAndSwap', async (_e, targetPath: string, hasAntiCheat: boolean) => {
  if (hasAntiCheat) {
    return {
      ok: false,
      message: 'Anti-Cheat Shield active. Multiplayer game DLLs are locked.',
    };
  }
  if (!mainWindow) return { ok: false, message: 'Window unavailable.' };
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select DLSS / FSR / XeSS DLL',
    filters: [{ name: 'DLL Files', extensions: ['dll'] }],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) {
    return { ok: false, message: 'Cancelled.' };
  }
  return swapUpscalerDll(targetPath, result.filePaths[0], hasAntiCheat);
});

// Frame Gen & Scaling Studio + Live FPS HUD Overlay
ipcMain.handle('framegen:getEnv', async () => getFrameGenEnvironment());
ipcMain.handle('framegen:scaleForeground', async (_e, options?: Partial<FrameGenOptions>) =>
  scaleForegroundWindow(options)
);
ipcMain.handle('framegen:restoreScaled', async () => restoreScaledWindow());
ipcMain.handle(
  'framegen:toggleHud',
  async (_e, show: boolean, options?: Partial<FrameGenOptions>) => {
    if (show) {
      await startHudOverlay({ ...options, showFps: true });
    } else {
      stopHudOverlay();
    }
    return { ok: true };
  }
);

// PC Optimizer (Junk cleaner, Startup manager, Gaming tweaks)
ipcMain.handle('optimizer:scanJunk', async () => scanJunkCategories());
ipcMain.handle('optimizer:cleanJunk', async (_e, ids: string[]) => cleanJunkCategories(ids));
ipcMain.handle('optimizer:listStartup', async () => listStartupApps());
ipcMain.handle('optimizer:toggleStartup', async (_e, item: StartupAppItem, enable: boolean) =>
  toggleStartupApp(item, enable)
);
ipcMain.handle('optimizer:getTweaks', async () => getGamingTweaks());
ipcMain.handle(
  'optimizer:setTweak',
  async (
    _e,
    key:
      | 'mouseAccel'
      | 'gameDvr'
      | 'gameMode'
      | 'timerRes'
      | 'mmcss'
      | 'networkThrottle'
      | 'powerThrottling'
      | 'hags'
      | 'tcpNoDelay',
    enableOpt: boolean
  ) => setGamingTweak(key, enableOpt)
);
ipcMain.handle('optimizer:purgeStandbyRam', async () => purgeStandbyRam());
ipcMain.handle('optimizer:applyProBundle', async () => applyProGamingBundle());

// Geek-style Uninstaller & Force Remover
ipcMain.handle('uninstaller:list', async () => listInstalledPrograms());
ipcMain.handle('uninstaller:standard', async (_e, prog: InstalledProgramItem) =>
  runStandardUninstall(prog)
);
ipcMain.handle('uninstaller:previewForce', async (_e, prog: InstalledProgramItem) =>
  previewForceRemove(prog)
);
ipcMain.handle('uninstaller:executeForce', async (_e, preview: ForceRemovePreview) =>
  executeForceRemove(preview)
);

// Booster & Crash Detective
ipcMain.handle('booster:getState', async () => getBoosterState());
ipcMain.handle('booster:toggleGameMode', async (_e, enable: boolean) => toggleGameMode(enable));
ipcMain.handle('booster:toggleLaptopCool', async (_e, enable: boolean) => toggleLaptopCoolMode(enable));
ipcMain.handle('booster:lowerPriority', async (_e, processName: string) =>
  lowerBackgroundPriority(processName)
);
ipcMain.handle('booster:scanCrashes', async () => scanCrashDetective());

// Network & Ping + Behvio NetShield + Country Route Optimizer
ipcMain.handle('network:pingServers', async () => pingGameServers());
ipcMain.handle('network:getStatus', async () => getNetworkStatus());
ipcMain.handle(
  'network:enableDpiBypass',
  async (_e, interfaceAlias: string, dpiMode: 'mode1' | 'mode2' | 'mode3' = 'mode1') =>
    enableDpiBypass(interfaceAlias, dpiMode)
);
ipcMain.handle('network:disableDpiBypass', async (_e, interfaceAlias: string) =>
  disableDpiBypass(interfaceAlias)
);
ipcMain.handle('network:enableStabilizer', async (_e, interfaceAlias: string) =>
  enablePingStabilizer(interfaceAlias)
);
ipcMain.handle('network:disableStabilizer', async (_e, interfaceAlias: string) =>
  disablePingStabilizer(interfaceAlias)
);
ipcMain.handle(
  'network:optimizeRoute',
  async (
    _e,
    regionId: string,
    interfaceAlias: string,
    useBackboneTunnel: boolean,
    vpnMode?: 'warp-scan' | 'country-cfon' | 'custom-wg',
    customWgPath?: string | null
  ) => optimizeCountryRoute(regionId, interfaceAlias, useBackboneTunnel, vpnMode, customWgPath)
);
ipcMain.handle('network:resetRoute', async (_e, interfaceAlias: string) =>
  resetCountryRoute(interfaceAlias)
);
ipcMain.handle('network:pickWgConf', async () => pickWireGuardConf(mainWindow));
ipcMain.handle('network:flushDns', async () => flushDnsCache());
ipcMain.handle('network:diagnoseNetShield', async () => runNetShieldDiagnostics());

// Live Wallpaper Studio (WorkerW Desktop Engine + Taiizor/Store Community Catalog)
ipcMain.handle('wallpaper:fetchCommunity', async (_e, force = false) =>
  fetchCommunityWallpapers(force)
);
ipcMain.handle('wallpaper:getState', async () => getWallpaperState());
ipcMain.handle('wallpaper:applyCommunity', async (_e, item, targetDisplayId: number | 'all' = 'all') =>
  applyCommunityWallpaper(item, targetDisplayId)
);
ipcMain.handle('wallpaper:pickLocal', async (_e, targetDisplayId: number | 'all' = 'all') =>
  pickAndApplyLocalWallpaper(mainWindow, targetDisplayId)
);
ipcMain.handle('wallpaper:setSettings', async (_e, opts) => setWallpaperSettings(opts));
ipcMain.handle('wallpaper:stop', async (_e, targetDisplayId: number | 'all' = 'all') =>
  stopWallpaper(targetDisplayId)
);
ipcMain.handle('wallpaper:listDisplays', async () => listWallpaperDisplays());
ipcMain.handle(
  'wallpaper:searchWallhaven',
  async (_e, query: string, page = 1, sorting: 'relevance' | 'toplist' | 'random' = 'relevance') =>
    searchWallhaven(query, page, sorting)
);
ipcMain.handle('wallpaper:searchReddit', async (_e, topic = 'Ataturk', page = 1) =>
  searchRedditWallpapers(topic, page)
);
ipcMain.handle('wallpaper:searchLiveVideos', async (_e, query = 'Space', page = 1) =>
  searchOnlineLiveVideos(query, page)
);
ipcMain.handle(
  'wallpaper:applyRemoteVideo',
  async (_e, videoUrl: string, title: string, targetDisplayId: number | 'all' = 'all') =>
    applyRemoteVideoWallpaper(videoUrl, title, targetDisplayId)
);
ipcMain.handle(
  'wallpaper:applyShader',
  async (_e, shaderId: string, title: string, targetDisplayId: number | 'all' = 'all') =>
    applyBuiltinShaderWallpaper(shaderId, title, targetDisplayId)
);
ipcMain.handle('wallpaper:applyStatic', async (_e, imageUrl: string, title: string) =>
  applyStaticWallpaper(imageUrl, title)
);

// Toolbox (AdBlock, Macro, Media Recovery, Error Fixer, Remote Desktop)
ipcMain.handle('toolbox:getAdBlockStatus', async () => getAdBlockStatus());
ipcMain.handle('toolbox:toggleAdBlock', async (_e, enable: boolean) => toggleAdBlock(enable));
ipcMain.handle('toolbox:getMacroStatus', async () => getMacroStatus());
ipcMain.handle('toolbox:startMacro', async (_e, opts) => startMacroEngine(opts));
ipcMain.handle('toolbox:stopMacro', async () => stopMacroEngine());
ipcMain.handle('toolbox:scanDeletedMedia', async () => scanDeletedMedia());
ipcMain.handle('toolbox:recoverMedia', async (_e, filePaths: string[]) =>
  recoverMediaFiles(filePaths, mainWindow)
);
ipcMain.handle('toolbox:scanErrors', async () => scanSystemErrors());
ipcMain.handle('toolbox:runRepair', async (_e, repairId) => runErrorRepair(repairId));
ipcMain.handle('toolbox:launchRemote', async (_e, connectId?: string) =>
  launchRemoteDesktop(connectId)
);

// Behvio Native Remote Desktop (WebRTC + Win32 Input)
ipcMain.handle('remote:getIdentity', async () => getRemoteIdentity());
ipcMain.handle('remote:regenPassword', async () => regenerateRemotePassword());
ipcMain.handle('remote:getSourceId', async () => getDesktopSourceId());
ipcMain.handle('remote:injectInput', async (_e, line: string) => injectRemoteInput(line));
ipcMain.handle('remote:stopInput', async () => stopRemoteInput());

// Auto-Patch Engine & Community Turkish Patch Catalog
ipcMain.handle('autopatch:scan', async () => {
  if (cachedGames.length === 0) {
    cachedGames = await scanInstalledGames();
  }
  return scanAutoPatchGames(cachedGames);
});
ipcMain.handle(
  'autopatch:install',
  async (
    _e,
    installPath: string,
    engineType: 'Unity-Mono' | 'Unity-IL2CPP',
    targetLang: string,
    hasAntiCheat: boolean
  ) => installAutoPatch(installPath, engineType, targetLang, hasAntiCheat)
);
ipcMain.handle('autopatch:uninstall', async (_e, installPath: string) =>
  uninstallAutoPatch(installPath)
);
ipcMain.handle('autopatch:searchCommunity', async (_e, gameQuery: string) => {
  if (cachedGames.length === 0) {
    cachedGames = await scanInstalledGames();
  }
  return searchCommunityPatches(gameQuery, cachedGames);
});
ipcMain.handle(
  'autopatch:installCommunityPatch',
  async (
    _e,
    patchId: number,
    patchName: string,
    downloadUrl: string,
    assetName: string,
    targetDir?: string
  ) => {
    let dest = targetDir;
    if (!dest) {
      if (!mainWindow) return { ok: false, message: 'Pencere bulunamadı.' };
      const picked = await dialog.showOpenDialog(mainWindow, {
        title: `${patchName} — Kurulacak Oyun Klasörünü Seç`,
        properties: ['openDirectory'],
      });
      if (picked.canceled || picked.filePaths.length === 0) {
        return { ok: false, message: 'Kurulum iptal edildi.' };
      }
      dest = picked.filePaths[0];
    }
    return installCommunityPatch(patchId, patchName, downloadUrl, assetName, dest);
  }
);
ipcMain.handle('autopatch:uninstallCommunityPatch', async (_e, patchId: number) =>
  uninstallCommunityPatch(patchId)
);
ipcMain.handle('autopatch:installLocalPatch', async (_e, targetDir: string, gameName: string) => {
  if (!mainWindow) return { ok: false, message: 'Pencere bulunamadı.' };
  const picked = await dialog.showOpenDialog(mainWindow, {
    title: `${gameName} — Yama Arşivi Seç (.zip, .rar, .7z)`,
    filters: [{ name: 'Yama Arşivleri', extensions: ['zip', 'rar', '7z'] }],
    properties: ['openFile'],
  });
  if (picked.canceled || picked.filePaths.length === 0) {
    return { ok: false, message: 'İptal edildi.' };
  }
  return installLocalArchivePatch(picked.filePaths[0], targetDir, gameName);
});
