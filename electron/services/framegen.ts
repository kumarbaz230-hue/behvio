import { FrameGenEnvironment } from '../types';
import { getStaticHardwareInfo } from './hardware';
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

export async function getFrameGenEnvironment(): Promise<FrameGenEnvironment> {
  const hw = await getStaticHardwareInfo();
  const mainGpu = hw.gpus[0]?.name || 'GPU';
  const primaryDisplay = hw.displays.find((d) => d.isPrimary) || hw.displays[0];
  const monitorHz = primaryDisplay?.currentHz || 60;

  const raw = await runPowerShellUtf8(`
    $hags = $null
    try { $hags = (Get-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name 'HwSchMode' -ErrorAction Stop).HwSchMode } catch {}
    [PSCustomObject]@{ hags = $hags } | ConvertTo-Json -Compress
  `, 6000);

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
  };
}

/**
 * Captures the currently focused (foreground) game/app window, saves its exact original
 * window style & geometry, scales it to clean borderless fullscreen, and boosts its process priority.
 */
export async function scaleForegroundWindow(): Promise<{
  ok: boolean;
  message: string;
  title?: string;
}> {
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
    if ($p -and $p.ProcessName -match '^(electron|explorer|ShellExperienceHost|SearchHost)$') {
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

    $WS_CAPTION = 0x00C00000
    $WS_THICKFRAME = 0x00040000
    $newStyle = $origStyle -band (-bnot ($WS_CAPTION -bor $WS_THICKFRAME))
    [BehvioScaler]::SetWindowLong($h, $GWL_STYLE, $newStyle) | Out-Null

    $w = [BehvioScaler]::GetSystemMetrics(0)
    $ht = [BehvioScaler]::GetSystemMetrics(1)
    [BehvioScaler]::SetWindowPos($h, [IntPtr]::Zero, 0, 0, $w, $ht, 0x0040) | Out-Null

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
    return {
      ok: true,
      title: activeScaledWindow.title,
      message: `${activeScaledWindow.title} ölçeklendi (${parsed.screen}) ve yüksek öncelik verildi.`,
    };
  } catch {
    return {
      ok: false,
      message: 'Lütfen geri sayım bitmeden ölçeklemek istediğin oyun penceresine tıkla.',
    };
  }
}

export async function restoreScaledWindow(): Promise<{ ok: boolean; message: string }> {
  if (!activeScaledWindow) {
    return { ok: true, message: 'Aktif ölçekleme yok.' };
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
    [BehvioRestore]::SetWindowPos($h, [IntPtr]::Zero, ${st.left}, ${st.top}, ${st.width}, ${st.height}, 0x0040) | Out-Null
    $p = Get-Process -Id ${st.pid} -ErrorAction SilentlyContinue
    if ($p) { try { $p.PriorityClass = 'Normal' } catch {} }
    Write-Output 'RESTORED'
  `;

  await runPowerShellUtf8(script, 6000);
  return { ok: true, message: `${st.title} orijinal pencere boyutuna döndürüldü.` };
}
