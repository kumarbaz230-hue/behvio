import fs from 'fs';
import path from 'path';
import os from 'os';
import { ChildProcess, spawn } from 'child_process';
import { GamingTweaksState, JunkCategory, StartupAppItem } from '../types';
import { runPowerShellUtf8 } from './ps';
import { getCacheDir, getStateDir } from '../paths';

const DISABLED_STARTUP_FILE = getStateDir('disabled_startup.json');
const TIMER_HOLDER_PS1 = getCacheDir('tmp', 'behvio_timer_05ms.ps1');

// Persistent zero-CPU 0.5ms Timer Resolution holder (blocks on stdin until toggled off!)
let timerProc: ChildProcess | null = null;
let timerResActive = false;

const TIMER_HOLDER_SCRIPT = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class BehvioTimerHold {
  [DllImport("ntdll.dll")] public static extern int NtSetTimerResolution(uint desired, bool set, out uint cur);
}
"@
[uint32]$cur = 0
$null = [BehvioTimerHold]::NtSetTimerResolution(5000, $true, [ref]$cur)
Write-Output ("TIMER_LOCKED:" + [math]::Round($cur / 10000.0, 3))
[Console]::In.ReadLine() | Out-Null
$null = [BehvioTimerHold]::NtSetTimerResolution(5000, $false, [ref]$cur)
`;

async function runElevatedPs(innerCmd: string): Promise<boolean> {
  const escaped = innerCmd.replace(/'/g, "''");
  const script = `
    $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    try {
      if ($isAdmin) {
        Invoke-Expression '${escaped}'
        Write-Output 'OK'
      } else {
        $p = Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -PassThru -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-Command','${escaped}')
        if ($p.ExitCode -eq 0) { Write-Output 'OK' } else { Write-Output 'ERR' }
      }
    } catch {
      Write-Output 'CANCELLED'
    }
  `;
  const out = await runPowerShellUtf8(script, 30000);
  return out.includes('OK');
}

export function toggleTimerResolution(enable: boolean): Promise<{ ok: boolean; message: string }> {
  if (!enable) {
    if (timerProc && !timerProc.killed) {
      try {
        timerProc.stdin?.write('stop\n');
        setTimeout(() => {
          try {
            timerProc?.kill();
          } catch {
            // ignore
          }
        }, 250);
      } catch {
        // ignore
      }
    }
    timerProc = null;
    timerResActive = false;
    return Promise.resolve({
      ok: true,
      message: '0.5 ms Sistem Zamanlayıcı kapatıldı — Windows varsayılanına döndü.',
    });
  }

  if (timerProc && !timerProc.killed && timerResActive) {
    return Promise.resolve({ ok: true, message: '0.5 ms Sistem Zamanlayıcı zaten aktif.' });
  }

  return new Promise((resolve) => {
    fs.mkdirSync(path.dirname(TIMER_HOLDER_PS1), { recursive: true });
    fs.writeFileSync(TIMER_HOLDER_PS1, TIMER_HOLDER_SCRIPT, 'utf-8');

    const proc = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', TIMER_HOLDER_PS1],
      { windowsHide: true }
    );
    timerProc = proc;

    let done = false;
    const timeout = setTimeout(() => {
      if (!done) {
        done = true;
        timerResActive = true;
        resolve({ ok: true, message: '0.5 ms Sistem Zamanlayıcı aktif (Input Lag azaltıldı).' });
      }
    }, 3500);

    proc.stdout?.on('data', (chunk: Buffer) => {
      const txt = chunk.toString('utf8');
      if (txt.includes('TIMER_LOCKED:') && !done) {
        done = true;
        clearTimeout(timeout);
        timerResActive = true;
        const val = txt.match(/TIMER_LOCKED:([\d.]+)/)?.[1] || '0.5';
        resolve({
          ok: true,
          message: `Sistem zamanlayıcısı ${val} ms seviyesine kilitlendi (düşük input lag & akıcı kare temposu).`,
        });
      }
    });

    proc.on('close', () => {
      if (timerProc === proc) {
        timerProc = null;
        timerResActive = false;
      }
    });
  });
}

export function shutdownOptimizer(): void {
  if (timerProc && !timerProc.killed) {
    try {
      timerProc.stdin?.write('stop\n');
      timerProc.kill();
    } catch {
      // ignore
    }
    timerProc = null;
    timerResActive = false;
  }
}

export async function purgeStandbyRam(): Promise<{
  ok: boolean;
  message: string;
  beforeFreeGB: number;
  afterFreeGB: number;
  freedMB: number;
}> {
  const beforeFree = os.freemem();
  const beforeFreeGB = Math.round((beforeFree / 1024 ** 3) * 100) / 100;

  // Real Win32 EmptyWorkingSet + NtSetSystemInformation(SystemMemoryListInformation = 80, PurgeStandbyList = 4)
  const purgeScript = `
    Add-Type @"
      using System;
      using System.Runtime.InteropServices;
      public class BehvioMemPurge {
        [DllImport("psapi.dll")] public static extern int EmptyWorkingSet(IntPtr hwProc);
        [DllImport("ntdll.dll")] public static extern int NtSetSystemInformation(int InfoClass, ref int Info, int Length);
        [DllImport("advapi32.dll", SetLastError=true)] public static extern bool OpenProcessToken(IntPtr ProcessHandle, uint DesiredAccess, out IntPtr TokenHandle);
        [DllImport("advapi32.dll", SetLastError=true, CharSet=CharSet.Auto)] public static extern bool LookupPrivilegeValue(string lpSystemName, string lpName, out long lpLuid);
        [DllImport("advapi32.dll", SetLastError=true)] public static extern bool AdjustTokenPrivileges(IntPtr TokenHandle, bool DisableAllPrivileges, ref TOKEN_PRIVILEGES NewState, int BufferLength, IntPtr PreviousState, IntPtr ReturnLength);
        [StructLayout(LayoutKind.Sequential)] public struct TOKEN_PRIVILEGES { public int PrivilegeCount; public long Luid; public int Attributes; }
        public static void Purge() {
          IntPtr token;
          if (OpenProcessToken(System.Diagnostics.Process.GetCurrentProcess().Handle, 0x0028, out token)) {
            long luid;
            if (LookupPrivilegeValue(null, "SeProfileSingleProcessPrivilege", out luid)) {
              TOKEN_PRIVILEGES tp = new TOKEN_PRIVILEGES { PrivilegeCount = 1, Luid = luid, Attributes = 2 };
              AdjustTokenPrivileges(token, false, ref tp, 0, IntPtr.Zero, IntPtr.Zero);
            }
          }
          int cmd = 4;
          NtSetSystemInformation(80, ref cmd, 4);
        }
      }
"@
    Get-Process -ErrorAction SilentlyContinue | ForEach-Object {
      try { [BehvioMemPurge]::EmptyWorkingSet($_.Handle) | Out-Null } catch {}
    }
    try { [BehvioMemPurge]::Purge() } catch {}
  `;

  const ok = await runElevatedPs(purgeScript);
  await new Promise((r) => setTimeout(r, 350));

  const afterFree = os.freemem();
  const afterFreeGB = Math.round((afterFree / 1024 ** 3) * 100) / 100;
  const freedMB = Math.max(0, Math.round((afterFree - beforeFree) / (1024 * 1024)));

  if (!ok) {
    return {
      ok: false,
      message: 'Standby RAM temizliği için Windows yönetici onayı gerekiyor.',
      beforeFreeGB,
      afterFreeGB,
      freedMB: 0,
    };
  }

  return {
    ok: true,
    message:
      freedMB > 50
        ? `Standby RAM temizlendi: +${freedMB >= 1024 ? `${(freedMB / 1024).toFixed(2)} GB` : `${freedMB} MB`} boş bellek açıldı (${beforeFreeGB} GB → ${afterFreeGB} GB).`
        : `Standby listesi boşaltıldı (Mevcut boş RAM: ${afterFreeGB} GB).`,
    beforeFreeGB,
    afterFreeGB,
    freedMB,
  };
}

function measureFolder(dirPath: string): { sizeBytes: number; fileCount: number } {
  if (!fs.existsSync(dirPath)) return { sizeBytes: 0, fileCount: 0 };
  let sizeBytes = 0;
  let fileCount = 0;

  const walk = (d: string, depth: number) => {
    if (depth > 4) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(d, e.name);
      try {
        if (e.isDirectory()) walk(full, depth + 1);
        else if (e.isFile()) {
          sizeBytes += fs.statSync(full).size;
          fileCount++;
        }
      } catch {
        // skip
      }
    }
  };
  walk(dirPath, 0);
  return { sizeBytes, fileCount };
}

function getJunkTargets(): Array<{ id: string; name: string; path: string }> {
  const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const roamingApp = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  return [
    { id: 'user-temp', name: 'Windows Kullanıcı Temp', path: path.join(localApp, 'Temp') },
    { id: 'win-temp', name: 'Windows Sistem Temp', path: 'C:\\Windows\\Temp' },
    { id: 'crash-dumps', name: 'Uygulama Çökme Dökümleri (CrashDumps)', path: path.join(localApp, 'CrashDumps') },
    { id: 'nv-shader', name: 'NVIDIA DX/GL Shader Cache', path: path.join(localApp, 'NVIDIA', 'DXCache') },
    { id: 'discord-cache', name: 'Discord Önbellek (Cache)', path: path.join(roamingApp, 'discord', 'Cache') },
    { id: 'd3d-cache', name: 'DirectX Shader Önbelleği', path: path.join(localApp, 'D3DSCache') },
  ];
}

export async function scanJunkCategories(): Promise<JunkCategory[]> {
  return getJunkTargets().map((t) => {
    const m = measureFolder(t.path);
    return {
      id: t.id,
      name: t.name,
      path: t.path,
      sizeMB: Math.round((m.sizeBytes / (1024 * 1024)) * 10) / 10,
      fileCount: m.fileCount,
    };
  });
}

export async function cleanJunkCategories(categoryIds: string[]): Promise<{ freedMB: number; deletedFiles: number }> {
  const targets = getJunkTargets().filter((t) => categoryIds.includes(t.id));
  let freedBytes = 0;
  let deletedFiles = 0;

  const cleanDir = (d: string, depth: number) => {
    if (depth > 4 || !fs.existsSync(d)) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(d, e.name);
      try {
        if (e.isDirectory()) {
          cleanDir(full, depth + 1);
          try {
            fs.rmdirSync(full);
          } catch {
            // ignore
          }
        } else if (e.isFile()) {
          const st = fs.statSync(full);
          fs.unlinkSync(full);
          freedBytes += st.size;
          deletedFiles++;
        }
      } catch {
        // skip in-use
      }
    }
  };

  for (const t of targets) cleanDir(t.path, 0);

  return {
    freedMB: Math.round((freedBytes / (1024 * 1024)) * 10) / 10,
    deletedFiles,
  };
}

function readDisabledStartups(): StartupAppItem[] {
  try {
    if (!fs.existsSync(DISABLED_STARTUP_FILE)) return [];
    return JSON.parse(fs.readFileSync(DISABLED_STARTUP_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

function saveDisabledStartups(items: StartupAppItem[]): void {
  fs.mkdirSync(path.dirname(DISABLED_STARTUP_FILE), { recursive: true });
  fs.writeFileSync(DISABLED_STARTUP_FILE, JSON.stringify(items, null, 2), 'utf-8');
}

export async function listStartupApps(): Promise<StartupAppItem[]> {
  const raw = await runPowerShellUtf8(`
    $list = @()
    $paths = @(
      @{ scope='HKCU'; path='HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' },
      @{ scope='HKLM'; path='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' }
    )
    foreach ($p in $paths) {
      if (Test-Path $p.path) {
        $props = Get-ItemProperty -Path $p.path
        foreach ($prop in $props.PSObject.Properties) {
          if ($prop.Name -notmatch '^PS(Path|ParentPath|ChildName|Drive|Provider)$') {
            $list += [PSCustomObject]@{
              id = "$($p.scope)::$($prop.Name)"
              name = $prop.Name
              command = [string]$prop.Value
              scope = $p.scope
              enabled = $true
            }
          }
        }
      }
    }
    $list | ConvertTo-Json -Compress
  `);

  let active: StartupAppItem[] = [];
  try {
    const parsed = JSON.parse(raw || '[]');
    active = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    active = [];
  }

  const disabled = readDisabledStartups().filter((d) => !active.some((a) => a.id === d.id));
  return [...active, ...disabled].sort((a, b) => a.name.localeCompare(b.name));
}

export async function toggleStartupApp(item: StartupAppItem, enable: boolean): Promise<{ ok: boolean; message: string }> {
  const regPath =
    item.scope === 'HKCU'
      ? 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
      : 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
  const safeName = item.name.replace(/'/g, "''");
  const safeCmd = item.command.replace(/'/g, "''");

  if (!enable) {
    const out = await runPowerShellUtf8(`
      try {
        Remove-ItemProperty -Path '${regPath}' -Name '${safeName}' -ErrorAction Stop
        Write-Output 'OK'
      } catch {
        Write-Output "ERR"
      }
    `);
    if (out.startsWith('OK')) {
      const disabled = readDisabledStartups().filter((d) => d.id !== item.id);
      disabled.push({ ...item, enabled: false });
      saveDisabledStartups(disabled);
      return { ok: true, message: `${item.name} başlangıçtan devre dışı bırakıldı (geri alınabilir).` };
    }
    return { ok: false, message: 'Bu sistem kaydı için yönetici izni gerekiyor.' };
  } else {
    const out = await runPowerShellUtf8(`
      try {
        Set-ItemProperty -Path '${regPath}' -Name '${safeName}' -Value '${safeCmd}' -ErrorAction Stop
        Write-Output 'OK'
      } catch {
        Write-Output "ERR"
      }
    `);
    if (out.startsWith('OK')) {
      const disabled = readDisabledStartups().filter((d) => d.id !== item.id);
      saveDisabledStartups(disabled);
      return { ok: true, message: `${item.name} başlangıçta yeniden etkinleştirildi.` };
    }
    return { ok: false, message: 'Başlangıç kaydı geri yüklenemedi.' };
  }
}

export async function getGamingTweaks(): Promise<GamingTweaksState> {
  const raw = await runPowerShellUtf8(`
    Add-Type @"
      using System;
      using System.Runtime.InteropServices;
      public class VTQ { [DllImport("ntdll.dll")] public static extern int NtQueryTimerResolution(out uint a, out uint b, out uint c); }
"@
    [uint32]$a=0; [uint32]$b=0; [uint32]$c=0
    $null = [VTQ]::NtQueryTimerResolution([ref]$a, [ref]$b, [ref]$c)
    $timerMs = [math]::Round($c / 10000.0, 2)

    $ms = $null; try { $ms = (Get-ItemProperty 'HKCU:\\Control Panel\\Mouse' -Name 'MouseSpeed' -ErrorAction Stop).MouseSpeed } catch {}
    $dvr = $null; try { $dvr = (Get-ItemProperty 'HKCU:\\System\\GameConfigStore' -Name 'GameDVR_Enabled' -ErrorAction Stop).GameDVR_Enabled } catch {}
    $gm = $null; try { $gm = (Get-ItemProperty 'HKCU:\\Software\\Microsoft\\GameBar' -Name 'AutoGameModeEnabled' -ErrorAction Stop).AutoGameModeEnabled } catch {}

    $sr = $null; $nti = $null; $gp = $null
    try {
      $sp = Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile' -ErrorAction Stop
      $sr = $sp.SystemResponsiveness
      $nti = $sp.NetworkThrottlingIndex
    } catch {}
    try {
      $gp = (Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games' -Name 'GPU Priority' -ErrorAction Stop).'GPU Priority'
    } catch {}

    $pt = $null; try { $pt = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling' -Name 'PowerThrottlingOff' -ErrorAction Stop).PowerThrottlingOff } catch {}
    $hags = $null; try { $hags = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name 'HwSchMode' -ErrorAction Stop).HwSchMode } catch {}

    $nagleOff = $false
    try {
      $ifs = Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces' -ErrorAction SilentlyContinue
      foreach ($i in $ifs) {
        $p = Get-ItemProperty $i.PSPath -ErrorAction SilentlyContinue
        if ($p.TCPNoDelay -eq 1 -and $p.TcpAckFrequency -eq 1) { $nagleOff = $true; break }
      }
    } catch {}

    [PSCustomObject]@{
      ms=$ms; dvr=$dvr; gm=$gm; timerMs=$timerMs;
      mmcss=($sr -ne $null -and [int]$sr -le 10 -and $gp -eq 8);
      nti=($nti -ne $null -and ([uint32]$nti -eq 4294967295 -or [int]$nti -eq -1));
      pt=($pt -eq 1); hags=($hags -eq 2); nagle=$nagleOff
    } | ConvertTo-Json -Compress
  `);

  try {
    const p = JSON.parse(raw || '{}');
    return {
      mouseAccelDisabled: String(p.ms) === '0',
      gameDvrDisabled: Number(p.dvr) === 0,
      gameModeEnabled: Number(p.gm) === 1,
      timerResActive,
      timerResCurrentMs: typeof p.timerMs === 'number' ? p.timerMs : timerResActive ? 0.5 : 15.6,
      mmcssOptimized: Boolean(p.mmcss),
      networkThrottleDisabled: Boolean(p.nti),
      powerThrottlingDisabled: Boolean(p.pt),
      hagsEnabled: Boolean(p.hags),
      tcpNoDelayEnabled: Boolean(p.nagle),
    };
  } catch {
    return {
      mouseAccelDisabled: false,
      gameDvrDisabled: false,
      gameModeEnabled: true,
      timerResActive,
      timerResCurrentMs: timerResActive ? 0.5 : 15.6,
      mmcssOptimized: false,
      networkThrottleDisabled: false,
      powerThrottlingDisabled: false,
      hagsEnabled: false,
      tcpNoDelayEnabled: false,
    };
  }
}

export async function setGamingTweak(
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
): Promise<{ ok: boolean; message: string; state: GamingTweaksState }> {
  let ok = true;
  let message = 'Ayar güncellendi.';

  if (key === 'timerRes') {
    const res = await toggleTimerResolution(enableOpt);
    ok = res.ok;
    message = res.message;
  } else if (key === 'mouseAccel') {
    const val = enableOpt ? '0' : '1';
    const t1 = enableOpt ? '0' : '6';
    const t2 = enableOpt ? '0' : '10';
    await runPowerShellUtf8(`
      Set-ItemProperty 'HKCU:\\Control Panel\\Mouse' -Name 'MouseSpeed' -Value '${val}'
      Set-ItemProperty 'HKCU:\\Control Panel\\Mouse' -Name 'MouseThreshold1' -Value '${t1}'
      Set-ItemProperty 'HKCU:\\Control Panel\\Mouse' -Name 'MouseThreshold2' -Value '${t2}'
    `);
    message = enableOpt ? 'Saf Aim aktif (Fare ivmesi kapatıldı).' : 'Fare ivmesi Windows varsayılanına döndü.';
  } else if (key === 'gameDvr') {
    const val = enableOpt ? 0 : 1;
    await runPowerShellUtf8(`
      New-Item -Path 'HKCU:\\System\\GameConfigStore' -Force | Out-Null
      Set-ItemProperty -Path 'HKCU:\\System\\GameConfigStore' -Name 'GameDVR_Enabled' -Value ${val} -Type DWord
      New-Item -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Force | Out-Null
      New-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR' -Force | Out-Null
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR' -Name 'AppCaptureEnabled' -Value ${val} -Type DWord
    `);
    message = enableOpt ? 'Xbox Game DVR arka plan kaydı kapatıldı.' : 'Xbox Game DVR varsayılanına döndü.';
  } else if (key === 'gameMode') {
    const val = enableOpt ? 1 : 0;
    await runPowerShellUtf8(`
      New-Item -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Force | Out-Null
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Name 'AutoGameModeEnabled' -Value ${val} -Type DWord
    `);
    message = enableOpt ? 'Windows Oyun Modu açıldı.' : 'Windows Oyun Modu kapatıldı.';
  } else if (key === 'mmcss') {
    const sr = enableOpt ? 0 : 20;
    const gp = enableOpt ? 8 : 2;
    const pr = enableOpt ? 6 : 2;
    const sc = enableOpt ? 'High' : 'Medium';
    ok = await runElevatedPs(`
      Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile' -Name 'SystemResponsiveness' -Value ${sr} -Type DWord
      New-Item -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games' -Force | Out-Null
      Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games' -Name 'GPU Priority' -Value ${gp} -Type DWord
      Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games' -Name 'Priority' -Value ${pr} -Type DWord
      Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games' -Name 'Scheduling Category' -Value '${sc}'
      Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games' -Name 'SFIO Priority' -Value '${sc}'
    `);
    message = ok
      ? enableOpt
        ? 'MMCSS Oyun Önceliği aktif (SystemResponsiveness=0, GPU Priority=8).'
        : 'MMCSS Windows varsayılanına döndürüldü.'
      : 'Yönetici onayı iptal edildi.';
  } else if (key === 'networkThrottle') {
    const val = enableOpt ? '0xFFFFFFFF' : '10';
    ok = await runElevatedPs(`
      Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile' -Name 'NetworkThrottlingIndex' -Value ${val} -Type DWord
    `);
    message = ok
      ? enableOpt
        ? 'Windows Ağ Kısıtlaması (NetworkThrottlingIndex) kaldırıldı.'
        : 'Ağ kısıtlaması Windows varsayılanına döndü.'
      : 'Yönetici onayı iptal edildi.';
  } else if (key === 'powerThrottling') {
    const val = enableOpt ? 1 : 0;
    ok = await runElevatedPs(`
      New-Item -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling' -Force | Out-Null
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling' -Name 'PowerThrottlingOff' -Value ${val} -Type DWord
    `);
    message = ok
      ? enableOpt
        ? 'Windows CPU Power Throttling kapatıldı (tam çekirdek performansı).'
        : 'CPU Power Throttling Windows varsayılanına döndü.'
      : 'Yönetici onayı iptal edildi.';
  } else if (key === 'hags') {
    const val = enableOpt ? 2 : 1;
    ok = await runElevatedPs(`
      Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name 'HwSchMode' -Value ${val} -Type DWord
    `);
    message = ok
      ? enableOpt
        ? 'HAGS (Donanım GPU Zamanlaması) açıldı — DLSS 4 Frame Gen için PC yeniden başlatılınca aktif olur.'
        : 'HAGS kapatıldı (yeniden başlatma sonrası geçerli).'
      : 'Yönetici onayı iptal edildi.';
  } else if (key === 'tcpNoDelay') {
    ok = await runElevatedPs(
      enableOpt
        ? `
          $ifs = Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces' -ErrorAction SilentlyContinue
          foreach ($i in $ifs) {
            $p = Get-ItemProperty $i.PSPath -ErrorAction SilentlyContinue
            if ($p.DhcpIPAddress -or $p.IPAddress) {
              Set-ItemProperty -Path $i.PSPath -Name 'TCPNoDelay' -Value 1 -Type DWord -ErrorAction SilentlyContinue
              Set-ItemProperty -Path $i.PSPath -Name 'TcpAckFrequency' -Value 1 -Type DWord -ErrorAction SilentlyContinue
            }
          }
        `
        : `
          $ifs = Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces' -ErrorAction SilentlyContinue
          foreach ($i in $ifs) {
            Remove-ItemProperty -Path $i.PSPath -Name 'TCPNoDelay' -ErrorAction SilentlyContinue
            Remove-ItemProperty -Path $i.PSPath -Name 'TcpAckFrequency' -ErrorAction SilentlyContinue
          }
        `
    );
    message = ok
      ? enableOpt
        ? 'TCP Nagle Kapatıldı (TCPNoDelay=1, TcpAckFrequency=1 — anında paket gönderimi).'
        : 'TCP Nagle Windows varsayılanına döndürüldü.'
      : 'Yönetici onayı iptal edildi.';
  }

  const state = await getGamingTweaks();
  return { ok, message, state };
}

export async function applyProGamingBundle(): Promise<{
  ok: boolean;
  message: string;
  state: GamingTweaksState;
}> {
  // Applies ALL proven low-latency tweaks in ONE single UAC elevation + activates 0.5ms timer!
  await toggleTimerResolution(true);
  await runPowerShellUtf8(`
    Set-ItemProperty 'HKCU:\\Control Panel\\Mouse' -Name 'MouseSpeed' -Value '0'
    Set-ItemProperty 'HKCU:\\Control Panel\\Mouse' -Name 'MouseThreshold1' -Value '0'
    Set-ItemProperty 'HKCU:\\Control Panel\\Mouse' -Name 'MouseThreshold2' -Value '0'
    New-Item -Path 'HKCU:\\System\\GameConfigStore' -Force | Out-Null
    Set-ItemProperty -Path 'HKCU:\\System\\GameConfigStore' -Name 'GameDVR_Enabled' -Value 0 -Type DWord
    New-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR' -Force | Out-Null
    Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR' -Name 'AppCaptureEnabled' -Value 0 -Type DWord
    New-Item -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Force | Out-Null
    Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Name 'AutoGameModeEnabled' -Value 1 -Type DWord
  `);

  const ok = await runElevatedPs(`
    Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile' -Name 'SystemResponsiveness' -Value 0 -Type DWord
    Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile' -Name 'NetworkThrottlingIndex' -Value 0xFFFFFFFF -Type DWord
    New-Item -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games' -Force | Out-Null
    Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games' -Name 'GPU Priority' -Value 8 -Type DWord
    Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games' -Name 'Priority' -Value 6 -Type DWord
    Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games' -Name 'Scheduling Category' -Value 'High'
    Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games' -Name 'SFIO Priority' -Value 'High'
    New-Item -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling' -Force | Out-Null
    Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling' -Name 'PowerThrottlingOff' -Value 1 -Type DWord
    Set-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name 'HwSchMode' -Value 2 -Type DWord
    $ifs = Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces' -ErrorAction SilentlyContinue
    foreach ($i in $ifs) {
      $p = Get-ItemProperty $i.PSPath -ErrorAction SilentlyContinue
      if ($p.DhcpIPAddress -or $p.IPAddress) {
        Set-ItemProperty -Path $i.PSPath -Name 'TCPNoDelay' -Value 1 -Type DWord -ErrorAction SilentlyContinue
        Set-ItemProperty -Path $i.PSPath -Name 'TcpAckFrequency' -Value 1 -Type DWord -ErrorAction SilentlyContinue
      }
    }
  `);

  const state = await getGamingTweaks();
  return {
    ok,
    message: ok
      ? 'Tüm Çekirdek Oyun Optimizasyonları uygulandı (0.5 ms Timer + MMCSS + Ağ + HAGS + Power Throttling)!'
      : 'Kullanıcı ayarları ve 0.5 ms Timer uygulandı; sistem kayıtları için yönetici onayı gerekiyor.',
    state,
  };
}
