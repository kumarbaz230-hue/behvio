import fs from 'fs';
import path from 'path';
import { execFile, spawn, ChildProcess } from 'child_process';
import { promisify } from 'util';
import { BrowserWindow, dialog, net } from 'electron';
import { getCacheDir } from '../paths';
import { runPowerShellUtf8 } from './ps';

const execFileAsync = promisify(execFile);

const HOSTS_PATH = 'C:\\Windows\\System32\\drivers\\etc\\hosts';
const HOSTS_BAK = 'C:\\Windows\\System32\\drivers\\etc\\hosts.behvio.bak';
const ADBLOCK_MARKER = '# BEHVIO-ADBLOCK-START';
const STEVENBLACK_URL = 'https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts';

// 1. AdBlock (StevenBlack Hosts)
export async function getAdBlockStatus(): Promise<{ active: boolean; blockedDomains: number }> {
  try {
    if (!fs.existsSync(HOSTS_PATH)) return { active: false, blockedDomains: 0 };
    const content = fs.readFileSync(HOSTS_PATH, 'utf-8');
    const active = content.includes(ADBLOCK_MARKER);
    const blockedDomains = active
      ? (content.match(/^0\.0\.0\.0\s+/gm) || []).length
      : 0;
    return { active, blockedDomains };
  } catch {
    return { active: false, blockedDomains: 0 };
  }
}

export async function toggleAdBlock(
  enable: boolean
): Promise<{ ok: boolean; message: string; active: boolean; blockedDomains: number }> {
  try {
    if (enable) {
      if (!fs.existsSync(HOSTS_BAK) && fs.existsSync(HOSTS_PATH)) {
        fs.copyFileSync(HOSTS_PATH, HOSTS_BAK);
      }
      const res = await net.fetch(STEVENBLACK_URL, {
        headers: { 'User-Agent': 'BehvioAdBlock/1.3' },
      });
      if (!res.ok) {
        return { ok: false, message: `Reklam listesi indirilemedi (${res.status})`, active: false, blockedDomains: 0 };
      }
      const listText = await res.text();
      const orig = fs.existsSync(HOSTS_BAK) ? fs.readFileSync(HOSTS_BAK, 'utf-8') : '';
      const cleanOrig = orig.split(ADBLOCK_MARKER)[0].trimEnd();
      const merged = `${cleanOrig}\r\n\r\n${ADBLOCK_MARKER}\r\n${listText}\r\n`;
      fs.writeFileSync(HOSTS_PATH, merged, 'utf-8');
      await execFileAsync('ipconfig.exe', ['/flushdns'], { windowsHide: true }).catch(() => {});
      const st = await getAdBlockStatus();
      return {
        ok: true,
        message: `Reklam Engelleyici aktif! ${st.blockedDomains.toLocaleString('tr-TR')} reklam/izleyici alan adı engellendi.`,
        ...st,
      };
    } else {
      if (fs.existsSync(HOSTS_BAK)) {
        fs.copyFileSync(HOSTS_BAK, HOSTS_PATH);
      } else if (fs.existsSync(HOSTS_PATH)) {
        const cur = fs.readFileSync(HOSTS_PATH, 'utf-8');
        fs.writeFileSync(HOSTS_PATH, cur.split(ADBLOCK_MARKER)[0].trimEnd() + '\r\n', 'utf-8');
      }
      await execFileAsync('ipconfig.exe', ['/flushdns'], { windowsHide: true }).catch(() => {});
      return { ok: true, message: 'Reklam Engelleyici kapatıldı.', active: false, blockedDomains: 0 };
    }
  } catch (err) {
    return {
      ok: false,
      message: `Hosts dosyası güncellenemedi (yönetici izni gerekir): ${err instanceof Error ? err.message : String(err)}`,
      active: false,
      blockedDomains: 0,
    };
  }
}

// 2. Keyboard & Mouse Macro Engine (Win32 SendInput / mouse_event)
let macroChild: ChildProcess | null = null;
let macroRunning = false;

export function getMacroStatus(): { running: boolean } {
  return { running: macroRunning };
}

export interface MacroStep {
  type: 'key' | 'mouse-left' | 'mouse-right' | 'delay';
  value: string | number;
}

export async function startMacroEngine(opts: {
  mode: 'mouse-left' | 'mouse-right' | 'keyboard' | 'sequence';
  cps: number;
  keys: string;
  hotkeyVk: number;
  repeatCount?: number;
  steps?: MacroStep[];
}): Promise<{ ok: boolean; message: string; running: boolean }> {
  stopMacroEngine();
  const delayMs = Math.max(15, Math.round(1000 / Math.max(1, Math.min(50, opts.cps || 10))));
  const safeKeys = (opts.keys || 'W').replace(/[^a-zA-Z0-9,\s]/g, '').trim() || 'W';
  const vk = opts.hotkeyVk || 0x77;
  const repeatCount = Math.max(0, Math.min(999, Number(opts.repeatCount || 0)));

  const vkMap: Record<string, number> = {
    SPACE: 0x20,
    ENTER: 0x0d,
    TAB: 0x09,
    ESC: 0x1b,
    SHIFT: 0x10,
    CTRL: 0x11,
    ALT: 0x12,
  };

  let seqLines = '';
  if (opts.mode === 'sequence' && Array.isArray(opts.steps) && opts.steps.length > 0) {
    seqLines = opts.steps
      .map((s) => {
        if (s.type === 'mouse-left') {
          return `[BehvioMacro]::mouse_event(0x02, 0, 0, 0, 0); Start-Sleep -Milliseconds 12; [BehvioMacro]::mouse_event(0x04, 0, 0, 0, 0)`;
        }
        if (s.type === 'mouse-right') {
          return `[BehvioMacro]::mouse_event(0x08, 0, 0, 0, 0); Start-Sleep -Milliseconds 12; [BehvioMacro]::mouse_event(0x10, 0, 0, 0, 0)`;
        }
        if (s.type === 'delay') {
          const ms = Math.max(10, Math.min(10000, Number(s.value) || 50));
          return `Start-Sleep -Milliseconds ${ms}`;
        }
        const k = String(s.value || 'W').trim().toUpperCase();
        const code = vkMap[k] || (k.length > 0 ? k.charCodeAt(0) : 0x57);
        return `[BehvioMacro]::keybd_event(${code}, 0, 0, 0); Start-Sleep -Milliseconds 18; [BehvioMacro]::keybd_event(${code}, 0, 2, 0)`;
      })
      .join('\n          ');
  }

  const psScript = `
    Add-Type -TypeDefinition @"
      using System;
      using System.Runtime.InteropServices;
      public class BehvioMacro {
        [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
        [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, int dwExtraInfo);
        [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, int dwExtraInfo);
      }
"@
    $active = $false
    $wasDown = $false
    $runsLeft = 0
    $keys = '${safeKeys}'.Split(',') | ForEach-Object { $_.Trim().ToUpper() } | Where-Object { $_ }
    while ($true) {
      $down = ([BehvioMacro]::GetAsyncKeyState(${vk}) -band 0x8000) -ne 0
      if ($down -and -not $wasDown) {
        if (${repeatCount} -gt 0) {
          $active = $true
          $runsLeft = ${repeatCount}
        } else {
          $active = -not $active
        }
      }
      $wasDown = $down
      if ($active) {
        if ('${opts.mode}' -eq 'sequence') {
          ${seqLines || 'Start-Sleep -Milliseconds 50'}
        } elseif ('${opts.mode}' -eq 'mouse-left') {
          [BehvioMacro]::mouse_event(0x02, 0, 0, 0, 0)
          [BehvioMacro]::mouse_event(0x04, 0, 0, 0, 0)
          Start-Sleep -Milliseconds ${delayMs}
        } elseif ('${opts.mode}' -eq 'mouse-right') {
          [BehvioMacro]::mouse_event(0x08, 0, 0, 0, 0)
          [BehvioMacro]::mouse_event(0x10, 0, 0, 0, 0)
          Start-Sleep -Milliseconds ${delayMs}
        } else {
          foreach ($k in $keys) {
            $code = [byte][char]$k[0]
            [BehvioMacro]::keybd_event($code, 0, 0, 0)
            Start-Sleep -Milliseconds 15
            [BehvioMacro]::keybd_event($code, 0, 2, 0)
          }
          Start-Sleep -Milliseconds ${delayMs}
        }
        if (${repeatCount} -gt 0) {
          $runsLeft--
          if ($runsLeft -le 0) { $active = $false }
        }
      } else {
        Start-Sleep -Milliseconds 50
      }
    }
  `;

  const tmpPs = getCacheDir('tmp', 'behvio_macro.ps1');
  fs.mkdirSync(path.dirname(tmpPs), { recursive: true });
  fs.writeFileSync(tmpPs, psScript, 'utf-8');

  macroChild = spawn(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', tmpPs],
    { windowsHide: true, stdio: 'ignore' }
  );
  macroRunning = true;
  macroChild.on('exit', () => {
    macroRunning = false;
    macroChild = null;
  });

  const hkName = vk === 0x78 ? 'F9' : vk === 0x79 ? 'F10' : 'F8';
  return {
    ok: true,
    running: true,
    message: `Makro motoru hazır! Oyun içinde ${hkName} tuşuna basarak başlatıp durdurabilirsin.`,
  };
}

export function stopMacroEngine(): { ok: boolean; running: boolean; message: string } {
  if (macroChild) {
    try {
      macroChild.kill();
    } catch {
      // ignore
    }
    macroChild = null;
  }
  macroRunning = false;
  return { ok: true, running: false, message: 'Makro motoru durduruldu.' };
}

// 3. Deleted Photo & Video Recovery ($Recycle.Bin + Orphaned Temp Media)
export interface RecoverableMediaItem {
  id: string;
  name: string;
  path: string;
  sizeMB: number;
  ext: string;
  modifiedAt: string;
}

export async function scanDeletedMedia(): Promise<RecoverableMediaItem[]> {
  const ps = `
    $exts = @('.jpg','.jpeg','.png','.webp','.mp4','.mov','.avi','.mkv','.gif')
    $found = @()
    $drives = Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Used -gt 0 }
    foreach ($d in $drives) {
      $rb = Join-Path $d.Root '$Recycle.Bin'
      if (Test-Path $rb) {
        Get-ChildItem -Path $rb -Recurse -Force -File -ErrorAction SilentlyContinue |
          Where-Object { $exts -contains $_.Extension.ToLower() -and $_.Length -gt 2048 } |
          Select-Object -First 80 |
          ForEach-Object {
            $found += [PSCustomObject]@{
              id = $_.FullName
              name = $_.Name
              path = $_.FullName
              sizeMB = [math]::Round($_.Length / 1MB, 2)
              ext = $_.Extension.ToLower()
              modifiedAt = $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm')
            }
          }
      }
    }
    $found | Select-Object -First 120 | ConvertTo-Json -Compress
  `;
  const raw = await runPowerShellUtf8(ps, 15000);
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
  } catch {
    return [];
  }
}

export async function recoverMediaFiles(
  filePaths: string[],
  win: BrowserWindow | null
): Promise<{ ok: boolean; message: string; restored: number }> {
  if (!filePaths.length) return { ok: false, message: 'Kurtarılacak dosya seçilmedi.', restored: 0 };
  const picked = await dialog.showOpenDialog(win || (undefined as unknown as BrowserWindow), {
    title: 'Kurtarılan Dosyaların Kaydedileceği Klasör',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (picked.canceled || picked.filePaths.length === 0) {
    return { ok: false, message: 'Klasör seçimi iptal edildi.', restored: 0 };
  }
  const destDir = path.join(picked.filePaths[0], 'Behvio_Kurtarilanlar');
  fs.mkdirSync(destDir, { recursive: true });
  let restored = 0;
  for (const src of filePaths) {
    try {
      if (fs.existsSync(src)) {
        const dest = path.join(destDir, path.basename(src));
        fs.copyFileSync(src, dest);
        restored++;
      }
    } catch {
      // ignore locked files
    }
  }
  return {
    ok: restored > 0,
    restored,
    message: `${restored} dosya "${destDir}" klasörüne başarıyla kurtarıldı!`,
  };
}

// 4. Game & System Error Fixer
export async function scanSystemErrors(): Promise<
  Array<{
    time: string;
    app: string;
    code: string;
    summary: string;
    suggestedFix: 'vcredist' | 'sfc' | 'network-winsock' | 'shader-temp';
    fixLabel: string;
  }>
> {
  const ps = `
    $evts = Get-WinEvent -FilterHashtable @{ LogName='Application'; Level=2 } -MaxEvents 15 -ErrorAction SilentlyContinue
    $out = @()
    foreach ($e in $evts) {
      $msg = ($e.Message -split "\`n")[0]
      if ($msg.Length -gt 140) { $msg = $msg.Substring(0, 140) + '...' }
      $out += [PSCustomObject]@{
        time = $e.TimeCreated.ToString('dd.MM HH:mm')
        app = $e.ProviderName
        code = "0x" + ("{0:X}" -f $e.Id)
        summary = $msg
      }
    }
    $out | ConvertTo-Json -Compress
  `;
  const raw = await runPowerShellUtf8(ps, 10000);
  try {
    const parsed = JSON.parse(raw || '[]');
    const arr: Array<{ time: string; app: string; code: string; summary: string }> = Array.isArray(parsed)
      ? parsed
      : parsed
      ? [parsed]
      : [];
    return arr.map((item) => {
      const hay = `${item.app} ${item.summary}`.toLowerCase();
      if (/vcruntime|msvcp|ucrtbase|c\+\+|redist/i.test(hay)) {
        return { ...item, suggestedFix: 'vcredist', fixLabel: 'VC++ Onar' };
      }
      if (/d3d|dxgi|nvlddmkm|shader|vulkan|opengl|gpu|display/i.test(hay)) {
        return { ...item, suggestedFix: 'shader-temp', fixLabel: 'Shader & DX Onar' };
      }
      if (/winsock|tcp|dns|network|socket|http/i.test(hay)) {
        return { ...item, suggestedFix: 'network-winsock', fixLabel: 'Ağ Yığınını Onar' };
      }
      return { ...item, suggestedFix: 'sfc', fixLabel: 'Sistem Onar (SFC)' };
    });
  } catch {
    return [];
  }
}

export async function runErrorRepair(
  repairId: 'vcredist' | 'sfc' | 'network-winsock' | 'shader-temp'
): Promise<{ ok: boolean; message: string }> {
  if (repairId === 'vcredist') {
    const ps = `winget install --id Microsoft.VCRedist.2015+.x64 --silent --accept-package-agreements --accept-source-agreements 2>&1 | Out-String`;
    await runPowerShellUtf8(ps, 60000);
    return { ok: true, message: 'Visual C++ 2015-2022 (x64) kütüphanesi kontrol edildi / güncellendi!' };
  }
  if (repairId === 'sfc') {
    await runPowerShellUtf8('sfc /scannow | Out-Null', 120000);
    return { ok: true, message: 'Windows sistem dosyası taraması (SFC) tamamlandı.' };
  }
  if (repairId === 'network-winsock') {
    await runPowerShellUtf8('netsh winsock reset | Out-Null; netsh int ip reset | Out-Null; ipconfig /flushdns | Out-Null', 15000);
    return { ok: true, message: 'Winsock ve TCP/IP ağ yığını sıfırlandı.' };
  }
  await runPowerShellUtf8(
    'Remove-Item "$env:LOCALAPPDATA\\D3DSCache\\*" -Recurse -Force -ErrorAction SilentlyContinue; Remove-Item "$env:TEMP\\*" -Recurse -Force -ErrorAction SilentlyContinue',
    15000
  );
  return { ok: true, message: 'DirectX D3DSCache ve geçici hata önbellekleri temizlendi.' };
}

// 5. AnyDesk-Style Remote Desktop (Open-Source RustDesk)
export async function launchRemoteDesktop(
  connectId?: string
): Promise<{ ok: boolean; message: string }> {
  try {
    const rdDir = getCacheDir('remote');
    fs.mkdirSync(rdDir, { recursive: true });
    const rdExe = path.join(rdDir, 'rustdesk.exe');
    if (!fs.existsSync(rdExe)) {
      const relRes = await net.fetch(
        'https://api.github.com/repos/rustdesk/rustdesk/releases/latest',
        { headers: { 'User-Agent': 'BehvioStudio/1.3' } }
      );
      let dlUrl =
        'https://github.com/rustdesk/rustdesk/releases/download/1.3.8/rustdesk-1.3.8-x86_64.exe';
      if (relRes.ok) {
        const relJson = (await relRes.json()) as {
          assets?: Array<{ name: string; browser_download_url: string }>;
        };
        const asset = relJson.assets?.find(
          (a) => /x86_64\.exe$/i.test(a.name) && !/msi/i.test(a.name)
        );
        if (asset?.browser_download_url) dlUrl = asset.browser_download_url;
      }
      const binRes = await net.fetch(dlUrl, { headers: { 'User-Agent': 'BehvioStudio/1.3' } });
      if (!binRes.ok) {
        return { ok: false, message: `RustDesk indirilemedi (${binRes.status})` };
      }
      fs.writeFileSync(rdExe, Buffer.from(await binRes.arrayBuffer()));
    }

    const args = connectId?.trim() ? ['--connect', connectId.trim()] : [];
    const child = spawn(rdExe, args, { detached: true, stdio: 'ignore' });
    child.unref();
    return {
      ok: true,
      message: connectId?.trim()
        ? `RustDesk ile ${connectId.trim()} bilgisayarına bağlanılıyor...`
        : 'Behvio Uzak Masaüstü (RustDesk) başlatıldı! ID ve şifreni paylaşarak bağlanabilirsin.',
    };
  } catch (err) {
    return {
      ok: false,
      message: `Uzak masaüstü başlatılamadı: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
