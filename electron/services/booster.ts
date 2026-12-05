import fs from 'fs';
import path from 'path';
import { BoosterState, CrashEventItem } from '../types';
import { normalizePowerPlanName, runPowerShellUtf8, sanitizeOutput } from './ps';
import { getStateDir } from '../paths';

const STATE_DIR = getStateDir();
const SNAPSHOT_FILE = path.join(STATE_DIR, 'snapshot.json');

const HIGH_PERF_GUID = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';
const BALANCED_GUID = '381b4222-f694-41f0-9685-ff5bb260df2e';

interface SnapshotData {
  originalPowerPlanGuid: string;
  originalPowerPlanName: string;
  gameModeActive: boolean;
  laptopCoolActive: boolean;
  savedAt: string;
}

function readSnapshot(): SnapshotData | null {
  try {
    if (!fs.existsSync(SNAPSHOT_FILE)) return null;
    return JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf-8'));
  } catch {
    return null;
  }
}

function writeSnapshot(data: SnapshotData): void {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

async function getActivePowerPlan(): Promise<{ guid: string; name: string }> {
  const out = await runPowerShellUtf8('chcp 65001 > $null; powercfg /getactivescheme');
  const guid = out.match(/([0-9a-fA-F-]{36})/)?.[1] || BALANCED_GUID;
  const rawName = out.match(/\(([^)]+)\)/)?.[1] || 'Balanced';
  return { guid, name: normalizePowerPlanName(rawName) };
}

export async function getBoosterState(): Promise<BoosterState> {
  const plan = await getActivePowerPlan();
  const snap = readSnapshot();

  const heavyOut = await runPowerShellUtf8(`
    $targets = @('chrome','msedge','Discord','Teams','OneDrive','Adobe','CCXProcess','Spotify','steamwebhelper','EpicWebHelper')
    Get-Process -ErrorAction SilentlyContinue | Where-Object {
      $n = $_.ProcessName
      $targets | Where-Object { $n -like "*$_*" }
    } | Group-Object ProcessName | ForEach-Object {
      [PSCustomObject]@{
        name = $_.Name
        pid = ($_.Group | Select-Object -First 1).Id
        ramMB = [math]::Round((($_.Group | Measure-Object WorkingSet64 -Sum).Sum / 1MB), 0)
      }
    } | Sort-Object ramMB -Descending | Select-Object -First 8 | ConvertTo-Json -Compress
  `);

  let backgroundHeavyApps: BoosterState['backgroundHeavyApps'] = [];
  try {
    if (heavyOut) {
      const parsed = JSON.parse(heavyOut);
      backgroundHeavyApps = Array.isArray(parsed) ? parsed : [parsed];
    }
  } catch {
    // ignore
  }

  return {
    gameModeActive: Boolean(snap?.gameModeActive),
    laptopCoolActive: Boolean(snap?.laptopCoolActive),
    activePowerPlanName: plan.name,
    activePowerPlanGuid: plan.guid,
    hasSnapshot: Boolean(snap),
    snapshotTime: snap?.savedAt,
    backgroundHeavyApps,
  };
}

export async function toggleGameMode(enable: boolean): Promise<{ ok: boolean; message: string; state: BoosterState }> {
  const current = await getActivePowerPlan();
  const existing = readSnapshot();

  if (enable) {
    if (!existing) {
      writeSnapshot({
        originalPowerPlanGuid: current.guid,
        originalPowerPlanName: current.name,
        gameModeActive: true,
        laptopCoolActive: false,
        savedAt: new Date().toLocaleString('tr-TR'),
      });
    } else {
      writeSnapshot({ ...existing, gameModeActive: true });
    }

    await runPowerShellUtf8(`
      $list = powercfg /list
      if ($list -match '${HIGH_PERF_GUID}') {
        powercfg /setactive ${HIGH_PERF_GUID}
      } else {
        $dup = powercfg /duplicatescheme ${HIGH_PERF_GUID}
        if ($dup -match '([0-9a-fA-F-]{36})') { powercfg /setactive $Matches[1] }
      }
      New-Item -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Force | Out-Null
      Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Name 'AutoGameModeEnabled' -Value 1 -Type DWord
    `);

    const state = await getBoosterState();
    return { ok: true, message: 'GAME_MODE_ON', state };
  } else {
    const targetGuid = existing?.originalPowerPlanGuid || BALANCED_GUID;
    await runPowerShellUtf8(`powercfg /setactive ${targetGuid}`);
    if (existing) {
      writeSnapshot({ ...existing, gameModeActive: false });
    }
    const state = await getBoosterState();
    return { ok: true, message: 'GAME_MODE_OFF', state };
  }
}

export async function toggleLaptopCoolMode(enable: boolean): Promise<{ ok: boolean; message: string; state: BoosterState }> {
  const current = await getActivePowerPlan();
  const existing = readSnapshot();

  const val = enable ? 0 : 2;
  await runPowerShellUtf8(`
    powercfg /setacvalueindex SCHEME_CURRENT 54533251-82be-4824-96c1-47b60b740d00 be337238-0d82-4146-a960-4f3749d470c7 ${val}
    powercfg /setdcvalueindex SCHEME_CURRENT 54533251-82be-4824-96c1-47b60b740d00 be337238-0d82-4146-a960-4f3749d470c7 ${val}
    powercfg /setactive SCHEME_CURRENT
  `);

  writeSnapshot({
    originalPowerPlanGuid: existing?.originalPowerPlanGuid || current.guid,
    originalPowerPlanName: existing?.originalPowerPlanName || current.name,
    gameModeActive: existing?.gameModeActive || false,
    laptopCoolActive: enable,
    savedAt: existing?.savedAt || new Date().toLocaleString('tr-TR'),
  });

  const state = await getBoosterState();
  return { ok: true, message: enable ? 'COOL_MODE_ON' : 'COOL_MODE_OFF', state };
}

export async function lowerBackgroundPriority(processName: string): Promise<{ ok: boolean; message: string }> {
  const safeName = processName.replace(/[^a-zA-Z0-9._-]/g, '');
  if (!safeName) return { ok: false, message: 'INVALID_PROCESS' };
  await runPowerShellUtf8(`
    Get-Process -Name '${safeName}' -ErrorAction SilentlyContinue | ForEach-Object {
      try { $_.PriorityClass = 'BelowNormal' } catch {}
    }
  `);
  return { ok: true, message: safeName };
}

export async function scanCrashDetective(): Promise<CrashEventItem[]> {
  const raw = await runPowerShellUtf8(`
    $items = @()
    try {
      $appErr = Get-WinEvent -FilterHashtable @{ LogName='Application'; Id=1000,1002; StartTime=(Get-Date).AddDays(-14) } -MaxEvents 10 -ErrorAction SilentlyContinue
      foreach ($e in $appErr) {
        $m = if ($e.Message) { ($e.Message -replace '\r?\n', ' ') } else { '' }
        $items += [PSCustomObject]@{
          time = $e.TimeCreated.ToString('dd.MM.yyyy HH:mm')
          source = $e.ProviderName
          eventId = $e.Id
          msg = $m.Substring(0, [Math]::Min(320, $m.Length))
        }
      }
    } catch {}
    try {
      $sysErr = Get-WinEvent -FilterHashtable @{ LogName='System'; Id=4101,41; StartTime=(Get-Date).AddDays(-14) } -MaxEvents 8 -ErrorAction SilentlyContinue
      foreach ($e in $sysErr) {
        $m = if ($e.Message) { ($e.Message -replace '\r?\n', ' ') } else { '' }
        $items += [PSCustomObject]@{
          time = $e.TimeCreated.ToString('dd.MM.yyyy HH:mm')
          source = $e.ProviderName
          eventId = $e.Id
          msg = $m.Substring(0, [Math]::Min(320, $m.Length))
        }
      }
    } catch {}
    $items | ConvertTo-Json -Compress
  `, 12000);

  if (!raw) return [];

  let rows: Array<{ time: string; source: string; eventId: number; msg: string }> = [];
  try {
    const parsed = JSON.parse(raw);
    rows = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }

  return rows.map((r) => {
    const m = sanitizeOutput(r.msg || '').replace(/\?/g, '');
    if (r.eventId === 4101 || /nvlddmkm|amdkmdag|display/i.test(m)) {
      return {
        time: r.time,
        source: r.source,
        eventId: r.eventId,
        title: 'GPU Driver Timeout / Reset (TDR 4101)',
        diagnosis: 'GPU driver stopped responding briefly (VRAM overflow, unstable OC/Undervolt, or corrupted shader cache).',
        fixSuggestion: 'Clean GPU Shader Cache, reduce GPU overclock, or update to a stable WHQL driver.',
        severity: 'critical',
      };
    }
    if (r.eventId === 41) {
      return {
        time: r.time,
        source: r.source,
        eventId: r.eventId,
        title: 'Unexpected System Power Loss (Kernel-Power 41)',
        diagnosis: 'System rebooted without a clean shutdown. Common causes: thermal shutdown, PSU instability, or unstable RAM XMP.',
        fixSuggestion: 'Monitor CPU/GPU peak temps, try Laptop Cool Mode, and test RAM XMP stability.',
        severity: 'critical',
      };
    }
    if (/0xc0000005/i.test(m)) {
      const appMatch = m.match(/([a-zA-Z0-9_-]+\.exe)/i)?.[1] || 'Application';
      return {
        time: r.time,
        source: r.source,
        eventId: r.eventId,
        title: `${appMatch} Memory Access Violation (0xc0000005)`,
        diagnosis: 'Process attempted to read/write invalid memory (corrupted game files, RAM XMP instability, or conflicting overlay).',
        fixSuggestion: 'Verify game files via Steam/Epic and disable conflicting third-party overlays.',
        severity: 'warning',
      };
    }
    const appMatch = m.match(/([a-zA-Z0-9_-]+\.exe)/i)?.[1] || r.source;
    return {
      time: r.time,
      source: r.source,
      eventId: r.eventId,
      title: `${appMatch} Application Event (ID ${r.eventId})`,
      diagnosis: m.slice(0, 180) + (m.length > 180 ? '...' : ''),
      fixSuggestion: 'Keep GPU drivers updated and clear Shader Cache after major game patches.',
      severity: 'warning',
    };
  });
}
