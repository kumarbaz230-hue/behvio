import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { AutoPatchGameItem, CommunityPatchRepo, InstalledGame } from '../types';
import { runPowerShellUtf8 } from './ps';
import { getBackupsDir, getCacheDir } from '../paths';

const PATCH_CACHE_DIR = getCacheDir('autopatch');
const COMMUNITY_CACHE_DIR = getCacheDir('community_patches');
const COMMUNITY_BACKUP_DIR = getBackupsDir('community_patches');

function detectUnityEngine(installPath: string): 'Unity-Mono' | 'Unity-IL2CPP' | null {
  if (!fs.existsSync(installPath)) return null;
  const hasUnityPlayer = fs.existsSync(path.join(installPath, 'UnityPlayer.dll'));
  if (!hasUnityPlayer) return null;

  const isIl2Cpp = fs.existsSync(path.join(installPath, 'GameAssembly.dll'));
  return isIl2Cpp ? 'Unity-IL2CPP' : 'Unity-Mono';
}

function readInstalledPatchLang(installPath: string): { installed: boolean; lang: string } {
  const cfgPath = path.join(installPath, 'BepInEx', 'config', 'AutoTranslatorConfig.ini');
  const pluginDll = path.join(
    installPath,
    'BepInEx',
    'plugins',
    'XUnity.AutoTranslator',
    'XUnity.AutoTranslator.Plugin.Core.dll'
  );
  const il2cppPluginDll = path.join(
    installPath,
    'BepInEx',
    'plugins',
    'XUnity.AutoTranslator',
    'XUnity.AutoTranslator.Plugin.BepInEx.IL2CPP.dll'
  );
  const installed =
    fs.existsSync(path.join(installPath, 'winhttp.dll')) &&
    (fs.existsSync(pluginDll) || fs.existsSync(il2cppPluginDll) || fs.existsSync(path.join(installPath, 'BepInEx')));

  let lang = 'tr';
  if (fs.existsSync(cfgPath)) {
    try {
      const raw = fs.readFileSync(cfgPath, 'utf-8');
      const m = raw.match(/^Language=(.+)$/m);
      if (m) lang = m[1].trim();
    } catch {
      // ignore
    }
  }
  return { installed, lang };
}

export async function scanAutoPatchGames(games: InstalledGame[]): Promise<AutoPatchGameItem[]> {
  const results: AutoPatchGameItem[] = [];
  for (const g of games) {
    const engineType = detectUnityEngine(g.installPath);
    if (!engineType) continue;
    const status = readInstalledPatchLang(g.installPath);
    results.push({
      gameId: g.id,
      gameName: g.name,
      platform: g.platform,
      coverUrl: g.coverUrl,
      installPath: g.installPath,
      engineType,
      hasAntiCheat: g.hasAntiCheat,
      antiCheatName: g.antiCheatName,
      patchInstalled: status.installed,
      targetLang: status.lang,
    });
  }
  return results;
}

async function fetchReleaseZipUrl(
  repo: string,
  assetPattern: RegExp,
  includePrereleases = false
): Promise<{ tag: string; url: string; fileName: string } | null> {
  const endpoint = includePrereleases
    ? `https://api.github.com/repos/${repo}/releases`
    : `https://api.github.com/repos/${repo}/releases/latest`;
  const resp = await fetch(endpoint, {
    headers: { 'User-Agent': 'Behvio-Desktop/0.2' },
    signal: AbortSignal.timeout(12000),
  });
  if (!resp.ok) return null;

  const raw = await resp.json();
  const releases = Array.isArray(raw) ? raw : [raw];
  for (const rel of releases) {
    const asset = (rel.assets || []).find((a: { name?: string }) => a.name && assetPattern.test(a.name));
    if (asset?.browser_download_url && asset.name) {
      return {
        tag: rel.tag_name || 'latest',
        url: asset.browser_download_url,
        fileName: asset.name,
      };
    }
  }
  return null;
}

async function extractArchiveSmart(archivePath: string, destDir: string): Promise<void> {
  const ext = path.extname(archivePath).toLowerCase();
  const escSrc = archivePath.replace(/'/g, "''");
  const escDest = destDir.replace(/'/g, "''");

  if (ext === '.zip') {
    await runPowerShellUtf8(
      `Expand-Archive -LiteralPath '${escSrc}' -DestinationPath '${escDest}' -Force`,
      60000
    );
    return;
  }

  // Try WinRAR / UnRAR or 7-Zip for .rar / .7z packages, fallback to Windows tar.exe (Win 11 23H2+)
  const unrarCandidates = [
    'D:\\WinRAR\\UnRAR.exe',
    'D:\\WinRAR\\WinRAR.exe',
    'C:\\Program Files\\WinRAR\\UnRAR.exe',
    'C:\\Program Files\\WinRAR\\WinRAR.exe',
    'C:\\Program Files (x86)\\WinRAR\\UnRAR.exe',
  ];
  const sevenZipCandidates = [
    'C:\\Program Files\\7-Zip\\7z.exe',
    'D:\\7-Zip\\7z.exe',
    'C:\\Program Files (x86)\\7-Zip\\7z.exe',
  ];

  const unrarExe = ext === '.rar' ? unrarCandidates.find((p) => fs.existsSync(p)) : undefined;
  const sevenExe = sevenZipCandidates.find((p) => fs.existsSync(p));

  if (unrarExe) {
    const out = await runPowerShellUtf8(
      `& '${unrarExe.replace(/'/g, "''")}' x -y -o+ '${escSrc}' '${escDest}\\' | Out-Null; Write-Output "EXIT:$LASTEXITCODE"`,
      60000
    );
    if (out.includes('EXIT:0')) return;
  }

  if (sevenExe) {
    const out = await runPowerShellUtf8(
      `& '${sevenExe.replace(/'/g, "''")}' x -y '-o${escDest}' '${escSrc}' | Out-Null; Write-Output "EXIT:$LASTEXITCODE"`,
      60000
    );
    if (out.includes('EXIT:0')) return;
  }

  // Windows 11 built-in libarchive tar.exe supports .rar, .7z, .zip natively!
  const tarOut = await runPowerShellUtf8(
    `& tar.exe -xf '${escSrc}' -C '${escDest}'; Write-Output "EXIT:$LASTEXITCODE"`,
    60000
  );
  if (!tarOut.includes('EXIT:0')) {
    throw new Error(`${ext} arşivi açılamadı (arşiv şifreli veya bozuk olabilir).`);
  }
}

async function downloadAndCacheZip(url: string, fileName: string, dir = PATCH_CACHE_DIR): Promise<string> {
  fs.mkdirSync(dir, { recursive: true });
  const zipPath = path.join(dir, fileName);
  if (fs.existsSync(zipPath) && fs.statSync(zipPath).size > 20_000) {
    return zipPath;
  }
  const resp = await fetch(url, {
    headers: { 'User-Agent': 'Behvio-Desktop/0.2' },
    signal: AbortSignal.timeout(60000),
  });
  if (!resp.ok) {
    throw new Error(`İndirme hatası (HTTP ${resp.status})`);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  fs.writeFileSync(zipPath, buf);
  return zipPath;
}

function buildAutoTranslatorConfig(targetLang: string): string {
  return `[Service]
Endpoint=GoogleTranslateV2
FallbackEndpoint=

[General]
Language=${targetLang}
FromLanguage=en

[Files]
Directory=Translation\\{Lang}\\Text
OutputFile=Translation\\{Lang}\\Text\\_AutoGeneratedTranslations.txt

[TextFrameworks]
EnableUGUI=True
EnableNGUI=True
EnableTextMeshPro=True
EnableTextMesh=True
EnableIMGUI=False

[Behaviour]
MaxCharactersPerTranslation=250
IgnoreWhitespaceInDialogue=True
MinDialogueChars=20
ForceSplitTextAfterCharacters=0
CopyToClipboard=False
MaxClipboardCharacters=250
EnableBatching=True
EnableUIResizing=True
EnableTextPathLogging=False
CacheRegexLookups=False
CacheWhitespaceDifferences=False
GenerateStaticSubstitutionTranslations=False
GeneratePartialTranslations=False
EnableTranslationScoping=True
EnableSilentMode=False
OutputUntranslatableText=False
`;
}

export async function installAutoPatch(
  installPath: string,
  engineType: 'Unity-Mono' | 'Unity-IL2CPP',
  targetLang: string,
  _hasAntiCheat: boolean
): Promise<{ ok: boolean; message: string }> {
  if (!fs.existsSync(installPath)) {
    return { ok: false, message: 'Oyun klasörü bulunamadı.' };
  }

  try {
    const isIl2Cpp = engineType === 'Unity-IL2CPP';
    const [bepRelease, xunityRelease] = isIl2Cpp
      ? await Promise.all([
          fetchReleaseZipUrl('BepInEx/BepInEx', /BepInEx-Unity\.IL2CPP-win-x64-.*\.zip$/i, true),
          fetchReleaseZipUrl('bbepis/XUnity.AutoTranslator', /^XUnity\.AutoTranslator-BepInEx-IL2CPP-[\d.]+\.zip$/i),
        ])
      : await Promise.all([
          fetchReleaseZipUrl('BepInEx/BepInEx', /BepInEx_win_x64_.*\.zip$/i),
          fetchReleaseZipUrl('bbepis/XUnity.AutoTranslator', /^XUnity\.AutoTranslator-BepInEx-[\d.]+\.zip$/i),
        ]);

    if (!bepRelease || !xunityRelease) {
      return { ok: false, message: 'Yama paketleri sunucudan alınamadı.' };
    }

    const [bepZip, xunityZip] = await Promise.all([
      downloadAndCacheZip(bepRelease.url, bepRelease.fileName),
      downloadAndCacheZip(xunityRelease.url, xunityRelease.fileName),
    ]);

    const escDest = installPath.replace(/'/g, "''");
    const escBep = bepZip.replace(/'/g, "''");
    const escXu = xunityZip.replace(/'/g, "''");

    await runPowerShellUtf8(
      `
      Expand-Archive -LiteralPath '${escBep}' -DestinationPath '${escDest}' -Force
      Expand-Archive -LiteralPath '${escXu}' -DestinationPath '${escDest}' -Force
      `,
      35000
    );

    const cfgDir = path.join(installPath, 'BepInEx', 'config');
    fs.mkdirSync(cfgDir, { recursive: true });
    fs.writeFileSync(
      path.join(cfgDir, 'AutoTranslatorConfig.ini'),
      buildAutoTranslatorConfig(targetLang || 'tr'),
      'utf-8'
    );

    return {
      ok: true,
      message: `${engineType} Otomatik Türkçe Yama kuruldu. Oyunu açtığında yazılar doğrudan Türkçe olacak.`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Kurulum hatası';
    return { ok: false, message: `Yama kurulamadı: ${msg}` };
  }
}

export async function uninstallAutoPatch(installPath: string): Promise<{ ok: boolean; message: string }> {
  if (!fs.existsSync(installPath)) {
    return { ok: false, message: 'Oyun klasörü bulunamadı.' };
  }
  try {
    const targets = [
      path.join(installPath, 'BepInEx'),
      path.join(installPath, 'dotnet'),
      path.join(installPath, 'winhttp.dll'),
      path.join(installPath, 'doorstop_config.ini'),
      path.join(installPath, '.doorstop_version'),
      path.join(installPath, 'changelog.txt'),
    ];
    for (const t of targets) {
      if (fs.existsSync(t)) {
        fs.rmSync(t, { recursive: true, force: true });
      }
    }
    return { ok: true, message: 'Oyun içi otomatik çeviri yaması tamamen kaldırıldı.' };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Kaldırma hatası';
    return { ok: false, message: `Yama kaldırılamadı (oyunun kapalı olduğundan emin ol): ${msg}` };
  }
}

function cleanDisplayTitle(rawName: string): string {
  return rawName
    .replace(/[-_]+/g, ' ')
    .replace(/\b(turkce|türkçe|yama|ceviri|çeviri|patch|tr)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || rawName;
}

function matchInstalledGame(repoName: string, games: InstalledGame[]): InstalledGame | undefined {
  const normRepo = repoName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanTokens = cleanDisplayTitle(repoName)
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  let best: InstalledGame | undefined;
  let bestScore = 0;

  for (const g of games) {
    const normGame = g.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normGame && (normRepo.includes(normGame) || normGame.includes(normRepo))) {
      return g;
    }
    if (cleanTokens.length > 0) {
      let score = 0;
      const gLower = g.name.toLowerCase();
      for (const t of cleanTokens) {
        if (gLower.includes(t)) score++;
      }
      if (score > bestScore && score >= Math.min(2, cleanTokens.length)) {
        bestScore = score;
        best = g;
      }
    }
  }
  return best;
}

function getBackupMetaPath(patchId: number): string {
  return path.join(COMMUNITY_BACKUP_DIR, `patch_${patchId}`, 'meta.json');
}

export async function searchCommunityPatches(
  gameQuery: string,
  installedGames: InstalledGame[]
): Promise<CommunityPatchRepo[]> {
  const clean = gameQuery.trim();
  const q = clean ? `${clean} turkce yama` : 'topic:turkce-yama';
  try {
    const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=12`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Behvio-Desktop/0.2' },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      items?: Array<{
        id: number;
        name: string;
        full_name: string;
        description: string | null;
        stargazers_count: number;
        default_branch?: string;
        updated_at: string;
      }>;
    };

    const rawItems = data.items || [];
    const results = await Promise.all(
      rawItems.map(async (item) => {
        let downloadUrl = `https://api.github.com/repos/${item.full_name}/zipball/${item.default_branch || 'main'}`;
        let assetName = `${item.name}.zip`;
        let assetSizeMB = 0;

        // Check if repository has a compiled ZIP release asset (much cleaner & ready-to-install!)
        try {
          const relResp = await fetch(`https://api.github.com/repos/${item.full_name}/releases/latest`, {
            headers: { 'User-Agent': 'Behvio-Desktop/0.2' },
            signal: AbortSignal.timeout(3500),
          });
          if (relResp.ok) {
            const rel = (await relResp.json()) as {
              assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
            };
            const zipAsset = (rel.assets || []).find(
              (a) => a.name && /\.(zip|rar|7z)$/i.test(a.name) && a.browser_download_url
            );
            if (zipAsset?.browser_download_url && zipAsset.name) {
              downloadUrl = zipAsset.browser_download_url;
              assetName = zipAsset.name;
              assetSizeMB = Math.round(((zipAsset.size || 0) / (1024 * 1024)) * 10) / 10;
            }
          }
        } catch {
          // keep zipball fallback
        }

        const matched = matchInstalledGame(item.name, installedGames);
        return {
          id: item.id,
          name: cleanDisplayTitle(item.name),
          description: item.description || 'Doğrulanmış topluluk Türkçe yama paketi',
          rating: item.stargazers_count || 0,
          updatedAt: item.updated_at ? item.updated_at.slice(0, 10) : '',
          downloadUrl,
          assetName,
          assetSizeMB,
          matchedGameId: matched?.id,
          matchedGameName: matched?.name,
          matchedInstallPath: matched?.installPath,
          hasAntiCheat: matched?.hasAntiCheat,
          isInstalledBackup: fs.existsSync(getBackupMetaPath(item.id)),
        };
      })
    );

    return results;
  } catch {
    return [];
  }
}

interface PatchBackupMeta {
  patchId: number;
  patchName: string;
  targetDir: string;
  copiedFiles: string[];
  backedUpFiles: Array<{ rel: string; bakFile: string }>;
}

const SKIP_REPO_ROOT_FILES = new Set([
  'readme.md',
  'license',
  'license.txt',
  'license.md',
  '.gitignore',
  '.gitattributes',
]);

function applyExtractedPatchWithBackup(
  patchId: number,
  patchName: string,
  extractDir: string,
  targetDir: string
): { ok: boolean; message: string; patchId?: number } {
  // Unwrap nested single wrapper folders (up to 2 levels)
  let sourceRoot = extractDir;
  for (let i = 0; i < 2; i++) {
    const entries = fs.readdirSync(sourceRoot, { withFileTypes: true }).filter((e) => !e.name.startsWith('.'));
    if (entries.length === 1 && entries[0].isDirectory()) {
      sourceRoot = path.join(sourceRoot, entries[0].name);
    } else {
      break;
    }
  }

  const backupDir = path.join(COMMUNITY_BACKUP_DIR, `patch_${patchId}`);
  fs.mkdirSync(backupDir, { recursive: true });

  const copiedFiles: string[] = [];
  const backedUpFiles: Array<{ rel: string; bakFile: string }> = [];

  const copyRecursive = (srcDir: string, relBase: string) => {
    const entries = fs.readdirSync(srcDir, { withFileTypes: true });
    for (const e of entries) {
      const lower = e.name.toLowerCase();
      if (relBase === '' && (SKIP_REPO_ROOT_FILES.has(lower) || lower.startsWith('.'))) continue;
      if (/\.(cs|csproj|sln|py|cpp|h|bat|ps1)$/i.test(lower)) continue;

      const srcFull = path.join(srcDir, e.name);
      const relPath = relBase ? path.join(relBase, e.name) : e.name;
      const destFull = path.join(targetDir, relPath);

      if (e.isDirectory()) {
        fs.mkdirSync(destFull, { recursive: true });
        copyRecursive(srcFull, relPath);
      } else if (e.isFile()) {
        fs.mkdirSync(path.dirname(destFull), { recursive: true });
        if (fs.existsSync(destFull)) {
          const bakName = `${crypto.createHash('md5').update(relPath).digest('hex').slice(0, 10)}_${e.name}.bak`;
          const bakFull = path.join(backupDir, bakName);
          if (!fs.existsSync(bakFull)) fs.copyFileSync(destFull, bakFull);
          backedUpFiles.push({ rel: relPath, bakFile: bakFull });
        }
        fs.copyFileSync(srcFull, destFull);
        copiedFiles.push(relPath);
      }
    }
  };

  copyRecursive(sourceRoot, '');

  if (copiedFiles.length === 0) {
    return {
      ok: false,
      message: 'Bu pakette doğrudan kopyalanabilir yama dosyası bulunamadı.',
    };
  }

  const meta: PatchBackupMeta = {
    patchId,
    patchName,
    targetDir,
    copiedFiles,
    backedUpFiles,
  };
  fs.writeFileSync(getBackupMetaPath(patchId), JSON.stringify(meta, null, 2), 'utf-8');

  return {
    ok: true,
    patchId,
    message: `${patchName} yaması oyun klasörüne kuruldu (${copiedFiles.length} dosya kopyalandı, orijinaller yedeklendi).`,
  };
}

export async function installCommunityPatch(
  patchId: number,
  patchName: string,
  downloadUrl: string,
  assetName: string,
  targetDir: string
): Promise<{ ok: boolean; message: string }> {
  if (!targetDir || !fs.existsSync(targetDir)) {
    return { ok: false, message: 'Hedef oyun klasörü bulunamadı.' };
  }

  try {
    const safeZipName = `patch_${patchId}_${assetName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const archivePath = await downloadAndCacheZip(downloadUrl, safeZipName, COMMUNITY_CACHE_DIR);
    const extractDir = path.join(COMMUNITY_CACHE_DIR, `extracted_${patchId}`);
    if (fs.existsSync(extractDir)) fs.rmSync(extractDir, { recursive: true, force: true });
    fs.mkdirSync(extractDir, { recursive: true });

    await extractArchiveSmart(archivePath, extractDir);
    return applyExtractedPatchWithBackup(patchId, patchName, extractDir, targetDir);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Kurulum hatası';
    return { ok: false, message: `Yama indirilemedi veya kurulamadı: ${msg}` };
  }
}

export async function installLocalArchivePatch(
  archivePath: string,
  targetDir: string,
  gameName: string
): Promise<{ ok: boolean; message: string; patchId?: number }> {
  if (!fs.existsSync(archivePath) || !fs.existsSync(targetDir)) {
    return { ok: false, message: 'Yama dosyası veya hedef oyun klasörü bulunamadı.' };
  }
  const patchId = Date.now();
  const patchName = `${gameName} (${path.basename(archivePath)})`;
  try {
    const extractDir = path.join(COMMUNITY_CACHE_DIR, `extracted_local_${patchId}`);
    if (fs.existsSync(extractDir)) fs.rmSync(extractDir, { recursive: true, force: true });
    fs.mkdirSync(extractDir, { recursive: true });

    await extractArchiveSmart(archivePath, extractDir);
    return applyExtractedPatchWithBackup(patchId, patchName, extractDir, targetDir);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Arşiv hatası';
    return { ok: false, message: `Yerel yama kurulamadı: ${msg}` };
  }
}

export async function uninstallCommunityPatch(patchId: number): Promise<{ ok: boolean; message: string }> {
  const metaPath = getBackupMetaPath(patchId);
  if (!fs.existsSync(metaPath)) {
    return { ok: false, message: 'Bu yama için kurulum yedeği bulunamadı.' };
  }
  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as PatchBackupMeta;
    const backedSet = new Map<string, string>();
    for (const b of meta.backedUpFiles) backedSet.set(b.rel, b.bakFile);

    for (const rel of meta.copiedFiles) {
      const targetFile = path.join(meta.targetDir, rel);
      const bakFile = backedSet.get(rel);
      if (bakFile && fs.existsSync(bakFile)) {
        fs.copyFileSync(bakFile, targetFile);
      } else if (fs.existsSync(targetFile)) {
        fs.unlinkSync(targetFile);
      }
    }

    fs.rmSync(path.dirname(metaPath), { recursive: true, force: true });
    return { ok: true, message: `${meta.patchName} yaması kaldırıldı ve orijinal oyun dosyaları geri yüklendi.` };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Kaldırma hatası';
    return { ok: false, message: `Yama kaldırılamadı: ${msg}` };
  }
}
