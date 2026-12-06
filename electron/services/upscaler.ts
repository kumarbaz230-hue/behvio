import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  InstalledGame,
  ManifestDllVersion,
  UpscalerEntry,
  UpscalerManifestCatalog,
  UpscalerTech,
} from '../types';
import { runPowerShellUtf8 } from './ps';
import { getBackupsDir, getCacheDir } from '../paths';

const BACKUP_ROOT = getBackupsDir('upscalers');
const DLL_CACHE_ROOT = getCacheDir('dlls');
const MANIFEST_CACHE_FILE = getCacheDir('dlss-manifest.json');
const MANIFEST_URL =
  'https://raw.githubusercontent.com/beeradmoore/dlss-swapper-manifest-builder/main/manifest.json';

interface TargetDef {
  tech: UpscalerTech;
  manifestKey: UpscalerEntry['manifestKey'];
}

const TARGET_DLLS: Record<string, TargetDef> = {
  'nvngx_dlss.dll': { tech: 'DLSS', manifestKey: 'dlss' },
  'nvngx_dlssg.dll': { tech: 'DLSS Frame Gen', manifestKey: 'dlss_g' },
  'nvngx_dlssd.dll': { tech: 'DLSS Ray Recon', manifestKey: 'dlss_d' },
  'amd_fidelityfx_dx12.dll': { tech: 'AMD FSR DX12', manifestKey: 'fsr_31_dx12' },
  'amd_fidelityfx_vk.dll': { tech: 'AMD FSR Vulkan', manifestKey: 'fsr_31_vk' },
  'amd_fidelityfx_upscaler_dx12.dll': { tech: 'AMD FSR DX12', manifestKey: 'fsr_31_dx12' },
  'amd_fidelityfx_framegeneration_dx12.dll': { tech: 'AMD FSR DX12', manifestKey: 'fsr_31_dx12' },
  'ffx_fsr2_api_x64.dll': { tech: 'AMD FSR DX12', manifestKey: 'fsr_31_dx12' },
  'ffx_fsr2_api_dx12_x64.dll': { tech: 'AMD FSR DX12', manifestKey: 'fsr_31_dx12' },
  'libxess.dll': { tech: 'Intel XeSS', manifestKey: 'xess' },
  'libxess_dx11.dll': { tech: 'Intel XeSS', manifestKey: 'xess' },
  'libxess_fg.dll': { tech: 'Intel XeSS FG', manifestKey: 'xess_fg' },
};

const SKIP_DIRS = new Set([
  'movies',
  'videos',
  'sound',
  'audio',
  'textures',
  'maps',
  'paks',
  'localization',
  'assets',
  'saves',
  'mods',
  'shaders',
  'shader',
  'streamingassets',
  'node_modules',
  '__pycache__',
  '.git',
]);

async function walkForUpscalers(
  dir: string,
  depth = 0,
  maxDepth = 5,
  found: string[] = []
): Promise<string[]> {
  if (depth > maxDepth) return found;
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch {
    return found;
  }

  for (const entry of entries) {
    const lower = entry.name.toLowerCase();
    const full = path.join(dir, entry.name);
    if (entry.isFile() && TARGET_DLLS[lower]) {
      found.push(full);
    } else if (entry.isDirectory() && !SKIP_DIRS.has(lower)) {
      await walkForUpscalers(full, depth + 1, maxDepth, found);
    }
  }
  return found;
}

async function getDllVersionsBatch(filePaths: string[]): Promise<Record<string, string>> {
  if (filePaths.length === 0) return {};
  const map: Record<string, string> = {};
  const escapedList = filePaths.map((p) => `'${p.replace(/'/g, "''")}'`).join(',');
  const psScript = `
    $paths = @(${escapedList})
    $res = @{}
    foreach ($p in $paths) {
      try {
        $vi = (Get-Item -LiteralPath $p).VersionInfo
        $v = if ($vi.FileVersion) { $vi.FileVersion } elseif ($vi.ProductVersion) { $vi.ProductVersion } else { 'Unknown' }
        $res[$p] = ($v -replace ',', '.').Trim()
      } catch {
        $res[$p] = 'Unknown'
      }
    }
    $res | ConvertTo-Json -Compress
  `;
  try {
    const stdout = await runPowerShellUtf8(psScript, 12000);
    const parsed = JSON.parse(stdout.trim() || '{}');
    for (const [k, v] of Object.entries(parsed)) {
      map[k] = String(v).replace(/\?/g, '');
    }
  } catch {
    // ignore
  }
  return map;
}

function getBackupPathFor(dllPath: string): string {
  const hash = crypto.createHash('md5').update(dllPath.toLowerCase()).digest('hex').slice(0, 12);
  const base = path.basename(dllPath);
  return path.join(BACKUP_ROOT, `${hash}_${base}.bak`);
}

function evaluateVersionStatus(tech: UpscalerTech, version: string): UpscalerEntry['status'] {
  const match = version.match(/(\d+)\.(\d+)/);
  if (!match) return 'unknown';
  const major = Number(match[1]);
  const minor = Number(match[2]);
  if (tech === 'DLSS' || tech === 'DLSS Frame Gen' || tech === 'DLSS Ray Recon') {
    if (major >= 310 || major >= 4) return 'up-to-date';
    return 'outdated';
  }
  if (tech === 'AMD FSR DX12' || tech === 'AMD FSR Vulkan') {
    return major >= 3 || (major === 1 && minor >= 0) ? 'up-to-date' : 'outdated';
  }
  if (tech === 'Intel XeSS' || tech === 'Intel XeSS FG') {
    return major >= 2 || (tech === 'Intel XeSS FG' && major >= 1 && minor >= 3) ? 'up-to-date' : 'outdated';
  }
  return 'unknown';
}

interface RawManifestRecord {
  version?: string;
  version_number?: number;
  download_url?: string;
  md5_hash?: string;
  file_size?: number;
  signed_datetime?: string;
  is_dev_file?: boolean;
  additional_label?: string;
}

function normalizeManifestList(rawArr: unknown, tagPrefix: string): ManifestDllVersion[] {
  if (!Array.isArray(rawArr)) return [];
  const clean = (rawArr as RawManifestRecord[])
    .filter((r) => r && r.version && r.download_url && !r.is_dev_file)
    .sort((a, b) => (b.version_number || 0) - (a.version_number || 0))
    .slice(0, 18);

  return clean.map((r, idx) => {
    const v = String(r.version);
    const isDlss4 = tagPrefix.startsWith('DLSS') && /^310\./.test(v);
    const tag =
      idx === 0
        ? isDlss4
          ? 'En Yeni • DLSS 4/4.5 Transformer'
          : 'En Yeni Sürüm'
        : isDlss4
        ? 'DLSS 4 Transformer'
        : r.additional_label || tagPrefix;
    return {
      version: v,
      downloadUrl: String(r.download_url),
      md5Hash: String(r.md5_hash || ''),
      fileSizeKB: Math.round((Number(r.file_size || 0)) / 1024),
      signedDate: r.signed_datetime ? String(r.signed_datetime).slice(0, 10) : '',
      label: tag,
    };
  });
}

let memoryManifest: UpscalerManifestCatalog | null = null;

export async function fetchUpscalerManifest(forceRefresh = false): Promise<UpscalerManifestCatalog> {
  if (memoryManifest && !forceRefresh) return memoryManifest;

  // Check 12-hour disk cache on D:\Behvio\.cache
  if (!forceRefresh && fs.existsSync(MANIFEST_CACHE_FILE)) {
    try {
      const stat = fs.statSync(MANIFEST_CACHE_FILE);
      if (Date.now() - stat.mtimeMs < 12 * 60 * 60 * 1000) {
        memoryManifest = JSON.parse(fs.readFileSync(MANIFEST_CACHE_FILE, 'utf-8'));
        if (memoryManifest) return memoryManifest;
      }
    } catch {
      // fall through to fetch
    }
  }

  const res = await fetch(MANIFEST_URL, {
    headers: { 'User-Agent': 'Behvio-Desktop/0.2' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    throw new Error(`Manifest HTTP ${res.status}`);
  }
  const raw = (await res.json()) as Record<string, unknown>;

  const catalog: UpscalerManifestCatalog = {
    updatedAt: new Date().toLocaleString('tr-TR'),
    source: 'Behvio İmzalı DLL Deposu',
    dlss: normalizeManifestList(raw.dlss, 'DLSS'),
    dlss_g: normalizeManifestList(raw.dlss_g, 'DLSS Frame Gen'),
    dlss_d: normalizeManifestList(raw.dlss_d, 'DLSS Ray Recon'),
    fsr_31_dx12: normalizeManifestList(raw.fsr_31_dx12, 'FSR 3.1 DX12'),
    fsr_31_vk: normalizeManifestList(raw.fsr_31_vk, 'FSR 3.1 Vulkan'),
    xess: normalizeManifestList(raw.xess, 'XeSS'),
    xess_fg: normalizeManifestList(raw.xess_fg, 'XeSS Frame Gen'),
  };

  fs.mkdirSync(path.dirname(MANIFEST_CACHE_FILE), { recursive: true });
  fs.writeFileSync(MANIFEST_CACHE_FILE, JSON.stringify(catalog, null, 2), 'utf-8');
  memoryManifest = catalog;
  return catalog;
}

export async function scanUpscalers(games: InstalledGame[]): Promise<UpscalerEntry[]> {
  const rawItems: Array<{
    game: InstalledGame;
    filePath: string;
    fileName: string;
    def: TargetDef;
  }> = [];

  for (const game of games) {
    const matches = await walkForUpscalers(game.installPath);
    for (const filePath of matches) {
      const fileName = path.basename(filePath);
      const def = TARGET_DLLS[fileName.toLowerCase()];
      if (!def) continue;
      rawItems.push({ game, filePath, fileName, def });
    }
  }

  const versions = await getDllVersionsBatch(rawItems.map((i) => i.filePath));

  return rawItems.map((item, idx) => {
    const version = versions[item.filePath] || 'Unknown';
    const backupFile = getBackupPathFor(item.filePath);
    return {
      id: `${item.game.id}-upscaler-${idx}`,
      gameId: item.game.id,
      gameName: item.game.name,
      coverUrl: item.game.coverUrl,
      platform: item.game.platform,
      installPath: item.game.installPath,
      hasAntiCheat: item.game.hasAntiCheat,
      antiCheatName: item.game.antiCheatName,
      tech: item.def.tech,
      manifestKey: item.def.manifestKey,
      fileName: item.fileName,
      filePath: item.filePath,
      version,
      hasBackup: fs.existsSync(backupFile),
      status: evaluateVersionStatus(item.def.tech, version),
    };
  });
}

export function backupUpscalerDll(targetPath: string): { ok: boolean; message: string } {
  if (!fs.existsSync(targetPath)) return { ok: false, message: 'Target DLL not found.' };
  fs.mkdirSync(BACKUP_ROOT, { recursive: true });
  const backupFile = getBackupPathFor(targetPath);
  if (!fs.existsSync(backupFile)) {
    fs.copyFileSync(targetPath, backupFile);
  }
  return { ok: true, message: `Original DLL safely backed up to ${BACKUP_ROOT}.` };
}

export function swapUpscalerDll(
  targetPath: string,
  newDllPath: string,
  hasAntiCheat: boolean
): { ok: boolean; message: string } {
  if (hasAntiCheat) {
    return {
      ok: false,
      message: 'Anti-Cheat Shield active. Multiplayer game DLLs are locked to keep ban risk at 0%.',
    };
  }
  if (!fs.existsSync(targetPath) || !fs.existsSync(newDllPath)) {
    return { ok: false, message: 'Source or target DLL file not found.' };
  }
  backupUpscalerDll(targetPath);
  try {
    fs.copyFileSync(newDllPath, targetPath);
    return { ok: true, message: 'DLL updated cleanly. You can restore the original anytime.' };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Write error';
    return { ok: false, message: `Failed to replace DLL (close the game first): ${msg}` };
  }
}

export async function downloadAndApplyManifestDll(
  targetPath: string,
  downloadUrl: string,
  version: string,
  hasAntiCheat: boolean
): Promise<{ ok: boolean; message: string }> {
  if (hasAntiCheat) {
    return {
      ok: false,
      message: 'Anti-Cheat Shield active. Multiplayer game DLLs cannot be modified.',
    };
  }
  if (!fs.existsSync(targetPath)) {
    return { ok: false, message: 'Target game DLL file no longer exists.' };
  }

  try {
    const safeTag = `${path.basename(targetPath, '.dll')}_${version.replace(/[^0-9a-zA-Z._-]/g, '')}`;
    const extractDir = path.join(DLL_CACHE_ROOT, safeTag);
    const zipPath = path.join(DLL_CACHE_ROOT, `${safeTag}.zip`);
    fs.mkdirSync(DLL_CACHE_ROOT, { recursive: true });

    // Download ZIP into D:\Behvio\.cache\dlls if not already cached
    if (!fs.existsSync(zipPath)) {
      const resp = await fetch(downloadUrl, {
        headers: { 'User-Agent': 'Behvio-Desktop/0.2' },
        signal: AbortSignal.timeout(45000),
      });
      if (!resp.ok) {
        return { ok: false, message: `DLL download failed (HTTP ${resp.status}).` };
      }
      const buf = Buffer.from(await resp.arrayBuffer());
      fs.writeFileSync(zipPath, buf);
    }

    // Extract ZIP using PowerShell Expand-Archive
    fs.mkdirSync(extractDir, { recursive: true });
    const escapedZip = zipPath.replace(/'/g, "''");
    const escapedDest = extractDir.replace(/'/g, "''");
    await runPowerShellUtf8(
      `Expand-Archive -LiteralPath '${escapedZip}' -DestinationPath '${escapedDest}' -Force`,
      25000
    );

    // Find extracted .dll file
    const findFirstDll = (dir: string): string | null => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isFile() && e.name.toLowerCase().endsWith('.dll')) return full;
        if (e.isDirectory()) {
          const nested = findFirstDll(full);
          if (nested) return nested;
        }
      }
      return null;
    };

    const extractedDll = findFirstDll(extractDir);
    if (!extractedDll) {
      return { ok: false, message: 'No DLL found inside downloaded archive.' };
    }

    return swapUpscalerDll(targetPath, extractedDll, hasAntiCheat);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Download error';
    return { ok: false, message: `Manifest download failed: ${msg}` };
  }
}

export function restoreUpscalerDll(targetPath: string): { ok: boolean; message: string } {
  const backupFile = getBackupPathFor(targetPath);
  if (!fs.existsSync(backupFile)) {
    return { ok: false, message: 'No saved backup found for this file.' };
  }
  try {
    fs.copyFileSync(backupFile, targetPath);
    return { ok: true, message: 'Original game DLL restored cleanly.' };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Restore error';
    return { ok: false, message: `Could not restore DLL: ${msg}` };
  }
}
