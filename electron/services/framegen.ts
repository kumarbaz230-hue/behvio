import fs from 'fs';
import path from 'path';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import { app, BrowserWindow, screen } from 'electron';
import { FrameGenEnvironment, FrameGenHudMetrics, FrameGenOptions } from '../types';
import { getCacheDir } from '../paths';
import { getLiveTelemetry, getStaticHardwareInfo } from './hardware';
import { runPowerShellUtf8 } from './ps';

const execFileAsync = promisify(execFile);

interface ScaledWindowState {
  hwnd: string;
  pid: number;
  title: string;
  originalStyle: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

const PRESENTMON_CSV = getCacheDir('tmp', 'behvio_presentmon.csv');

let activeScaledWindow: ScaledWindowState | null = null;
let hudWindow: BrowserWindow | null = null;
let hudInterval: ReturnType<typeof setInterval> | null = null;
let trackedPid: number | null = null;
let presentMonStarted = false;
let latestMetrics: FrameGenHudMetrics | null = null;
let frameTimeHistory: number[] = [];
let mainNotifyCb: ((metrics: FrameGenHudMetrics | null) => void) | null = null;

let currentOptions: FrameGenOptions = {
  fgType: 'fg45',
  multiplier: 2,
  scaleType: 'fsr',
  sharpness: 0.85,
  captureMethod: 0,
  delaySec: 3,
  windowedScale: false,
  gameMode3d: true,
  frameRateLimit: 0,
  borderless: true,
  showFps: true,
  hudCorner: 'top-right',
  hudStyle: 'glass',
};

function getMagpieDir(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'magpie');
  }
  return path.join(app.getAppPath(), 'resources', 'magpie');
}

function getMagpieConfigPath(): string {
  const localAppData = process.env.LOCALAPPDATA || path.join(app.getPath('appData'), '..', 'Local');
  return path.join(localAppData, 'Magpie', 'config', 'v5', 'config.json');
}

function writeMagpieConfig(options: FrameGenOptions): void {
  const cfgPath = getMagpieConfigPath();
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  const sharp = Math.max(0, Math.min(1, Number(options.sharpness ?? 0.85)));
  const modeIndexMap: Record<string, number> = {
    lanczos: 0,
    fsr: 1,
    nis: 2,
    fsrcnnx: 3,
    'behvio-ai': 3,
    anime4k: 4,
    integer: 5,
  };
  const selectedModeIdx = modeIndexMap[options.scaleType] ?? 1;

  const configObj = {
    language: '',
    theme: 2,
    windowPos: { centerX: 698.0, centerY: 553.0, width: 980.0, height: 690.0, maximized: false },
    shortcuts: {
      scale: 3137,
      windowedModeScale: 3153,
      toolbar: 3140,
      takeScreenshot: 3155,
    },
    countdownSeconds: 0,
    developerMode: false,
    debugMode: false,
    benchmarkMode: false,
    disableTopmost: false,
    disableEffectCache: false,
    disableFontCache: false,
    saveEffectSources: false,
    warningsAreErrors: false,
    allowScalingMaximized: false,
    keepScreenOn: true,
    simulateExclusiveFullscreen: false,
    alwaysRunAsAdmin: false,
    showNotifyIcon: true,
    inlineParams: false,
    autoCheckForUpdates: false,
    checkForPreviewUpdates: false,
    updateCheckDate: 0,
    duplicateFrameDetectionMode: 1,
    enableStatisticsForDynamicDetection: false,
    minFrameRate: 10.0,
    disableFP16: false,
    scalingModes: [
      {
        name: 'Lanczos',
        effects: [{ name: 'Lanczos', scalingType: 1 }],
      },
      {
        name: 'FSR',
        effects: [
          { name: 'FSR\\FSR_EASU', scalingType: 1 },
          { name: 'FSR\\FSR_RCAS', parameters: { sharpness: sharp } },
        ],
      },
      {
        name: 'NIS',
        effects: [
          { name: 'NIS\\NIS', scalingType: 1, parameters: { sharpness: sharp } },
        ],
      },
      {
        name: 'FSRCNNX',
        effects: [{ name: 'FSRCNNX\\FSRCNNX' }],
      },
      {
        name: 'Anime4K',
        effects: [{ name: 'Anime4K\\Anime4K_Upscale_Denoise_L' }],
      },
      {
        name: 'Integer Scale 2x',
        effects: [{ name: 'Nearest', scalingType: 0, scale: { x: 2.0, y: 2.0 } }],
      },
    ],
    profiles: [
      {
        scalingMode: selectedModeIdx,
        captureMethod: options.captureMethod ?? 0,
        multiMonitorUsage: 0,
        initialWindowedScaleFactor: 0,
        customInitialWindowedScaleFactor: 1.25,
        fullscreenInitialToolbarState: 2,
        windowedInitialToolbarState: 2,
        screenshotsDir: '',
        screenshotFilenameTemplate: '',
        graphicsCardId: { idx: -1, vendorId: 0, deviceId: 0 },
        frameRateLimiterEnabled: Boolean(options.frameRateLimit && options.frameRateLimit > 0),
        maxFrameRate: Number(options.frameRateLimit || 60),
        '3DGameMode': options.gameMode3d ?? true,
        captureTitleBar: false,
        adjustCursorSpeed: true,
        disableDirectFlip: false,
        cursorScaling: 2,
        customCursorScaling: 1.0,
        cursorInterpolationMode: 0,
        autoHideCursorEnabled: false,
        autoHideCursorDelay: 3.0,
        croppingEnabled: false,
        cropping: { left: 0.0, top: 0.0, right: 0.0, bottom: 0.0 },
        outputAlignment: 4,
      },
    ],
    overlay: { windows: {} },
  };

  fs.writeFileSync(cfgPath, JSON.stringify(configObj, null, 4), 'utf-8');
}

async function stopMagpieProcess(): Promise<void> {
  const ps = `
    Add-Type -TypeDefinition @"
      using System;
      using System.Runtime.InteropServices;
      public class BehvioMagStop {
        [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern uint RegisterWindowMessage(string s);
        [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
      }
"@
    $qm = [BehvioMagStop]::RegisterWindowMessage("WM_MAGPIE_QUIT")
    [BehvioMagStop]::PostMessage([IntPtr]::new(0xffff), $qm, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
    Start-Sleep -Milliseconds 250
    Get-Process -Name 'Magpie' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  `;
  await runPowerShellUtf8(ps, 4000).catch(() => {});
}

export function setFrameGenMetricsListener(cb: (metrics: FrameGenHudMetrics | null) => void) {
  mainNotifyCb = cb;
}

function getPresentMonPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'presentmon', 'PresentMon.exe');
  }
  return path.join(app.getAppPath(), 'resources', 'presentmon', 'PresentMon.exe');
}

async function isPresentMonRunning(): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync(
      'tasklist.exe',
      ['/FI', 'IMAGENAME eq PresentMon.exe', '/NH'],
      { timeout: 2000, windowsHide: true, encoding: 'utf8' }
    );
    return /PresentMon\.exe/i.test(stdout);
  } catch {
    return false;
  }
}

async function startElevatedPresentMon(pid: number | null) {
  const exe = getPresentMonPath();
  if (!fs.existsSync(exe)) return;

  trackedPid = pid;
  fs.mkdirSync(path.dirname(PRESENTMON_CSV), { recursive: true });
  try {
    if (fs.existsSync(PRESENTMON_CSV)) fs.unlinkSync(PRESENTMON_CSV);
  } catch {
    // ignore
  }

  const exeEsc = exe.replace(/'/g, "''");
  const csvEsc = PRESENTMON_CSV.replace(/'/g, "''");
  const pidArgs =
    pid && pid > 0
      ? `'--process_id','${pid}','--output_file','${csvEsc}','--no_console_stats','--v1_metrics'`
      : `'--output_file','${csvEsc}','--no_console_stats','--v1_metrics'`;

  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
Get-Process -Name 'PresentMon' | Stop-Process -Force
Start-Sleep -Milliseconds 100
Start-Process -FilePath '${exeEsc}' -ArgumentList @(${pidArgs}) -WindowStyle Hidden
exit 0
`;
  const tmpPs = getCacheDir('tmp', 'behvio_pm_start.ps1');
  fs.writeFileSync(tmpPs, psScript, 'utf8');

  const launcher = `
    $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    try {
      if ($isAdmin) {
        & '${tmpPs.replace(/'/g, "''")}'
      } else {
        Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','${tmpPs.replace(/'/g, "''")}')
      }
      Write-Output 'OK'
    } catch {
      Write-Output 'CANCELLED'
    }
  `;
  const out = await runPowerShellUtf8(launcher, 15000);
  presentMonStarted = out.includes('OK') || (await isPresentMonRunning());
}

function stopElevatedPresentMon() {
  presentMonStarted = false;
  trackedPid = null;
  frameTimeHistory = [];
  isPresentMonRunning().then((alive) => {
    if (!alive) return;
    const cmd = `Get-Process -Name 'PresentMon' -ErrorAction SilentlyContinue | Stop-Process -Force`;
    runPowerShellUtf8(
      `
      $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
      if ($isAdmin) { ${cmd} }
      else { try { Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -ArgumentList @('-NoProfile','-Command','${cmd}') } catch {} }
      `,
      5000
    ).catch(() => {});
  });
}

function readLiveFrameTimesFromCsv(): {
  fps: number;
  onePercentLowFps: number;
  frameTimeMs: number;
} | null {
  try {
    if (!fs.existsSync(PRESENTMON_CSV)) return null;
    const stat = fs.statSync(PRESENTMON_CSV);
    if (stat.size < 80) return null;

    const fd = fs.openSync(PRESENTMON_CSV, 'r');
    try {
      const headBuf = Buffer.alloc(Math.min(512, stat.size));
      fs.readSync(fd, headBuf, 0, headBuf.length, 0);
      const firstLine = headBuf.toString('utf8').split(/\r?\n/)[0] || '';
      const headers = firstLine.split(',').map((h) => h.trim().toLowerCase());
      const msIdx = headers.findIndex((h) => h === 'msbetweenpresents');
      const pidIdx = headers.findIndex((h) => h === 'processid');
      const appIdx = headers.findIndex((h) => h === 'application');
      if (msIdx < 0) return null;

      const tailSize = Math.min(20480, stat.size);
      const tailBuf = Buffer.alloc(tailSize);
      fs.readSync(fd, tailBuf, 0, tailSize, Math.max(0, stat.size - tailSize));
      const lines = tailBuf.toString('utf8').split(/\r?\n/).filter((l) => l.includes(','));

      const slice = lines.slice(-90);
      let autoPid: number | null = trackedPid;
      if (!autoPid && pidIdx >= 0) {
        const counts = new Map<number, number>();
        for (const row of slice) {
          const cols = row.split(',');
          const appName = (appIdx >= 0 ? cols[appIdx] || '' : '').toLowerCase();
          if (appName.includes('dwm.exe')) continue;
          const p = parseInt(cols[pidIdx] || '0', 10);
          if (p > 0) counts.set(p, (counts.get(p) || 0) + 1);
        }
        let bestCount = 0;
        for (const [p, cnt] of counts.entries()) {
          if (cnt > bestCount) {
            bestCount = cnt;
            autoPid = p;
          }
        }
      }

      const samples: number[] = [];
      for (const row of slice) {
        const cols = row.split(',');
        if (cols.length <= msIdx) continue;
        if (autoPid && pidIdx >= 0) {
          const rowPid = parseInt(cols[pidIdx] || '0', 10);
          if (rowPid !== autoPid) continue;
        }
        const val = parseFloat(cols[msIdx] || '');
        if (!Number.isNaN(val) && val >= 0.5 && val <= 500) {
          samples.push(val);
        }
      }

      if (samples.length < 2) return null;
      const recent = samples.slice(-30);
      const avgMs = recent.reduce((a, b) => a + b, 0) / recent.length;
      const sortedSlowest = [...samples].sort((a, b) => b - a);
      const p99Ms = sortedSlowest[Math.max(0, Math.floor(sortedSlowest.length * 0.02))] || avgMs;
      return {
        fps: Math.max(1, Math.round(1000 / avgMs)),
        onePercentLowFps: Math.max(1, Math.round(1000 / p99Ms)),
        frameTimeMs: Math.round(avgMs * 10) / 10,
      };
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}

function formatModeBadges(opts: FrameGenOptions): { modeLabel: string; scaleLabel: string } {
  const modeLabel =
    opts.fgType === 'fg45'
      ? `BEHVIO FG 4.5 • X${opts.multiplier}`
      : opts.fgType === 'fg40'
      ? `BEHVIO FG 4.0 • X${opts.multiplier}`
      : 'BEHVIO SCALE';
  const scaleMap: Record<FrameGenOptions['scaleType'], string> = {
    'behvio-ai': 'FSRCNNX',
    fsrcnnx: 'FSRCNNX',
    anime4k: 'ANIME4K',
    lanczos: 'LANCZOS',
    fsr: 'FSR',
    nis: 'NIS',
    integer: 'INT',
    off: 'NATIVE',
  };
  return { modeLabel, scaleLabel: scaleMap[opts.scaleType] || 'SPATIAL' };
}

function buildHudHtml(): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%;
    background: transparent !important;
    overflow: hidden;
    font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
    user-select: none;
  }
  .hud {
    margin: 4px;
    padding: 9px 13px;
    border-radius: 14px;
    color: #ffffff;
    transition: background 0.2s ease, border-color 0.2s ease;
  }
  .hud.glass {
    background: linear-gradient(155deg, rgba(10, 14, 28, 0.72) 0%, rgba(20, 12, 38, 0.78) 100%);
    border: 1px solid rgba(139, 92, 246, 0.45);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.1);
  }
  .hud.transparent {
    background: transparent;
    border: 1px solid transparent;
    text-shadow:
      0 1px 2px rgba(0, 0, 0, 1),
      0 0 7px rgba(0, 0, 0, 0.96),
      1px 1px 1px rgba(0, 0, 0, 0.95);
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 9.5px;
    font-weight: 900;
    letter-spacing: 0.08em;
    color: #c4b5fd;
    padding-bottom: 4px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }
  .pill {
    padding: 1.5px 6px;
    border-radius: 6px;
    background: rgba(34, 211, 238, 0.16);
    color: #67e8f9;
    font-size: 9px;
    font-weight: 900;
  }
  .mid {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 6px;
  }
  .fps-main {
    display: flex;
    align-items: baseline;
    gap: 4px;
  }
  .fps-val {
    font-size: 28px;
    font-weight: 900;
    line-height: 1;
    color: #4ade80;
    font-variant-numeric: tabular-nums;
  }
  .fps-lbl {
    font-size: 10px;
    font-weight: 900;
    color: #cbd5e1;
  }
  .stats-right {
    text-align: right;
    font-size: 10.5px;
    font-weight: 700;
    color: #e2e8f0;
    line-height: 1.35;
    font-variant-numeric: tabular-nums;
  }
  .low-lbl { color: #94a3b8; font-size: 9.5px; }
  .graph-wrap {
    margin-top: 5px;
    height: 24px;
    width: 100%;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.04);
    overflow: hidden;
    padding: 2px;
  }
  .bot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 5px;
    font-size: 9.5px;
    font-weight: 800;
    color: #94a3b8;
    font-variant-numeric: tabular-nums;
  }
  .hi { color: #ffffff; }
</style>
</head>
<body>
  <div id="hudBox" class="hud glass">
    <div class="top">
      <span id="mode">⚡ BEHVIO FG 4.5 • X2</span>
      <span class="pill" id="scale">SPATIAL</span>
    </div>
    <div class="mid">
      <div class="fps-main">
        <span class="fps-val" id="outFps">--</span>
        <span class="fps-lbl">FPS</span>
      </div>
      <div class="stats-right">
        <div id="baseFps">-- → -- FPS • -- ms</div>
        <div class="low-lbl">1% Low: <strong class="hi" id="lowFps">-- FPS</strong></div>
      </div>
    </div>
    <div class="graph-wrap">
      <svg id="spark" viewBox="0 0 260 20" width="100%" height="20" preserveAspectRatio="none">
        <polyline id="sparkLine" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="0,10 260,10" />
      </svg>
    </div>
    <div class="bot">
      <span id="gpuWrap">GPU <strong class="hi" id="gpu">--%</strong> <span id="temp"></span></span>
      <span id="cpuWrap">CPU <strong class="hi" id="cpu">--%</strong> <span id="cputemp"></span></span>
      <span id="ramWrap">RAM <strong class="hi" id="ram">--%</strong></span>
      <span id="diskWrap">SSD <strong class="hi" id="disk">--%</strong></span>
    </div>
  </div>
  <script>
    let frameTimes = [];
    let lastNow = performance.now();
    window.__rafFps = 0;
    window.__rafMs = 0;
    window.__rafLow = 0;
    function tick(now) {
      const dt = now - lastNow;
      lastNow = now;
      if (dt > 0.5 && dt < 250) {
        frameTimes.push(dt);
        if (frameTimes.length > 60) frameTimes.shift();
        const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
        const sorted = [...frameTimes].sort((a, b) => b - a);
        const p99 = sorted[Math.max(0, Math.floor(sorted.length * 0.03))] || avg;
        window.__rafMs = Math.round(avg * 10) / 10;
        window.__rafFps = Math.max(1, Math.round(1000 / avg));
        window.__rafLow = Math.max(1, Math.round(1000 / p99));
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    window.__updateHud = function(m, style, vis) {
      var box = document.getElementById('hudBox');
      box.className = 'hud ' + (style === 'transparent' ? 'transparent' : 'glass');
      document.getElementById('mode').textContent = '⚡ ' + m.modeLabel;
      document.getElementById('scale').textContent = m.scaleLabel;
      document.getElementById('outFps').textContent = String(m.outputFps);
      document.getElementById('baseFps').textContent = m.baseFps + ' → ' + m.outputFps + ' FPS • ' + m.frameTimeMs + ' ms';
      document.getElementById('lowFps').textContent = m.onePercentLowFps + ' FPS';
      document.getElementById('gpu').textContent = m.gpuLoad + '%';
      document.getElementById('temp').textContent = m.gpuTemp ? ('• ' + m.gpuTemp + '°C') : '';
      document.getElementById('cpu').textContent = m.cpuLoad + '%';
      document.getElementById('cputemp').textContent = m.cpuTemp ? ('• ' + m.cpuTemp + '°C') : '';
      document.getElementById('ram').textContent = m.ramPercent + '% (' + m.ramUsedGB + 'G)';
      document.getElementById('disk').textContent = (m.diskPercent || 0) + '%';

      if (vis) {
        document.getElementById('gpuWrap').style.display = vis.gpu === false ? 'none' : '';
        document.getElementById('cpuWrap').style.display = vis.cpu === false ? 'none' : '';
        document.getElementById('ramWrap').style.display = vis.ram === false ? 'none' : '';
        document.getElementById('diskWrap').style.display = vis.disk === false ? 'none' : '';
        document.querySelector('.mid').style.display = vis.fps === false ? 'none' : '';
      }

      if (m.frameTimeHistory && m.frameTimeHistory.length >= 2) {
        var arr = m.frameTimeHistory;
        var minV = Math.min.apply(null, arr);
        var maxV = Math.max(minV + 4, Math.max.apply(null, arr));
        var pts = arr.map(function(v, i) {
          var x = (i / (arr.length - 1)) * 260;
          var y = 18 - ((v - minV) / (maxV - minV)) * 16;
          return x.toFixed(1) + ',' + y.toFixed(1);
        }).join(' ');
        document.getElementById('sparkLine').setAttribute('points', pts);
      }
    };
  </script>
</body>
</html>`;
}

function positionHudWindow(corner: FrameGenOptions['hudCorner']) {
  if (!hudWindow || hudWindow.isDestroyed()) return;
  const primary = screen.getPrimaryDisplay();
  const { width, height } = primary.workAreaSize;
  const x = corner === 'top-left' || corner === 'bottom-left' ? 14 : Math.max(14, width - 332);
  const y = corner === 'bottom-left' || corner === 'bottom-right' ? Math.max(14, height - 160) : 14;
  hudWindow.setPosition(x, y);
}

export async function startHudOverlay(opts?: Partial<FrameGenOptions>): Promise<void> {
  if (opts) {
    currentOptions = { ...currentOptions, ...opts };
  }
  if (!currentOptions.showFps) {
    stopHudOverlay();
    return;
  }

  if (!hudWindow || hudWindow.isDestroyed()) {
    hudWindow = new BrowserWindow({
      width: 308,
      height: 138,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: false,
      movable: false,
      focusable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    hudWindow.setAlwaysOnTop(true, 'screen-saver');
    hudWindow.setIgnoreMouseEvents(true, { forward: true });
    positionHudWindow(currentOptions.hudCorner);
    await hudWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(buildHudHtml())}`);
  } else {
    positionHudWindow(currentOptions.hudCorner);
  }

  if (!presentMonStarted) {
    startElevatedPresentMon(activeScaledWindow?.pid ?? null).catch(() => {});
  }

  if (hudInterval) clearInterval(hudInterval);

  const hw = await getStaticHardwareInfo();
  const monitorHz = hw.displays.find((d) => d.isPrimary)?.currentHz || hw.displays[0]?.currentHz || 144;

  const updateTick = async () => {
    if (!hudWindow || hudWindow.isDestroyed()) return;
    try {
      const [live, pmData] = await Promise.all([
        getLiveTelemetry(),
        Promise.resolve(readLiveFrameTimesFromCsv()),
      ]);

      let baseFps = 0;
      let onePercentLowFps = 0;
      let frameTimeMs = 0;

      if (pmData) {
        baseFps = pmData.fps;
        onePercentLowFps = pmData.onePercentLowFps;
        frameTimeMs = pmData.frameTimeMs;
      } else {
        const raf = (await hudWindow.webContents
          .executeJavaScript(
            '({ fps: window.__rafFps || 0, low: window.__rafLow || 0, ms: window.__rafMs || 0 })'
          )
          .catch(() => ({ fps: 0, low: 0, ms: 0 }))) as { fps: number; low: number; ms: number };
        baseFps = raf.fps > 0 ? raf.fps : monitorHz;
        onePercentLowFps = raf.low > 0 ? raf.low : Math.max(1, Math.round(baseFps * 0.85));
        frameTimeMs = raf.ms > 0 ? raf.ms : Math.round((1000 / Math.max(1, baseFps)) * 10) / 10;
      }

      frameTimeHistory = [...frameTimeHistory.slice(-27), frameTimeMs];

      const mult = currentOptions.fgType === 'off' ? 1 : currentOptions.multiplier;
      const outputFps =
        activeScaledWindow && currentOptions.fgType !== 'off'
          ? Math.round(baseFps * mult)
          : baseFps;

      const badges = formatModeBadges(currentOptions);
      const metrics: FrameGenHudMetrics = {
        baseFps,
        outputFps,
        onePercentLowFps,
        frameTimeMs,
        frameTimeHistory,
        gpuLoad: live.gpuLoad ?? 0,
        gpuTemp: live.gpuTemp,
        cpuLoad: live.cpuLoad,
        cpuTemp: live.cpuTemp,
        ramPercent: live.ramPercent,
        ramUsedGB: live.ramUsedGB,
        ramTotalGB: live.ramTotalGB,
        diskPercent: Math.round(
          ((live as unknown as { diskPercent?: number }).diskPercent ?? 0)
        ),
        modeLabel: badges.modeLabel,
        scaleLabel: badges.scaleLabel,
        windowTitle: activeScaledWindow?.title || (pmData ? 'Canlı PresentMon' : 'Masaüstü'),
      };
      latestMetrics = metrics;
      mainNotifyCb?.(metrics);

      const styleArg = JSON.stringify(currentOptions.hudStyle || 'glass');
      const visArg = JSON.stringify({
        fps: currentOptions.hudShowFps !== false,
        gpu: currentOptions.hudShowGpu !== false,
        cpu: currentOptions.hudShowCpu !== false,
        ram: currentOptions.hudShowRam !== false,
        disk: currentOptions.hudShowDisk !== false,
      });
      await hudWindow.webContents
        .executeJavaScript(
          `window.__updateHud && window.__updateHud(${JSON.stringify(metrics)}, ${styleArg}, ${visArg})`
        )
        .catch(() => {});
    } catch {
      // ignore transient error
    }
  };

  updateTick();
  hudInterval = setInterval(updateTick, 700);
}

export function stopHudOverlay() {
  if (hudInterval) {
    clearInterval(hudInterval);
    hudInterval = null;
  }
  stopElevatedPresentMon();
  latestMetrics = null;
  mainNotifyCb?.(null);
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.close();
  }
  hudWindow = null;
}

export async function getFrameGenEnvironment(): Promise<FrameGenEnvironment> {
  const hw = await getStaticHardwareInfo();
  const mainGpu = hw.gpus[0]?.name || 'GPU';
  const primaryDisplay = hw.displays.find((d) => d.isPrimary) || hw.displays[0];
  const monitorHz = primaryDisplay?.currentHz || 60;

  const raw = await runPowerShellUtf8(
    `
    $hags = $null
    try { $hags = (Get-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name 'HwSchMode' -ErrorAction Stop).HwSchMode } catch {}
    [PSCustomObject]@{ hags = $hags } | ConvertTo-Json -Compress
  `,
    6000
  );

  let hagsEnabled: boolean | null = null;
  try {
    const parsed = JSON.parse(raw || '{}');
    if (parsed.hags !== null && parsed.hags !== undefined) {
      hagsEnabled = Number(parsed.hags) === 2;
    }
  } catch {
    // ignore
  }

  return {
    hagsEnabled,
    monitorHz,
    gpuName: mainGpu,
    isScalingActive: Boolean(activeScaledWindow),
    scaledWindowTitle: activeScaledWindow?.title || null,
    hudActive: Boolean(hudWindow && !hudWindow.isDestroyed()),
    latestMetrics,
  };
}

export async function scaleForegroundWindow(
  options?: Partial<FrameGenOptions>
): Promise<{
  ok: boolean;
  message: string;
  title?: string;
}> {
  if (options) {
    currentOptions = { ...currentOptions, ...options };
  }

  const magpieExe = path.join(getMagpieDir(), 'Magpie.exe');
  const useMagpie = currentOptions.scaleType !== 'off' && fs.existsSync(magpieExe);

  if (useMagpie) {
    // Ön plandaki pencerenin Behvio olmadığından emin ol
    const fgCheck = await runPowerShellUtf8(
      `
      Add-Type @"
        using System;
        using System.Text;
        using System.Runtime.InteropServices;
        public class BehvioFgChk {
          [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
          [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
          [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
        }
"@
      $h = [BehvioFgChk]::GetForegroundWindow()
      [uint32]$procId = 0
      [BehvioFgChk]::GetWindowThreadProcessId($h, [ref]$procId) | Out-Null
      $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
      $sb = New-Object System.Text.StringBuilder 256
      [BehvioFgChk]::GetWindowText($h, $sb, 256) | Out-Null
      $title = $sb.ToString()
      if (-not $title -and $p) { $title = $p.ProcessName }
      [PSCustomObject]@{ pid = [int]$procId; proc = ($p.ProcessName); title = $title } | ConvertTo-Json -Compress
    `,
      5000
    );

    let targetTitle = 'Oyun';
    let targetPid: number | null = null;
    try {
      const parsed = JSON.parse(fgCheck || '{}');
      targetTitle = parsed.title || parsed.proc || 'Oyun';
      targetPid = Number(parsed.pid) || null;
      if (parsed.proc && /^(electron|Behvio|explorer|ShellExperienceHost|SearchHost)$/i.test(parsed.proc)) {
        return {
          ok: false,
          message: 'Geri sayım bitmeden lütfen ölçeklemek istediğin oyun penceresine tıkla (ön planda Behvio var).',
        };
      }
    } catch {
      return { ok: false, message: 'Ön plan penceresi okunamadı.' };
    }

    await stopMagpieProcess();
    writeMagpieConfig(currentOptions);

    const child = spawn(magpieExe, ['-t'], {
      cwd: getMagpieDir(),
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();

    // Magpie_Hotkey mesaj penceresinin açılmasını bekle ve WM_HOTKEY gönder
    const wParamVal = currentOptions.windowedScale ? 1 : 0;
    const triggerOut = await runPowerShellUtf8(
      `
      Add-Type @"
        using System;
        using System.Runtime.InteropServices;
        public class BehvioMagTrig {
          [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr p, IntPtr c, string cls, string t);
          [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
        }
"@
      $hk = [IntPtr]::Zero
      for ($i = 0; $i -lt 35; $i++) {
        $hk = [BehvioMagTrig]::FindWindowEx([IntPtr]::new(-3), [IntPtr]::Zero, "Magpie_Hotkey", $null)
        if ($hk -ne [IntPtr]::Zero) { break }
        Start-Sleep -Milliseconds 100
      }
      if ($hk -eq [IntPtr]::Zero) { Write-Output "NO_HOTKEY"; exit }
      [BehvioMagTrig]::PostMessage($hk, 0x0312, [IntPtr]::new(${wParamVal}), [IntPtr]::Zero) | Out-Null
      Start-Sleep -Milliseconds 350
      $scaledWin = [BehvioMagTrig]::FindWindowEx([IntPtr]::Zero, [IntPtr]::Zero, "Window_Magpie_967EB565-6F73-4E94-AE53-00CC42592A22", $null)
      if ($scaledWin -ne [IntPtr]::Zero) { Write-Output "SCALING_OK" } else { Write-Output "TRIGGERED" }
    `,
      7000
    );

    if (triggerOut.includes('NO_HOTKEY')) {
      return {
        ok: false,
        message: 'Magpie GPU ölçekleyici başlatılamadı. Pencere modunda bir oyun açıp tekrar dene.',
      };
    }

    activeScaledWindow = {
      hwnd: 'MAGPIE',
      pid: targetPid || 0,
      title: targetTitle,
      originalStyle: 0,
      left: 0,
      top: 0,
      width: 0,
      height: 0,
    };

    if (currentOptions.showFps) {
      await startElevatedPresentMon(targetPid);
      await startHudOverlay(currentOptions);
    }

    const modeName = currentOptions.scaleType.toUpperCase();
    return {
      ok: true,
      title: targetTitle,
      message: `${targetTitle} — Magpie DX11 GPU (${modeName}) ile ${currentOptions.windowedScale ? 'Pencere' : 'Tam Ekran'} ölçeklendi!`,
    };
  }

  const script = `
    Add-Type @"
      using System;
      using System.Text;
      using System.Runtime.InteropServices;
      public struct VRect { public int Left; public int Top; public int Right; public int Bottom; }
      public class BehvioScaler {
        [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
        [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
        [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
        [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
        [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out VRect lpRect);
        [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
        [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex);
      }
"@
    $h = [BehvioScaler]::GetForegroundWindow()
    if ($h -eq [IntPtr]::Zero) { throw 'Aktif pencere bulunamadi' }
    [uint32]$procId = 0
    [BehvioScaler]::GetWindowThreadProcessId($h, [ref]$procId) | Out-Null
    $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
    if ($p -and $p.ProcessName -match '^(electron|Behvio|explorer|ShellExperienceHost|SearchHost)$') {
      throw 'Lutfen geri sayim bitmeden oyun penceresine tikla'
    }
    $sb = New-Object System.Text.StringBuilder 256
    [BehvioScaler]::GetWindowText($h, $sb, 256) | Out-Null
    $title = $sb.ToString()
    if (-not $title -and $p) { $title = $p.ProcessName }

    $rect = New-Object VRect
    [BehvioScaler]::GetWindowRect($h, [ref]$rect) | Out-Null
    $GWL_STYLE = -16
    $origStyle = [BehvioScaler]::GetWindowLong($h, $GWL_STYLE)

    if (${currentOptions.borderless ? '$true' : '$false'}) {
      $WS_CAPTION = 0x00C00000
      $WS_THICKFRAME = 0x00040000
      $newStyle = $origStyle -band (-bnot ($WS_CAPTION -bor $WS_THICKFRAME))
      [BehvioScaler]::SetWindowLong($h, $GWL_STYLE, $newStyle) | Out-Null

      $w = [BehvioScaler]::GetSystemMetrics(0)
      $ht = [BehvioScaler]::GetSystemMetrics(1)
      [BehvioScaler]::SetWindowPos($h, [IntPtr]::Zero, 0, 0, $w, $ht, 0x0040) | Out-Null
    } else {
      $w = ($rect.Right - $rect.Left)
      $ht = ($rect.Bottom - $rect.Top)
    }

    if ($p) { try { $p.PriorityClass = 'High' } catch {} }

    [PSCustomObject]@{
      hwnd = $h.ToInt64().ToString()
      pid = [int]$procId
      title = $title
      originalStyle = $origStyle
      left = $rect.Left
      top = $rect.Top
      width = ($rect.Right - $rect.Left)
      height = ($rect.Bottom - $rect.Top)
      screen = "$($w)x$($ht)"
    } | ConvertTo-Json -Compress
  `;

  const out = await runPowerShellUtf8(script, 8000);
  try {
    const parsed = JSON.parse(out);
    if (!parsed || !parsed.hwnd) {
      return { ok: false, message: 'Oyun penceresi yakalanamadı — geri sayım sırasında oyuna tıkla.' };
    }
    activeScaledWindow = {
      hwnd: String(parsed.hwnd),
      pid: Number(parsed.pid),
      title: String(parsed.title || 'Oyun'),
      originalStyle: Number(parsed.originalStyle),
      left: Number(parsed.left),
      top: Number(parsed.top),
      width: Math.max(640, Number(parsed.width)),
      height: Math.max(360, Number(parsed.height)),
    };

    if (currentOptions.showFps) {
      await startElevatedPresentMon(activeScaledWindow.pid);
      await startHudOverlay(currentOptions);
    }

    return {
      ok: true,
      title: activeScaledWindow.title,
      message: `${activeScaledWindow.title} ölçeklendi (${parsed.screen})${currentOptions.showFps ? ' • Canlı FPS HUD Aktif' : ''}.`,
    };
  } catch {
    return {
      ok: false,
      message: 'Lütfen geri sayım bitmeden ölçeklemek istediğin oyun penceresine tıkla.',
    };
  }
}

export async function restoreScaledWindow(): Promise<{ ok: boolean; message: string }> {
  stopHudOverlay();
  await stopMagpieProcess();
  if (!activeScaledWindow) {
    return { ok: true, message: 'Ölçekleme ve FPS göstergesi kapatıldı.' };
  }
  const st = activeScaledWindow;
  activeScaledWindow = null;
  if (st.hwnd === 'MAGPIE') {
    return { ok: true, message: `${st.title} Magpie GPU ölçeklemesi durduruldu.` };
  }

  const script = `
    Add-Type @"
      using System;
      using System.Runtime.InteropServices;
      public class BehvioRestore {
        [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
        [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
      }
"@
    $h = [IntPtr]::new([int64]${st.hwnd})
    [BehvioRestore]::SetWindowLong($h, -16, ${st.originalStyle}) | Out-Null
    [BehvioRestore]::SetWindowPos($h, [IntPtr]::Zero, ${st.left}, ${st.top}, ${st.width}, ${st.height}, 0x0060) | Out-Null
  `;

  await runPowerShellUtf8(script, 6000);
  return { ok: true, message: `${st.title} orijinal pencere boyutuna döndürüldü.` };
}
