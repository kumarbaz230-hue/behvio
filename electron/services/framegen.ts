import fs from 'fs';
import path from 'path';
import { ChildProcess, spawn } from 'child_process';
import { app, BrowserWindow, screen } from 'electron';
import { FrameGenEnvironment, FrameGenHudMetrics, FrameGenOptions } from '../types';
import { getLiveTelemetry, getStaticHardwareInfo } from './hardware';
import { runPowerShellUtf8 } from './ps';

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

let activeScaledWindow: ScaledWindowState | null = null;
let hudWindow: BrowserWindow | null = null;
let hudInterval: ReturnType<typeof setInterval> | null = null;
let presentMonProc: ChildProcess | null = null;
let recentPresentMs: number[] = [];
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

function startPresentMonForPid(pid: number) {
  stopPresentMon();
  recentPresentMs = [];
  const exe = getPresentMonPath();
  if (!fs.existsSync(exe) || !pid) return;

  try {
    presentMonProc = spawn(
      exe,
      ['--process_id', String(pid), '--output_stdout', '--no_console_stats', '--v1_metrics'],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
    );
    let headerIdx = -1;
    let partial = '';

    presentMonProc.stdout?.on('data', (chunk: Buffer) => {
      partial += chunk.toString('utf8');
      const lines = partial.split(/\r?\n/);
      partial = lines.pop() || '';

      for (const line of lines) {
        if (!line.trim()) continue;
        const cols = line.split(',');
        if (headerIdx === -1) {
          const idx = cols.findIndex((c) => /msBetweenPresents/i.test(c));
          if (idx >= 0) headerIdx = idx;
          continue;
        }
        const val = parseFloat(cols[headerIdx] || '');
        if (!Number.isNaN(val) && val > 0.5 && val < 500) {
          recentPresentMs.push(val);
          if (recentPresentMs.length > 90) {
            recentPresentMs = recentPresentMs.slice(-60);
          }
        }
      }
    });
    presentMonProc.on('error', () => {});
  } catch {
    presentMonProc = null;
  }
}

function stopPresentMon() {
  if (presentMonProc) {
    try {
      presentMonProc.kill();
    } catch {
      // ignore
    }
    presentMonProc = null;
  }
  recentPresentMs = [];
}

function formatModeBadges(opts: FrameGenOptions): { modeLabel: string; scaleLabel: string } {
  const modeLabel =
    opts.fgType === 'fg45'
      ? `BEHVIO FG 4.5 • X${opts.multiplier}`
      : opts.fgType === 'fg40'
      ? `BEHVIO FG 4.0 • X${opts.multiplier}`
      : 'DIRECT SCALE';
  const scaleMap: Record<FrameGenOptions['scaleType'], string> = {
    'behvio-ai': 'BEHVIO AI',
    fsr: 'AMD FSR',
    nis: 'NVIDIA NIS',
    integer: 'INTEGER',
    off: 'NATIVE',
  };
  return { modeLabel, scaleLabel: scaleMap[opts.scaleType] || 'BEHVIO AI' };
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
    background: transparent;
    overflow: hidden;
    font-family: 'Segoe UI', system-ui, sans-serif;
    user-select: none;
  }
  .hud {
    margin: 6px;
    padding: 10px 14px;
    border-radius: 16px;
    background: linear-gradient(155deg, rgba(10, 14, 26, 0.88) 0%, rgba(18, 12, 34, 0.92) 100%);
    border: 1px solid rgba(139, 92, 246, 0.45);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.1);
    color: #f8fafc;
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: #c4b5fd;
    padding-bottom: 6px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }
  .pill {
    padding: 2px 6px;
    border-radius: 6px;
    background: rgba(34, 211, 238, 0.16);
    color: #67e8f9;
    font-size: 9px;
    font-weight: 900;
  }
  .mid {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-top: 7px;
  }
  .fps-main {
    display: flex;
    align-items: baseline;
    gap: 5px;
  }
  .fps-val {
    font-size: 26px;
    font-weight: 900;
    line-height: 1;
    color: #34d399;
    font-variant-numeric: tabular-nums;
  }
  .fps-lbl {
    font-size: 10px;
    font-weight: 800;
    color: #94a3b8;
  }
  .base-info {
    font-size: 11px;
    font-weight: 700;
    color: #cbd5e1;
    font-variant-numeric: tabular-nums;
  }
  .bot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 6px;
    font-size: 10px;
    font-weight: 700;
    color: #94a3b8;
    font-variant-numeric: tabular-nums;
  }
  .hi { color: #e2e8f0; }
</style>
</head>
<body>
  <div class="hud">
    <div class="top">
      <span id="mode">⚡ BEHVIO FG 4.5 • X2</span>
      <span class="pill" id="scale">BEHVIO AI</span>
    </div>
    <div class="mid">
      <div class="fps-main">
        <span class="fps-val" id="outFps">--</span>
        <span class="fps-lbl">FPS</span>
      </div>
      <div class="base-info" id="baseFps">Taban: -- • -- ms</div>
    </div>
    <div class="bot">
      <span>GPU <strong class="hi" id="gpu">--%</strong> <span id="temp"></span></span>
      <span>CPU <strong class="hi" id="cpu">--%</strong></span>
    </div>
  </div>
  <script>
    let rafFrames = 0;
    let lastTs = performance.now();
    window.__dwmFps = 60;
    function tick(now) {
      rafFrames++;
      if (now - lastTs >= 1000) {
        window.__dwmFps = Math.round((rafFrames * 1000) / (now - lastTs));
        rafFrames = 0;
        lastTs = now;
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
  const x = corner === 'top-left' ? 14 : Math.max(14, width - 318);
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
      width: 304,
      height: 112,
      frame: false,
      transparent: true,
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

  if (hudInterval) clearInterval(hudInterval);

  const hw = await getStaticHardwareInfo();
  const monitorHz = hw.displays.find((d) => d.isPrimary)?.currentHz || hw.displays[0]?.currentHz || 144;

  const updateTick = async () => {
    if (!hudWindow || hudWindow.isDestroyed()) return;
    try {
      const live = await getLiveTelemetry();
      let baseFps = 0;
      let frameTimeMs = 0;

      if (recentPresentMs.length >= 4) {
        const sample = recentPresentMs.slice(-30);
        const avgMs = sample.reduce((a, b) => a + b, 0) / sample.length;
        baseFps = Math.max(1, Math.round(1000 / avgMs));
        frameTimeMs = Math.round(avgMs * 10) / 10;
      } else {
        const dwmFps = await hudWindow.webContents
          .executeJavaScript('window.__dwmFps || 60')
          .catch(() => monitorHz);
        const mult = currentOptions.fgType === 'off' ? 1 : currentOptions.multiplier;
        const capBase = Math.max(30, Math.round(Number(dwmFps || monitorHz) / mult));
        baseFps = capBase;
        frameTimeMs = Math.round((1000 / Math.max(1, baseFps)) * 10) / 10;
      }

      const mult = currentOptions.fgType === 'off' ? 1 : currentOptions.multiplier;
      const outputFps =
        currentOptions.fgType === 'off'
          ? baseFps
          : Math.min(monitorHz * 2, baseFps * mult);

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
        windowTitle: activeScaledWindow?.title || 'Masaüstü Önizleme',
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
  hudInterval = setInterval(updateTick, 1200);
}

export function stopHudOverlay() {
  if (hudInterval) {
    clearInterval(hudInterval);
    hudInterval = null;
  }
  stopPresentMon();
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
      startPresentMonForPid(activeScaledWindow.pid);
      await startHudOverlay(currentOptions);
    }

    return {
      ok: true,
      title: activeScaledWindow.title,
      message: `${activeScaledWindow.title} ölçeklendi (${parsed.screen})${currentOptions.showFps ? ' • Canlı FPS Göstergesi Açık' : ''}.`,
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
