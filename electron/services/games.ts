import fs from 'fs';
import path from 'path';
import os from 'os';
import { ChildProcess, spawn } from 'child_process';
import { shell } from 'electron';
import { CompressionProgressEvent, InstalledGame } from '../types';
import { toggleGameMode } from './booster';
import { toggleTimerResolution } from './optimizer';
import { getCacheDir, getStateDir } from '../paths';

const COVER_CACHE_FILE = getCacheDir('covers.json');
const CUSTOM_GAMES_FILE = getStateDir('custom_games.json');

const ANTI_CHEAT_SIGNATURES: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /easyanticheat/i, name: 'Easy Anti-Cheat (EAC)' },
  { pattern: /battleye/i, name: 'BattlEye' },
  { pattern: /vgk|vanguard|valorant/i, name: 'Riot Vanguard' },
  { pattern: /eaanticheat/i, name: 'EA AntiCheat' },
  { pattern: /ricochet/i, name: 'RICOCHET Anti-Cheat' },
  { pattern: /gameguard|xigncode/i, name: 'GameGuard / XIGNCODE' },
  { pattern: /faceit/i, name: 'FACEIT Anti-Cheat' },
];

const KNOWN_AC_GAME_NAMES: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /valorant|league of legends|2xko/i, name: 'Riot Vanguard' },
  { pattern: /counter-strike 2|cs2|dota 2/i, name: 'Valve Anti-Cheat (VAC)' },
  { pattern: /fortnite|apex legends|rust|elden ring nightreign|dead by daylight|war thunder/i, name: 'Easy Anti-Cheat (EAC)' },
  { pattern: /pubg|rainbow six|escape from tarkov|dayz|arma/i, name: 'BattlEye' },
  { pattern: /call of duty|warzone/i, name: 'RICOCHET Anti-Cheat' },
  { pattern: /ea sports fc|fifa|battlefield/i, name: 'EA AntiCheat' },
  { pattern: /wolfteam/i, name: 'Easy Anti-Cheat / XIGNCODE' },
];

const KNOWN_DIRECT_COVERS: Array<{ pattern: RegExp; url: string }> = [
  { pattern: /^valorant$/i, url: 'https://cmsassets.rgpub.io/sanity/images/dsfx7636/news/c6c50b680c5e1846a9c77f86d5aa357d46584ffe-1920x1080.png' },
  { pattern: /^league of legends$/i, url: 'https://cmsassets.rgpub.io/sanity/images/dsfx7636/news/0eb5bc3bbb7794eceea3a5e7948906e1cbcd027f-5120x2880.png' },
  { pattern: /^fortnite$/i, url: 'https://cdn2.unrealengine.com/social-image-chapter4-s3-3840x2160-d35912cc25ad.jpg' },
  { pattern: /^alan wake 2$/i, url: 'https://cdn1.epicgames.com/offer/c4763f236d08423eb47b4c3008779c84/EGS_AlanWake2_RemedyEntertainment_S1_2560x1440-ec44404c0b41bc457cb94cd72cf85872' },
];

const IGNORED_ROOT_FOLDERS = new Set([
  '$recycle.bin',
  'system volume information',
  'windows',
  'program files',
  'program files (x86)',
  'programdata',
  'users',
  'perflogs',
  'inetpub',
  'recovery',
  'temp',
  'tmp',
  'winrar',
  'bluestacks x',
  'bluestacks_nxt',
  'directxredist',
  'gameinputredist',
  'sp driver',
  'steam game idler',
  'game cheats manager',
  'vortex',
  'vortex mods',
  'unity',
  'hydra',
  'launcher',
  'nexa',
  'randevo',
  'studio hub',
  'deskbox',
  'ai_agent',
  'projects',
  'src',
  'root',
  'steam',
  'steamlibrary',
  'epic games',
  'riot games',
  'xboxgames',
  'games',
  'oyunlar',
  'oyun',
  'pc games',
  'ea games',
  'gog games',
  'ubisoft game launcher',
]);

function getAllSystemDrives(): string[] {
  const drives: string[] = [];
  for (let code = 67; code <= 90; code++) {
    const root = `${String.fromCharCode(code)}:\\`;
    try {
      if (fs.existsSync(root)) drives.push(root);
    } catch {
      // skip inaccessible drive
    }
  }
  return drives;
}

interface CoverCacheEntry {
  coverUrl: string;
  resolvedName?: string;
}

function readCoverCache(): Record<string, CoverCacheEntry> {
  try {
    if (!fs.existsSync(COVER_CACHE_FILE)) return {};
    return JSON.parse(fs.readFileSync(COVER_CACHE_FILE, 'utf-8'));
  } catch {
    return {};
  }
}

function writeCoverCache(cache: Record<string, CoverCacheEntry>): void {
  try {
    fs.mkdirSync(path.dirname(COVER_CACHE_FILE), { recursive: true });
    fs.writeFileSync(COVER_CACHE_FILE, JSON.stringify(cache, null, 2), 'utf-8');
  } catch {
    // ignore
  }
}

function readCustomGamePaths(): string[] {
  try {
    if (!fs.existsSync(CUSTOM_GAMES_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(CUSTOM_GAMES_FILE, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function addCustomGamePath(folderPath: string): { ok: boolean; message: string } {
  const resolved = path.resolve(folderPath);
  if (!fs.existsSync(resolved)) return { ok: false, message: 'Seçilen klasör bulunamadı.' };
  const list = readCustomGamePaths();
  if (!list.some((p) => p.toLowerCase() === resolved.toLowerCase())) {
    list.push(resolved);
    fs.mkdirSync(path.dirname(CUSTOM_GAMES_FILE), { recursive: true });
    fs.writeFileSync(CUSTOM_GAMES_FILE, JSON.stringify(list, null, 2), 'utf-8');
  }
  return { ok: true, message: `${path.basename(resolved)} kütüphaneye eklendi.` };
}

function estimateFolderSizeGB(dirPath: string): number {
  let bytes = 0;
  let visited = 0;
  const maxEntries = 3500;
  const walk = (d: string, depth: number) => {
    if (depth > 4 || visited >= maxEntries) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      visited++;
      if (visited >= maxEntries) return;
      const full = path.join(d, e.name);
      try {
        if (e.isFile()) bytes += fs.statSync(full).size;
        else if (e.isDirectory()) walk(full, depth + 1);
      } catch {
        // skip
      }
    }
  };
  walk(dirPath, 0);
  return Math.round((bytes / 1024 ** 3) * 100) / 100;
}

function looksLikeGameFolder(dirPath: string): boolean {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return false;
  }
  let hasExe = false;
  let hasGameIndicator = false;
  const indicatorRe =
    /^(engine|binaries|content|data|data_win|x64|bin|win64|patch|game|easyanticheat|battleye|eaanticheat)$/i;
  const dllRe =
    /(unityplayer|steam_api|nvngx_dlss|amd_fidelityfx|libxess|xinput|d3d11|d3d12|fmod|bink2w64|oo2core|eossdk|physx|crysystem|fc\d\d|wolfteam).*?\.(dll|exe)$/i;

  for (const e of entries) {
    const n = e.name.toLowerCase();
    if (e.isFile()) {
      if (n.endsWith('.exe') && !/unins|setup|redist|crash|helper/i.test(n)) hasExe = true;
      if (dllRe.test(n)) hasGameIndicator = true;
    } else if (e.isDirectory()) {
      if (indicatorRe.test(n)) hasGameIndicator = true;
    }
  }
  if (hasGameIndicator) return true;
  if (hasExe) {
    // Check 1 subfolder deep for game DLLs or large assets (> 200 MB)
    const size = estimateFolderSizeGB(dirPath);
    if (size >= 0.4) return true;
  }
  return false;
}

function findLocalSteamHeaderBase64(appId: string, steamRoots: Set<string>): string | null {
  const rootsToCheck = new Set<string>([
    ...steamRoots,
    'C:\\Program Files (x86)\\Steam',
    'C:\\Program Files\\Steam',
    'D:\\Steam',
  ]);

  for (const root of rootsToCheck) {
    const cacheDir = path.join(root, 'appcache', 'librarycache');
    if (!fs.existsSync(cacheDir)) continue;

    const candidates = [
      path.join(cacheDir, `${appId}_header.jpg`),
      path.join(cacheDir, appId, 'header.jpg'),
      path.join(cacheDir, `${appId}_library_hero.jpg`),
      path.join(cacheDir, appId, 'library_hero.jpg'),
    ];

    for (const file of candidates) {
      if (fs.existsSync(file)) {
        try {
          const buf = fs.readFileSync(file);
          if (buf.length > 1000 && buf.length < 1_500_000) {
            return `data:image/jpeg;base64,${buf.toString('base64')}`;
          }
        } catch {
          // ignore
        }
      }
    }

    const appSubDir = path.join(cacheDir, appId);
    if (fs.existsSync(appSubDir)) {
      try {
        const subFiles = fs.readdirSync(appSubDir);
        const preferred =
          subFiles.find((f) => /header.*\.jpg$/i.test(f)) ||
          subFiles.find((f) => /library_hero.*\.jpg$/i.test(f)) ||
          subFiles.find((f) => /\.jpg$/i.test(f) && !/icon|logo/i.test(f));
        if (preferred) {
          const buf = fs.readFileSync(path.join(appSubDir, preferred));
          if (buf.length > 1000 && buf.length < 1_500_000) {
            return `data:image/jpeg;base64,${buf.toString('base64')}`;
          }
        }
      } catch {
        // ignore
      }
    }
  }
  return null;
}

async function resolveSteamStoreInfo(
  query: string,
  appId?: string
): Promise<{ coverUrl?: string; title?: string }> {
  if (appId) {
    try {
      const resp = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appId}`, {
        signal: AbortSignal.timeout(4500),
      });
      if (resp.ok) {
        const json = (await resp.json()) as Record<
          string,
          { success?: boolean; data?: { name?: string; header_image?: string } }
        >;
        const entry = json[appId];
        if (entry?.success && entry.data) {
          return { coverUrl: entry.data.header_image, title: entry.data.name };
        }
      }
    } catch {
      // fall through
    }
  }

  const cleanQuery = query.replace(/[®™©:_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleanQuery || cleanQuery.length < 2) return {};
  try {
    const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(cleanQuery)}&l=english&cc=US`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (resp.ok) {
      const json = (await resp.json()) as { items?: Array<{ id: number; name: string }> };
      const first = json.items?.[0];
      if (first?.id) {
        return {
          coverUrl: `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${first.id}/header.jpg`,
          title: first.name,
        };
      }
    }
  } catch {
    // ignore
  }
  return {};
}

function detectAntiCheat(gameName: string, installPath: string): { hasAntiCheat: boolean; antiCheatName?: string } {
  for (const known of KNOWN_AC_GAME_NAMES) {
    if (known.pattern.test(gameName)) {
      return { hasAntiCheat: true, antiCheatName: known.name };
    }
  }
  if (!fs.existsSync(installPath)) return { hasAntiCheat: false };

  try {
    const topEntries = fs.readdirSync(installPath);
    for (const entry of topEntries) {
      for (const sig of ANTI_CHEAT_SIGNATURES) {
        if (sig.pattern.test(entry)) return { hasAntiCheat: true, antiCheatName: sig.name };
      }
    }
    for (const sub of ['Binaries', 'EasyAntiCheat', 'BattlEye', 'bin', '__Installer']) {
      const subPath = path.join(installPath, sub);
      if (fs.existsSync(subPath) && fs.statSync(subPath).isDirectory()) {
        for (const sig of ANTI_CHEAT_SIGNATURES) {
          if (sig.pattern.test(sub)) return { hasAntiCheat: true, antiCheatName: sig.name };
        }
        const subEntries = fs.readdirSync(subPath);
        for (const entry of subEntries) {
          for (const sig of ANTI_CHEAT_SIGNATURES) {
            if (sig.pattern.test(entry)) return { hasAntiCheat: true, antiCheatName: sig.name };
          }
        }
      }
    }
  } catch {
    // ignore
  }
  return { hasAntiCheat: false };
}

function parseVdfLibraryPaths(vdfContent: string): string[] {
  const paths: string[] = [];
  const regex = /"path"\s+"([^"]+)"/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(vdfContent)) !== null) {
    const cleaned = match[1].replace(/\\\\/g, '\\');
    if (fs.existsSync(cleaned)) paths.push(cleaned);
  }
  return paths;
}

function scanSteamGames(drives: string[]): { games: InstalledGame[]; steamRoots: Set<string> } {
  const games: InstalledGame[] = [];
  const steamRoots = new Set<string>();

  for (const drive of drives) {
    for (const rel of ['Steam', 'SteamLibrary', 'Program Files (x86)\\Steam', 'Program Files\\Steam']) {
      const root = path.join(drive, rel);
      if (fs.existsSync(root)) {
        steamRoots.add(root);
        const vdfPath = path.join(root, 'steamapps', 'libraryfolders.vdf');
        if (fs.existsSync(vdfPath)) {
          try {
            const content = fs.readFileSync(vdfPath, 'utf-8');
            for (const libPath of parseVdfLibraryPaths(content)) steamRoots.add(libPath);
          } catch {
            // ignore
          }
        }
      }
    }
  }

  const seenAppIds = new Set<string>();

  for (const root of steamRoots) {
    const steamappsDir = path.join(root, 'steamapps');
    if (!fs.existsSync(steamappsDir)) continue;

    let files: string[] = [];
    try {
      files = fs.readdirSync(steamappsDir).filter((f) => f.startsWith('appmanifest_') && f.endsWith('.acf'));
    } catch {
      continue;
    }

    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(steamappsDir, file), 'utf-8');
        const appId = raw.match(/"appid"\s+"(\d+)"/i)?.[1];
        let name = raw.match(/"name"\s+"([^"]+)"/i)?.[1] || '';
        const installDir = raw.match(/"installdir"\s+"([^"]+)"/i)?.[1];
        const sizeBytes = Number(raw.match(/"SizeOnDisk"\s+"(\d+)"/i)?.[1] || 0);

        if (!appId || !installDir || seenAppIds.has(appId)) continue;
        if (!name || /^appid_\d+$/i.test(name)) name = installDir;
        if (appId === '228980' || /redistributable|proton|steam linux runtime/i.test(name)) continue;

        const fullInstallPath = path.join(steamappsDir, 'common', installDir);
        if (!fs.existsSync(fullInstallPath)) continue;

        seenAppIds.add(appId);
        const ac = detectAntiCheat(name, fullInstallPath);
        const localArt = findLocalSteamHeaderBase64(appId, steamRoots);

        games.push({
          id: `steam-${appId}`,
          name,
          platform: 'Steam',
          installPath: fullInstallPath,
          sizeGB: Math.round((sizeBytes / 1024 ** 3) * 100) / 100,
          coverUrl:
            localArt ||
            `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`,
          hasAntiCheat: ac.hasAntiCheat,
          antiCheatName: ac.antiCheatName,
          appId,
        });
      } catch {
        // skip
      }
    }
  }

  return { games, steamRoots };
}

function scanEpicGames(drives: string[]): InstalledGame[] {
  const games: InstalledGame[] = [];
  const manifestsDir = 'C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests';
  if (fs.existsSync(manifestsDir)) {
    try {
      const files = fs.readdirSync(manifestsDir).filter((f) => f.endsWith('.item'));
      for (const file of files) {
        try {
          const data = JSON.parse(fs.readFileSync(path.join(manifestsDir, file), 'utf-8'));
          if (!data.DisplayName || !data.InstallLocation || !fs.existsSync(data.InstallLocation)) continue;
          const ac = detectAntiCheat(data.DisplayName, data.InstallLocation);
          games.push({
            id: `epic-${data.CatalogItemId || file}`,
            name: data.DisplayName,
            platform: 'Epic',
            installPath: data.InstallLocation,
            sizeGB: Math.round(((data.InstallSize || 0) / 1024 ** 3) * 100) / 100,
            hasAntiCheat: ac.hasAntiCheat,
            antiCheatName: ac.antiCheatName,
          });
        } catch {
          // skip
        }
      }
    } catch {
      // ignore
    }
  }

  // Also scan Epic Games folders directly on all drives
  for (const drive of drives) {
    for (const rel of ['Epic Games', 'epic games', 'Program Files\\Epic Games']) {
      const dir = path.join(drive, rel);
      if (!fs.existsSync(dir)) continue;
      try {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          if (!e.isDirectory() || /^(launcher|directx|epic online)/i.test(e.name)) continue;
          const full = path.join(dir, e.name);
          const ac = detectAntiCheat(e.name, full);
          games.push({
            id: `epic-dir-${e.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
            name: e.name,
            platform: 'Epic',
            installPath: full,
            sizeGB: estimateFolderSizeGB(full),
            hasAntiCheat: ac.hasAntiCheat,
            antiCheatName: ac.antiCheatName,
          });
        }
      } catch {
        // ignore
      }
    }
  }
  return games;
}

function scanAllDrivesLibraries(drives: string[]): InstalledGame[] {
  const games: InstalledGame[] = [];

  const libraryDefs: Array<{ rels: string[]; platform: InstalledGame['platform'] }> = [
    { rels: ['Riot Games'], platform: 'Riot' },
    { rels: ['XboxGames'], platform: 'Xbox' },
    { rels: ['EA Games', 'Program Files\\EA Games', 'Program Files (x86)\\Origin Games'], platform: 'EA' },
    { rels: ['Ubisoft Game Launcher\\games', 'Program Files (x86)\\Ubisoft\\Ubisoft Game Launcher\\games'], platform: 'Ubisoft' },
    { rels: ['GOG Games', 'Program Files (x86)\\GOG Galaxy\\Games'], platform: 'GOG' },
    { rels: ['Program Files\\Rockstar Games', 'Rockstar Games', 'Program Files (x86)\\Battle.net', 'Games', 'Oyunlar', 'Oyun', 'PC Games'], platform: 'PC' },
  ];

  for (const drive of drives) {
    for (const def of libraryDefs) {
      for (const rel of def.rels) {
        const libDir = path.join(drive, rel);
        if (!fs.existsSync(libDir)) continue;
        try {
          for (const e of fs.readdirSync(libDir, { withFileTypes: true })) {
            if (!e.isDirectory()) continue;
            if (/^(riot client|directx|redist|_commonredist|vanguard|launcher)$/i.test(e.name)) continue;
            const full = path.join(libDir, e.name);
            const ac = detectAntiCheat(e.name, full);
            games.push({
              id: `${def.platform.toLowerCase()}-${drive[0]}-${e.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
              name: e.name,
              platform: def.platform,
              installPath: full,
              sizeGB: estimateFolderSizeGB(full),
              hasAntiCheat: ac.hasAntiCheat || def.platform === 'Riot',
              antiCheatName: ac.antiCheatName || (def.platform === 'Riot' ? 'Riot Vanguard' : undefined),
            });
          }
        } catch {
          // ignore
        }
      }
    }

    // Smart top-level standalone game detection on all drives (e.g. D:\EA SPORTS FC 26, D:\City Car Driving, C:\WolfClassic)
    try {
      for (const e of fs.readdirSync(drive, { withFileTypes: true })) {
        if (!e.isDirectory()) continue;
        const lower = e.name.toLowerCase();
        if (IGNORED_ROOT_FOLDERS.has(lower) || lower.startsWith('.') || lower.startsWith('$') || lower.length < 3) {
          continue;
        }
        const full = path.join(drive, e.name);
        if (!looksLikeGameFolder(full)) continue;
        const ac = detectAntiCheat(e.name, full);
        const isEa = /^ea sports|fifa|battlefield/i.test(e.name);
        games.push({
          id: `root-${drive[0]}-${lower.replace(/[^a-z0-9]/g, '')}`,
          name: e.name,
          platform: isEa ? 'EA' : 'PC',
          installPath: full,
          sizeGB: estimateFolderSizeGB(full),
          hasAntiCheat: ac.hasAntiCheat,
          antiCheatName: ac.antiCheatName,
        });
      }
    } catch {
      // ignore
    }
  }

  // User-added custom game folders
  for (const customPath of readCustomGamePaths()) {
    if (!fs.existsSync(customPath)) continue;
    const name = path.basename(customPath);
    const ac = detectAntiCheat(name, customPath);
    games.push({
      id: `custom-${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      name,
      platform: 'PC',
      installPath: customPath,
      sizeGB: estimateFolderSizeGB(customPath),
      hasAntiCheat: ac.hasAntiCheat,
      antiCheatName: ac.antiCheatName,
    });
  }

  return games;
}

export async function scanInstalledGames(): Promise<InstalledGame[]> {
  const drives = getAllSystemDrives();
  const { games: steamGames } = scanSteamGames(drives);
  const all = [...steamGames, ...scanEpicGames(drives), ...scanAllDrivesLibraries(drives)];

  const seen = new Set<string>();
  const unique = all.filter((g) => {
    const key = path.resolve(g.installPath).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const cache = readCoverCache();
  let cacheDirty = false;

  await Promise.all(
    unique.map(async (g) => {
      for (const direct of KNOWN_DIRECT_COVERS) {
        if (direct.pattern.test(g.name)) {
          g.coverUrl = direct.url;
          return;
        }
      }
      if (g.coverUrl && g.coverUrl.startsWith('data:image/')) return;

      const cacheKey = g.id;
      if (cache[cacheKey]?.coverUrl) {
        g.coverUrl = cache[cacheKey].coverUrl;
        if (cache[cacheKey].resolvedName && /^appid_\d+$/i.test(g.name)) {
          g.name = cache[cacheKey].resolvedName!;
        }
        return;
      }

      const info = await resolveSteamStoreInfo(g.name, g.appId);
      if (info.coverUrl) {
        g.coverUrl = info.coverUrl;
        cache[cacheKey] = { coverUrl: info.coverUrl, resolvedName: info.title };
        cacheDirty = true;
      }
      if (info.title && (/^appid_\d+$/i.test(g.name) || g.name === path.basename(g.installPath))) {
        g.name = info.title;
      }
    })
  );

  if (cacheDirty) writeCoverCache(cache);

  return unique.sort((a, b) => b.sizeGB - a.sizeGB || a.name.localeCompare(b.name));
}

// Multi-Core Parallel Compression Engine with Smart Media Skip, Live Saved MB & Instant Cancel
const activeCompactProcs = new Set<ChildProcess>();
let compressionRunning = false;
let cancelRequested = false;

const SKIP_COMPRESS_EXTS = new Set([
  '.mp4', '.mkv', '.avi', '.webm', '.bik', '.bk2', '.mov', '.wmv', '.m4v',
  '.mp3', '.ogg', '.flac', '.aac', '.m4a', '.opus',
  '.zip', '.rar', '.7z', '.gz', '.bz2', '.xz', '.zst', '.cab', '.msi', '.iso',
  '.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif',
]);

interface CompressionBatch {
  dir: string;
  files: string[];
  logicalBytes: number;
}

function buildCompressionBatches(
  rootDir: string,
  isUncompress: boolean
): { batches: CompressionBatch[]; totalFiles: number; skippedFiles: number; totalLogicalBytes: number } {
  const byDir = new Map<string, Array<{ name: string; size: number }>>();
  let totalFiles = 0;
  let skippedFiles = 0;
  let totalLogicalBytes = 0;

  const walk = (d: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) {
        walk(full);
      } else if (e.isFile()) {
        try {
          const st = fs.statSync(full);
          const ext = path.extname(e.name).toLowerCase();
          if (!isUncompress && (st.size < 16384 || SKIP_COMPRESS_EXTS.has(ext))) {
            skippedFiles++;
            continue;
          }
          if (isUncompress && st.size < 4096) {
            skippedFiles++;
            continue;
          }
          let arr = byDir.get(d);
          if (!arr) {
            arr = [];
            byDir.set(d, arr);
          }
          arr.push({ name: e.name, size: st.size });
          totalFiles++;
          totalLogicalBytes += st.size;
        } catch {
          // skip inaccessible
        }
      }
    }
  };

  walk(rootDir);

  const batches: CompressionBatch[] = [];
  for (const [dir, list] of byDir.entries()) {
    // Large files (>= 30 MB) get their own dedicated parallel slot so all cores stay busy!
    const small: Array<{ name: string; size: number }> = [];
    for (const f of list) {
      if (f.size >= 30 * 1024 * 1024) {
        batches.push({ dir, files: [f.name], logicalBytes: f.size });
      } else {
        small.push(f);
      }
    }

    // Group small files in the same directory into fast batches (max 28 files or 5000 chars)
    let curFiles: string[] = [];
    let curBytes = 0;
    let curLen = 0;
    for (const f of small) {
      if (curFiles.length >= 28 || curLen + f.name.length + 4 > 5000) {
        batches.push({ dir, files: curFiles, logicalBytes: curBytes });
        curFiles = [];
        curBytes = 0;
        curLen = 0;
      }
      curFiles.push(f.name);
      curBytes += f.size;
      curLen += f.name.length + 3;
    }
    if (curFiles.length > 0) {
      batches.push({ dir, files: curFiles, logicalBytes: curBytes });
    }
  }

  // Sort biggest batches first for optimal parallel load balancing (LPT scheduling)
  batches.sort((a, b) => b.logicalBytes - a.logicalBytes);
  return { batches, totalFiles: Math.max(1, totalFiles), skippedFiles, totalLogicalBytes };
}

function runCompactBatch(
  batch: CompressionBatch,
  mode: 'LZX' | 'XPRESS8K' | 'UNCOMPRESS'
): Promise<{ savedBytes: number }> {
  return new Promise((resolve) => {
    if (cancelRequested) {
      resolve({ savedBytes: 0 });
      return;
    }

    const args =
      mode === 'UNCOMPRESS'
        ? ['/u', '/i', '/q', ...batch.files]
        : ['/c', '/i', '/q', `/exe:${mode.toLowerCase()}`, ...batch.files];

    const proc = spawn('compact.exe', args, {
      cwd: batch.dir,
      windowsHide: true,
    });
    activeCompactProcs.add(proc);

    let output = '';
    proc.stdout?.on('data', (d: Buffer) => {
      output += d.toString('utf8');
    });
    proc.stderr?.on('data', (d: Buffer) => {
      output += d.toString('utf8');
    });

    proc.on('close', () => {
      activeCompactProcs.delete(proc);
      if (mode === 'UNCOMPRESS' || cancelRequested) {
        resolve({ savedBytes: 0 });
        return;
      }
      // Extract ratio (e.g., "1,6 to 1" or "1.6 to 1") to compute exact saved bytes cleanly across locales
      const ratioMatch = output.match(/(\d+[.,]\d+)\s*(?:to|ile|-)\s*1/i);
      if (ratioMatch) {
        const ratio = Number(ratioMatch[1].replace(',', '.'));
        if (ratio > 1.01) {
          const saved = Math.max(0, batch.logicalBytes - batch.logicalBytes / ratio);
          resolve({ savedBytes: saved });
          return;
        }
      }
      resolve({ savedBytes: 0 });
    });

    proc.on('error', () => {
      activeCompactProcs.delete(proc);
      resolve({ savedBytes: 0 });
    });
  });
}

export function cancelActiveCompression(): { ok: boolean } {
  cancelRequested = true;
  for (const proc of activeCompactProcs) {
    try {
      proc.kill('SIGKILL');
    } catch {
      // ignore
    }
  }
  activeCompactProcs.clear();
  return { ok: true };
}

export async function compressGameFolderLive(
  gameId: string,
  installPath: string,
  mode: 'LZX' | 'XPRESS8K' | 'UNCOMPRESS',
  onProgress: (ev: CompressionProgressEvent) => void
): Promise<{ ok: boolean; message: string; output: string }> {
  const resolved = path.resolve(installPath);
  if (!fs.existsSync(resolved)) {
    return { ok: false, message: 'Oyun klasörü bulunamadı.', output: '' };
  }
  if (compressionRunning) {
    return {
      ok: false,
      message: 'Şu an başka bir oyun sıkıştırılıyor — önce tamamlanmasını bekle veya iptal et.',
      output: '',
    };
  }

  compressionRunning = true;
  cancelRequested = false;

  const workers = Math.min(8, Math.max(4, Math.floor(os.cpus().length / 2) || 4));
  const startTime = Date.now();

  onProgress({
    gameId,
    mode,
    percent: 0,
    processedFiles: 0,
    totalFiles: 0,
    skippedFiles: 0,
    savedMB: 0,
    workers,
    currentFile: 'Dosyalar analiz ediliyor (video/ses filtresi)...',
    elapsedSec: 0,
    etaSec: null,
  });

  try {
    const { batches, totalFiles, skippedFiles, totalLogicalBytes } = buildCompressionBatches(
      resolved,
      mode === 'UNCOMPRESS'
    );

    if (batches.length === 0) {
      return {
        ok: true,
        message: 'Bu oyundaki tüm dosyalar zaten sıkıştırılmış veya medya formatında.',
        output: skippedFiles > 0 ? `${skippedFiles} medya dosyası atlandı` : '',
      };
    }

    let nextIndex = 0;
    let processedFiles = 0;
    let processedBytes = 0;
    let totalSavedBytes = 0;
    let currentFile = batches[0]?.files[0] || 'Başlatılıyor...';

    const emitProgress = () => {
      const elapsedSec = Math.max(1, Math.floor((Date.now() - startTime) / 1000));
      const percent =
        totalLogicalBytes > 0
          ? Math.min(99, Math.round((processedBytes / totalLogicalBytes) * 100))
          : Math.min(99, Math.round((processedFiles / totalFiles) * 100));

      let etaSec: number | null = null;
      if (processedBytes > 0 && percent > 1 && percent < 99) {
        const bytesPerSec = processedBytes / elapsedSec;
        if (bytesPerSec > 0) {
          etaSec = Math.max(1, Math.round((totalLogicalBytes - processedBytes) / bytesPerSec));
        }
      }

      onProgress({
        gameId,
        mode,
        percent,
        processedFiles,
        totalFiles,
        skippedFiles,
        savedMB: Math.round((totalSavedBytes / (1024 * 1024)) * 10) / 10,
        workers,
        currentFile,
        elapsedSec,
        etaSec,
      });
    };

    const tickTimer = setInterval(emitProgress, 500);
    emitProgress();

    const workerLoop = async () => {
      while (!cancelRequested) {
        const idx = nextIndex++;
        if (idx >= batches.length) break;
        const batch = batches[idx];
        currentFile = batch.files[0] || currentFile;
        const res = await runCompactBatch(batch, mode);
        if (cancelRequested) break;
        processedFiles += batch.files.length;
        processedBytes += batch.logicalBytes;
        totalSavedBytes += res.savedBytes;
      }
    };

    await Promise.all(Array.from({ length: Math.min(workers, batches.length) }, () => workerLoop()));
    clearInterval(tickTimer);

    if (cancelRequested) {
      return { ok: false, message: 'Sıkıştırma iptal edildi.', output: '' };
    }

    const totalSavedMB = Math.round((totalSavedBytes / (1024 * 1024)) * 10) / 10;
    const savedLabel =
      totalSavedMB >= 1024
        ? `+${(totalSavedMB / 1024).toFixed(2)} GB yer açıldı`
        : totalSavedMB > 0
        ? `+${totalSavedMB} MB yer açıldı`
        : 'Dosyalar zaten optimum boyuttaydı';

    onProgress({
      gameId,
      mode,
      percent: 100,
      processedFiles: totalFiles,
      totalFiles,
      skippedFiles,
      savedMB: totalSavedMB,
      workers,
      currentFile: 'Tamamlandı',
      elapsedSec: Math.max(1, Math.floor((Date.now() - startTime) / 1000)),
      etaSec: 0,
    });

    return {
      ok: true,
      message:
        mode === 'UNCOMPRESS'
          ? 'Oyun dosyaları orijinal sıkıştırılmamış haline döndürüldü.'
          : `Çok çekirdekli ${mode} sıkıştırması tamamlandı (${workers} paralel işçi).`,
      output: mode === 'UNCOMPRESS' ? '' : `${savedLabel} • ${skippedFiles} medya dosyası atlandı`,
    };
  } finally {
    compressionRunning = false;
    activeCompactProcs.clear();
  }
}

function findMainGameExecutable(installPath: string): string | null {
  if (!fs.existsSync(installPath)) return null;
  const badRe = /(unins|setup|redist|crash|report|helper|launcher|updater|vc_redist|dxsetup|easyanticheat|battleye)/i;
  const candidates: Array<{ full: string; size: number; depth: number }> = [];

  const walk = (d: string, depth: number) => {
    if (depth > 2) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isFile() && e.name.toLowerCase().endsWith('.exe') && !badRe.test(e.name)) {
        try {
          candidates.push({ full, size: fs.statSync(full).size, depth });
        } catch {
          // ignore
        }
      } else if (e.isDirectory()) {
        walk(full, depth + 1);
      }
    }
  };
  walk(installPath, 0);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.depth - b.depth || b.size - a.size);
  return candidates[0].full;
}

export async function boostAndLaunchGame(game: InstalledGame): Promise<{ ok: boolean; message: string }> {
  try {
    await Promise.all([toggleGameMode(true), toggleTimerResolution(true)]);
  } catch {
    // non-fatal if powercfg blocked
  }

  if (game.platform === 'Steam' && game.appId) {
    try {
      await shell.openExternal(`steam://rungameid/${game.appId}`);
      return {
        ok: true,
        message: `${game.name} için Oyun Modu + 0.5 ms Zamanlayıcı açıldı ve oyun başlatılıyor!`,
      };
    } catch {
      // fall through to local exe
    }
  }

  const exePath = findMainGameExecutable(game.installPath);
  if (!exePath) {
    return {
      ok: true,
      message: `Oyun Modu + 0.5 ms Zamanlayıcı açıldı! (Otomatik başlatılacak .exe bulunamadı, oyunu normal açabilirsin.)`,
    };
  }

  try {
    const child = spawn(exePath, [], {
      cwd: path.dirname(exePath),
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
    return {
      ok: true,
      message: `${game.name} hızlandırıldı (Oyun Modu + 0.5 ms) ve başlatılıyor!`,
    };
  } catch {
    return {
      ok: false,
      message: `${game.name} başlatılamadı (yönetici izni gerekiyor olabilir).`,
    };
  }
}
