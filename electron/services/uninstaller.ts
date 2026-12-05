import fs from 'fs';
import path from 'path';
import os from 'os';
import { exec } from 'child_process';
import { ForceRemovePreview, InstalledProgramItem } from '../types';
import { runPowerShellUtf8 } from './ps';

const PROTECTED_PATTERNS = [
  /microsoft visual c\+\+/i,
  /windows sdk/i,
  /windows driver/i,
  /microsoft \.net/i,
  /nvidia graphics driver/i,
  /amd software/i,
  /realtek/i,
  /intel.*driver/i,
  /behvio/i,
];

const FORBIDDEN_DELETE_ROOTS = [
  'c:\\',
  'c:\\windows',
  'c:\\program files',
  'c:\\program files (x86)',
  'c:\\users',
  'c:\\programdata',
  'd:\\',
];

function isSafeToDeletePath(target: string): boolean {
  const norm = path.resolve(target).toLowerCase().replace(/\\+$/, '');
  if (!norm || norm.length < 6) return false;
  for (const root of FORBIDDEN_DELETE_ROOTS) {
    if (norm === root) return false;
  }
  if (norm.startsWith('c:\\windows\\')) return false;
  // Require at least 3 segments like C:\Program Files\AppName
  const segments = norm.split('\\').filter(Boolean);
  return segments.length >= 3;
}

function getFolderSizeMB(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let bytes = 0;
  const walk = (d: string, depth: number) => {
    if (depth > 3) return;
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
        else if (e.isFile()) bytes += fs.statSync(full).size;
      } catch {
        // skip
      }
    }
  };
  walk(dirPath, 0);
  return Math.round((bytes / (1024 * 1024)) * 10) / 10;
}

export async function listInstalledPrograms(): Promise<InstalledProgramItem[]> {
  const raw = await runPowerShellUtf8(`
    $keys = @(
      'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
      'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
      'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
    )
    $apps = Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object {
      $_.DisplayName -and $_.DisplayName.Trim() -ne '' -and $_.SystemComponent -ne 1
    } | ForEach-Object {
      [PSCustomObject]@{
        name = [string]$_.DisplayName
        publisher = if ($_.Publisher) { [string]$_.Publisher } else { '' }
        version = if ($_.DisplayVersion) { [string]$_.DisplayVersion } else { '' }
        sizeMB = if ($_.EstimatedSize) { [math]::Round(([double]$_.EstimatedSize / 1024), 1) } else { 0 }
        installLocation = if ($_.InstallLocation) { [string]$_.InstallLocation } else { '' }
        uninstallString = if ($_.UninstallString) { [string]$_.UninstallString } else { '' }
        quietUninstallString = if ($_.QuietUninstallString) { [string]$_.QuietUninstallString } else { '' }
        registryPath = [string]$_.PSPath
      }
    } | Sort-Object name -Unique
    $apps | ConvertTo-Json -Compress
  `, 14000);

  let items: Array<Omit<InstalledProgramItem, 'id' | 'isSystemProtected'>> = [];
  try {
    const parsed = JSON.parse(raw || '[]');
    items = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }

  return items.map((item, idx) => ({
    ...item,
    id: `prog-${idx}-${item.name.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16)}`,
    isSystemProtected: PROTECTED_PATTERNS.some((re) => re.test(item.name)),
  }));
}

export function runStandardUninstall(program: InstalledProgramItem): { ok: boolean; message: string } {
  const cmd = program.uninstallString;
  if (!cmd) {
    return {
      ok: false,
      message: 'Standart kaldırıcı bulunamadı — "Zorla Kaldır" seçeneğini kullanabilirsin.',
    };
  }
  try {
    exec(cmd, { windowsHide: false });
    return { ok: true, message: `${program.name} resmi kaldırıcısı başlatıldı.` };
  } catch {
    return { ok: false, message: 'Resmi kaldırıcı başlatılamadı.' };
  }
}

export async function previewForceRemove(program: InstalledProgramItem): Promise<ForceRemovePreview> {
  if (program.isSystemProtected) {
    return {
      programName: program.name,
      registryPath: program.registryPath,
      runningProcesses: [],
      leftoverPaths: [],
      totalReclaimMB: 0,
      blockedReason: 'Bu bileşen kritik sistem sürücüsü veya çalışma zamanı olduğu için koruma altında.',
    };
  }

  const candidatePaths = new Set<string>();
  if (program.installLocation && fs.existsSync(program.installLocation) && isSafeToDeletePath(program.installLocation)) {
    candidatePaths.add(path.resolve(program.installLocation));
  }

  // Also search matching folder name in AppData / LocalAppData / ProgramData
  const cleanFolderName = program.name.replace(/[<>:"/\\|?*]/g, '').trim();
  const baseToken = cleanFolderName.split(/\s+/)[0] || '';
  const searchRoots = [
    process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
    process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
    'C:\\ProgramData',
  ];

  if (cleanFolderName.length >= 4) {
    for (const root of searchRoots) {
      const exact = path.join(root, cleanFolderName);
      if (fs.existsSync(exact) && isSafeToDeletePath(exact)) {
        candidatePaths.add(path.resolve(exact));
      } else if (baseToken.length >= 5) {
        const approx = path.join(root, baseToken);
        if (fs.existsSync(approx) && isSafeToDeletePath(approx)) {
          candidatePaths.add(path.resolve(approx));
        }
      }
    }
  }

  // Detect any running process whose executable lives inside the installLocation
  let runningProcesses: Array<{ pid: number; name: string }> = [];
  if (program.installLocation && program.installLocation.length >= 6) {
    const escapedLoc = program.installLocation.replace(/'/g, "''").replace(/\\+$/, '');
    const rawProcs = await runPowerShellUtf8(`
      $loc = '${escapedLoc}'.ToLower()
      Get-Process -ErrorAction SilentlyContinue | Where-Object {
        try { $_.Path -and $_.Path.ToLower().StartsWith($loc) } catch { $false }
      } | ForEach-Object {
        [PSCustomObject]@{ pid = $_.Id; name = $_.ProcessName }
      } | ConvertTo-Json -Compress
    `);
    try {
      const parsed = JSON.parse(rawProcs || '[]');
      runningProcesses = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      runningProcesses = [];
    }
  }

  const leftoverPaths = Array.from(candidatePaths).map((p) => ({
    path: p,
    sizeMB: getFolderSizeMB(p),
  }));

  const totalReclaimMB = Math.round(leftoverPaths.reduce((s, x) => s + x.sizeMB, 0) * 10) / 10;

  return {
    programName: program.name,
    registryPath: program.registryPath,
    runningProcesses,
    leftoverPaths,
    totalReclaimMB,
  };
}

export async function executeForceRemove(preview: ForceRemovePreview): Promise<{
  ok: boolean;
  message: string;
  deletedFolders: number;
  killedProcesses: number;
}> {
  if (preview.blockedReason) {
    return { ok: false, message: preview.blockedReason, deletedFolders: 0, killedProcesses: 0 };
  }

  let killedProcesses = 0;
  for (const proc of preview.runningProcesses) {
    await runPowerShellUtf8(`Stop-Process -Id ${proc.pid} -Force -ErrorAction SilentlyContinue`);
    killedProcesses++;
  }

  let deletedFolders = 0;
  for (const item of preview.leftoverPaths) {
    if (!isSafeToDeletePath(item.path)) continue;
    try {
      fs.rmSync(item.path, { recursive: true, force: true });
      deletedFolders++;
    } catch {
      // Fallback via PowerShell Remove-Item
      const esc = item.path.replace(/'/g, "''");
      await runPowerShellUtf8(`Remove-Item -LiteralPath '${esc}' -Recurse -Force -ErrorAction SilentlyContinue`);
      if (!fs.existsSync(item.path)) deletedFolders++;
    }
  }

  // Remove Registry Uninstall Entry cleanly
  if (preview.registryPath && preview.registryPath.includes('Uninstall\\')) {
    const escReg = preview.registryPath.replace(/'/g, "''");
    await runPowerShellUtf8(`Remove-Item -LiteralPath '${escReg}' -Recurse -Force -ErrorAction SilentlyContinue`);
  }

  return {
    ok: true,
    message: `${preview.programName} zorla kaldırıldı (${killedProcesses} süreç durduruldu, ${deletedFolders} klasör ve kayıt defteri girdisi temizlendi).`,
    deletedFolders,
    killedProcesses,
  };
}
