import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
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
let mainNotifyCb: ((metrics: FrameGenHudMetrics | null) => void) | null = null;

let currentOptions: FrameGenOptions = {
  fgType: 'fg45',
  multiplier: 2,
  scaleType: 'behvio-ai',
  borderless: true,
  showFps: true,
  hudCorner: 'top-right',
};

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

function readLiveFrameTimesFromCsv(): { fps: number; frameTimeMs: number } | null {
  try {
    if (!fs.existsSync(PRESENTMON_CSV)) return null;
    const stat = fs.statSync(PRESENTMON_CSV);
    if (stat.size < 80) return null;

    const fd = fs.openSync(PRESENTMON_CSV, 'r');
    try {
      // Read header (first 512 bytes) to find column indices dynamically
      const headBuf = Buffer.alloc(Math.min(512, stat.size));
      fs.readSync(fd, headBuf, 0, headBuf.length, 0);
      const firstLine = headBuf.toString('utf8').split(/\r?\n/)[0] || '';
      const headers = firstLine.split(',').map((h) => h.trim().toLowerCase());
      const msIdx = headers.findIndex((h) => h === 'msbetweenpresents');
      const pidIdx = headers.findIndex((h) => h === 'processid');
      const appIdx = headers.findIndex((h) => h === 'application');
      if (msIdx < 0) return null;

      // Tail last 16 KB for most recent frames
      const tailSize = Math.min(16384, stat.size);
      const tailBuf = Buffer.alloc(tailSize);
      fs.readSync(fd, tailBuf, 0, tailSize, Math.max(0, stat.size - tailSize));
      const lines = tailBuf.toString('utf8').split(/\r?\n/).filter((l) => l.includes(','));

      const slice = lines.slice(-60);
      // Pick non-DWM dominant process when no specific game PID is locked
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
      const recent = samples.slice(-24);
      const avgMs = recent.reduce((a, b) => a + b, 0) / recent.length;
      return {
        fps: Math.max(1, Math.round(1000 / avgMs)),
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
    'behvio-ai': 'SPATIAL',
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
  /* Completely transparent OSD style (ShadowPlay / RivaTuner style) */
  .hud {
    padding: 6px 10px;
    background: transparent;
    color: #ffffff;
    text-shadow:
      0 1px 2px rgba(0, 0, 0, 1),
      0 0 6px rgba(0, 0, 0, 0.98),
      1px 1px 1px rgba(0, 0, 0, 0.95);
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 10px;
    font-weight: 900;
    letter-spacing: 0.08em;
    color: #c4b5fd;
    margin-bottom: 3px;
  }
  .pill {
    color: #67e8f9;
    font-size: 9px;
    font-weight: 900;
  }
  .mid {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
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
    color: #e2e8f0;
  }
  .base-info {
    font-size: 11px;
    font-weight: 800;
    color: #f1f5f9;
    font-variant-numeric: tabular-nums;
  }
  .bot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 3px;
    font-size: 10px;
    font-weight: 800;
    color: #cbd5e1;
    font-variant-numeric: tabular-nums;
  }
  .hi { color: #ffffff; }
</style>
</head>
<body>
  <div class="hud">
    <div class="top">
      <span id="mode">⚡ BEHVIO FG 4.5 • X2</span>
      <span class="pill" id="scale">SPATIAL</span>
    </div>
    <div class="mid">
      <div class="fps-main">
        <span class="fps-val" id="outFps">--</span>
        <span class="fps-lbl">FPS</span>
      </div>
      <div class="base-info" id="baseFps">-- • -- ms</div>
    </div>
    <div class="bot">
      <span>GPU <strong class="hi" id="gpu">--%</strong> <span id="temp"></span></span>
      <span>CPU <strong class="hi" id="cpu">--%</strong></span>
    </div>
  </div>
  <script>
    let frameTimes = [];
    let lastNow = performance.now();
    window.__rafFps = 0;
    window.__rafMs = 0;
    function tick(now) {
      const dt = now - lastNow;
      lastNow = now;
      if (dt > 0.5 && dt < 250) {
        frameTimes.push(dt);
        if (frameTimes.length > 45) frameTimes.shift();
        const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
        window.__rafMs = Math.round(avg * 10) / 10;
        window.__rafFps = Math.max(1, Math.round(1000 / avg));
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    window.__updateHud = function(m) {
      document.getElementById('mode').textContent = '⚡ ' + m.modeLabel;
      document.getElementById('scale').textContent = m.scaleLabel;
      document.getElementById('outFps').textContent = String(m.outputFps);
      document.getElementById('baseFps').textContent = m.baseFps + ' -> ' + m.outputFps + ' (' + m.frameTimeMs + ' ms)';
      document.getElementById('gpu').textContent = m.gpuLoad + '%';
      document.getElementById('temp').textContent = m.gpuTemp ? ('• ' + m.gpuTemp + '°C') : '';
      document.getElementById('cpu').textContent = m.cpuLoad + '%';
    };
  </script>
</body>
</html>`;
}

function positionHudWindow(corner: 'top-right' | 'top-left') {
  if (!hudWindow || hudWindow.isDestroyed()) return;
  const primary = screen.getPrimaryDisplay();
  const { width } = primary.workAreaSize;
  const x = corner === 'top-left' ? 14 : Math.max(14, width - 295);
  hudWindow.setPosition(x, 14);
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
      width: 280,
      height: 94,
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

  // Launch elevated PresentMon in background if not already running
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
      let frameTimeMs = 0;

      if (pmData) {
        baseFps = pmData.fps;
        frameTimeMs = pmData.frameTimeMs;
      } else {
        const raf = (await hudWindow.webContents
          .executeJavaScript('({ fps: window.__rafFps || 0, ms: window.__rafMs || 0 })')
          .catch(() => ({ fps: 0, ms: 0 }))) as { fps: number; ms: number };
        baseFps = raf.fps > 0 ? raf.fps : monitorHz;
        frameTimeMs = raf.ms > 0 ? raf.ms : Math.round((1000 / Math.max(1, baseFps)) * 10) / 10;
      }

      const mult = currentOptions.fgType === 'off' ? 1 : currentOptions.multiplier;
      const outputFps = activeScaledWindow && currentOptions.fgType !== 'off'
        ? Math.round(baseFps * mult)
        : baseFps;

      const badges = formatModeBadges(currentOptions);
      const metrics: FrameGenHudMetrics = {
        baseFps,
        outputFps,
        frameTimeMs,
        gpuLoad: live.gpuLoad ?? 0,
        gpuTemp: live.gpuTemp,
        cpuLoad: live.cpuLoad,
        modeLabel: badges.modeLabel,
        scaleLabel: badges.scaleLabel,
        windowTitle: activeScaledWindow?.title || (pmData ? 'Canlı PresentMon' : 'Masaüstü'),
      };
      latestMetrics = metrics;
      mainNotifyCb?.(metrics);

      await hudWindow.webContents
        .executeJavaScript(`window.__updateHud && window.__updateHud(${JSON.stringify(metrics)})`)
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
  if (!activeScaledWindow) {
    return { ok: true, message: 'Ölçekleme ve FPS göstergesi kapatıldı.' };
  }
  const st = activeScaledWindow;
  activeScaledWindow = null;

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
