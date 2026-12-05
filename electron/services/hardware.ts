import si from 'systeminformation';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { AuditFinding, HardwareAuditReport, LiveTelemetry, StaticHardwareInfo } from '../types';
import { normalizePowerPlanName, runPowerShellUtf8 } from './ps';

const execFileAsync = promisify(execFile);

// Ultra-lightweight pure Node.js CPU delta sampler (0 child processes!)
let prevCpuSample: { idle: number; total: number } | null = null;

function sampleCpuLoadFast(): { loadPercent: number; speedGHz: number } {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  let speedSum = 0;
  for (const cpu of cpus) {
    speedSum += cpu.speed || 0;
    idle += cpu.times.idle;
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.irq + cpu.times.idle;
  }

  let loadPercent = 0;
  if (prevCpuSample) {
    const idleDiff = idle - prevCpuSample.idle;
    const totalDiff = total - prevCpuSample.total;
    if (totalDiff > 0) {
      loadPercent = Math.round(Math.max(0, Math.min(100, (1 - idleDiff / totalDiff) * 100)));
    }
  }
  prevCpuSample = { idle, total };

  const avgMHz = cpus.length > 0 ? speedSum / cpus.length : 0;
  return {
    loadPercent,
    speedGHz: Math.round((avgMHz / 1000) * 100) / 100,
  };
}

// Cached & rate-limited nvidia-smi poller so we never hammer CPU
let nvidiaSmiAvailable: boolean | null = null;
let lastGpuQueryAt = 0;
let lastGpuReading: {
  load: number;
  temp: number;
  vramUsedMB: number;
  vramTotalMB: number;
  powerW: number | null;
} | null = null;

async function queryNvidiaSmiCached(): Promise<typeof lastGpuReading> {
  if (nvidiaSmiAvailable === false) return null;
  const now = Date.now();
  if (lastGpuReading && now - lastGpuQueryAt < 3800) {
    return lastGpuReading;
  }
  lastGpuQueryAt = now;
  try {
    const { stdout } = await execFileAsync(
      'nvidia-smi',
      [
        '--query-gpu=utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw',
        '--format=csv,noheader,nounits',
      ],
      { timeout: 2500, windowsHide: true, encoding: 'utf8' }
    );
    const firstLine = stdout.trim().split(/\r?\n/)[0];
    if (!firstLine) {
      nvidiaSmiAvailable = false;
      return null;
    }
    const parts = firstLine.split(',').map((s) => s.trim());
    const load = Math.round(Number(parts[0]));
    const temp = Math.round(Number(parts[1]));
    const vramUsedMB = Math.round(Number(parts[2]));
    const vramTotalMB = Math.round(Number(parts[3]));
    const powerW = parts[4] && parts[4] !== '[N/A]' ? Math.round(Number(parts[4])) : null;
    if (Number.isNaN(load) || Number.isNaN(temp)) return lastGpuReading;
    nvidiaSmiAvailable = true;
    lastGpuReading = {
      load,
      temp,
      vramUsedMB: Number.isNaN(vramUsedMB) ? 0 : vramUsedMB,
      vramTotalMB: Number.isNaN(vramTotalMB) ? 0 : vramTotalMB,
      powerW: powerW !== null && !Number.isNaN(powerW) ? Math.round(powerW) : null,
    };
    return lastGpuReading;
  } catch {
    nvidiaSmiAvailable = false;
    return null;
  }
}

let cachedStaticInfo: StaticHardwareInfo | null = null;

export async function getStaticHardwareInfo(forceRefresh = false): Promise<StaticHardwareInfo> {
  if (cachedStaticInfo && !forceRefresh) return cachedStaticInfo;

  const [cpu, graphics, mem, memLayout, fsSize, osInfo, battery] = await Promise.all([
    si.cpu(),
    si.graphics(),
    si.mem(),
    si.memLayout(),
    si.fsSize(),
    si.osInfo(),
    si.battery(),
  ]);

  const brandFull = `${cpu.manufacturer} ${cpu.brand}`.replace(/\s+/g, ' ').trim();
  const isX3D = /x3d/i.test(brandFull);
  const isIntelHybrid = /intel/i.test(brandFull) && /(12\d{2}|13\d{2}|14\d{2}|ultra)/i.test(brandFull);
  let architectureNote = 'Standard Multi-Core';
  if (isX3D) architectureNote = 'AMD 3D V-Cache (X3D)';
  else if (isIntelHybrid) architectureNote = 'Intel Hybrid P-Core / E-Core';

  const sticks = memLayout.filter((m) => m.size > 0);
  const maxStickSpeed = sticks.reduce((acc, m) => Math.max(acc, m.clockSpeed || 0), 0);
  const ramType = sticks[0]?.type && sticks[0].type !== 'Unknown' ? sticks[0].type : 'DDR4/DDR5';
  const channelMode: StaticHardwareInfo['ram']['channelMode'] =
    sticks.length >= 2 ? 'Dual/Multi Channel' : sticks.length === 1 ? 'Single Channel' : 'Bilinmiyor';

  const gpus = graphics.controllers
    .filter((g) => g.model && !/microsoft basic/i.test(g.model))
    .map((g) => ({
      name: g.model || 'GPU',
      vendor: g.vendor || '',
      vramMB: g.vram || 0,
      driverVersion: g.driverVersion || 'Standart',
    }));

  const displays = graphics.displays.map((d) => ({
    model: d.model || d.deviceName || 'Display',
    resolution: `${d.currentResX || d.resolutionX || 1920}x${d.currentResY || d.resolutionY || 1080}`,
    currentHz: d.currentRefreshRate || 60,
    isPrimary: Boolean(d.main),
  }));

  const disks = fsSize
    .filter((d) => d.size > 0)
    .map((d) => ({
      mount: d.mount,
      sizeGB: Math.round((d.size / 1024 ** 3) * 10) / 10,
      freeGB: Math.round(((d.size - d.used) / 1024 ** 3) * 10) / 10,
      usedPercent: Math.round(d.use),
      fsType: d.type || 'NTFS',
    }));

  cachedStaticInfo = {
    cpu: {
      brand: brandFull,
      manufacturer: cpu.manufacturer,
      cores: cpu.cores,
      physicalCores: cpu.physicalCores,
      speedGHz: cpu.speedMax || cpu.speed || 0,
      isHybridOrX3D: isX3D || isIntelHybrid,
      architectureNote,
    },
    gpus: gpus.length > 0 ? gpus : [{ name: 'Integrated Graphics', vendor: '', vramMB: 0, driverVersion: '-' }],
    ram: {
      totalGB: Math.round((mem.total / 1024 ** 3) * 10) / 10,
      sticks: sticks.length,
      speedMHz: maxStickSpeed,
      type: ramType,
      channelMode,
    },
    displays,
    disks,
    os: {
      distro: (osInfo.distro || 'Windows').replace(/\?/g, ''),
      release: osInfo.release || '',
      hostname: osInfo.hostname || 'PC',
    },
    isLaptop: Boolean(battery.hasBattery),
  };

  // Seed CPU baseline
  sampleCpuLoadFast();

  return cachedStaticInfo;
}

export async function getLiveTelemetry(): Promise<LiveTelemetry> {
  // Pure Node.js CPU + RAM: near-zero CPU overhead!
  const cpuSample = sampleCpuLoadFast();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;

  const nv = await queryNvidiaSmiCached();

  return {
    timestamp: Date.now(),
    cpuLoad: cpuSample.loadPercent,
    cpuSpeedGHz: cpuSample.speedGHz,
    cpuTemp: null,
    ramUsedGB: Math.round((usedMem / 1024 ** 3) * 10) / 10,
    ramTotalGB: Math.round((totalMem / 1024 ** 3) * 10) / 10,
    ramPercent: Math.round((usedMem / totalMem) * 100),
    gpuLoad: nv ? nv.load : null,
    gpuTemp: nv ? nv.temp : null,
    gpuVramUsedMB: nv ? nv.vramUsedMB : null,
    gpuVramTotalMB: nv ? nv.vramTotalMB : null,
    gpuPowerW: nv ? nv.powerW : null,
  };
}

function getShaderCacheDirs(): string[] {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return [
    path.join(localAppData, 'NVIDIA', 'DXCache'),
    path.join(localAppData, 'NVIDIA', 'GLCache'),
    path.join(localAppData, 'AMD', 'DxCache'),
    path.join(localAppData, 'D3DSCache'),
  ];
}

function getDirSizeBytes(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      try {
        if (entry.isDirectory()) total += getDirSizeBytes(full);
        else if (entry.isFile()) total += fs.statSync(full).size;
      } catch {
        // skip locked
      }
    }
  } catch {
    // skip inaccessible
  }
  return total;
}

export function getShaderCacheSizeMB(): number {
  const bytes = getShaderCacheDirs().reduce((sum, dir) => sum + getDirSizeBytes(dir), 0);
  return Math.round((bytes / (1024 * 1024)) * 10) / 10;
}

export async function cleanShaderCache(): Promise<{ freedMB: number; deletedFiles: number; skippedFiles: number }> {
  let freedBytes = 0;
  let deletedFiles = 0;
  let skippedFiles = 0;

  const cleanDir = (dirPath: string) => {
    if (!fs.existsSync(dirPath)) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      try {
        if (entry.isDirectory()) cleanDir(full);
        else if (entry.isFile()) {
          const stat = fs.statSync(full);
          fs.unlinkSync(full);
          freedBytes += stat.size;
          deletedFiles++;
        }
      } catch {
        skippedFiles++;
      }
    }
  };

  for (const dir of getShaderCacheDirs()) cleanDir(dir);

  return {
    freedMB: Math.round((freedBytes / (1024 * 1024)) * 10) / 10,
    deletedFiles,
    skippedFiles,
  };
}

export async function runHardwareAudit(): Promise<HardwareAuditReport> {
  const hw = await getStaticHardwareInfo(true);
  const shaderCacheMB = getShaderCacheSizeMB();

  const psAudit = await runPowerShellUtf8(`
    chcp 65001 > $null
    $plan = (powercfg /getactivescheme) -join ' '
    $hags = $null
    try { $hags = (Get-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name 'HwSchMode' -ErrorAction Stop).HwSchMode } catch {}
    $gm = $null
    try { $gm = (Get-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\GameBar' -Name 'AutoGameModeEnabled' -ErrorAction Stop).AutoGameModeEnabled } catch {}
    [PSCustomObject]@{ plan=$plan; hags=$hags; gm=$gm } | ConvertTo-Json -Compress
  `);

  let powerPlanName = 'Balanced';
  let hagsEnabled: boolean | null = null;
  let gameModeEnabled: boolean | null = null;

  try {
    if (psAudit) {
      const parsed = JSON.parse(psAudit);
      const match = String(parsed.plan || '').match(/\(([^)]+)\)/);
      if (match) powerPlanName = normalizePowerPlanName(match[1]);
      if (parsed.hags !== null && parsed.hags !== undefined) hagsEnabled = Number(parsed.hags) === 2;
      if (parsed.gm !== null && parsed.gm !== undefined) gameModeEnabled = Number(parsed.gm) === 1;
    }
  } catch {
    // ignore
  }

  const findings: AuditFinding[] = [];
  let score = 100;

  // 1. RAM Speed / XMP & Channel check
  if (hw.ram.channelMode === 'Single Channel') {
    score -= 14;
    findings.push({
      id: 'ram-channel',
      category: 'RAM',
      severity: 'critical',
      title: 'Single Channel RAM',
      detail: `${hw.ram.sticks} RAM module detected (${hw.ram.totalGB} GB). Single channel limits memory bandwidth by 15-25% in CPU-bound games.`,
      impact: '-15% to -25% FPS',
    });
  } else if (hw.ram.speedMHz > 0 && hw.ram.speedMHz <= 2400 && /ddr4/i.test(hw.ram.type)) {
    score -= 10;
    findings.push({
      id: 'ram-xmp',
      category: 'RAM',
      severity: 'warning',
      title: `RAM XMP/EXPO (${hw.ram.speedMHz} MHz)`,
      detail: `DDR4 memory is running at default JEDEC speed (${hw.ram.speedMHz} MHz). Enabling XMP/DOCP in BIOS unlocks free FPS and smoother 1% lows.`,
      impact: '+10-15% Smoothness',
    });
  } else {
    findings.push({
      id: 'ram-ok',
      category: 'RAM',
      severity: 'ok',
      title: `RAM Optimal (${hw.ram.totalGB} GB • ${hw.ram.speedMHz || 'Auto'} MHz)`,
      detail: `${hw.ram.channelMode} • ${hw.ram.sticks} modules active.`,
      impact: 'Optimal',
    });
  }

  // 2. Display Refresh Rate check
  const primaryDisplay = hw.displays.find((d) => d.isPrimary) || hw.displays[0];
  if (primaryDisplay) {
    if (primaryDisplay.currentHz <= 60) {
      score -= 8;
      findings.push({
        id: 'display-hz',
        category: 'Ekran',
        severity: 'warning',
        title: `Display Locked at ${primaryDisplay.currentHz} Hz`,
        detail: `${primaryDisplay.resolution} @ ${primaryDisplay.currentHz} Hz. Verify Windows Display Settings if your monitor supports 120/144/165+ Hz.`,
        impact: 'Motion Clarity',
      });
    } else {
      findings.push({
        id: 'display-ok',
        category: 'Ekran',
        severity: 'ok',
        title: `High Refresh Active (${primaryDisplay.currentHz} Hz)`,
        detail: `${primaryDisplay.resolution} • ${primaryDisplay.currentHz} Hz smooth output enabled.`,
        impact: 'Optimal',
      });
    }
  }

  // 3. Disk Free Space check
  const fullDisks = hw.disks.filter((d) => d.usedPercent >= 85);
  if (fullDisks.length > 0) {
    score -= 10;
    const summary = fullDisks.map((d) => `${d.mount} (${d.usedPercent}% full, ${d.freeGB} GB free)`).join(', ');
    findings.push({
      id: 'disk-full',
      category: 'Depolama',
      severity: 'warning',
      title: 'High SSD Usage — Stutter Risk',
      detail: `${summary}. SSDs above 85% capacity slow down caching. Use Lossless Game Compression to reclaim space.`,
      impact: 'Loading & Stutter',
    });
  } else {
    findings.push({
      id: 'disk-ok',
      category: 'Depolama',
      severity: 'ok',
      title: 'Storage Headroom Healthy',
      detail: 'All drives have ample free space for fast SSD caching.',
      impact: 'Optimal',
    });
  }

  // 4. Shader Cache bloat check
  if (shaderCacheMB >= 400) {
    score -= 6;
    findings.push({
      id: 'shader-cache',
      category: 'GPU',
      severity: 'warning',
      title: `GPU Shader Cache Heavy (${shaderCacheMB} MB)`,
      detail: 'Old compiled shaders after driver updates can trigger micro-stutters in DX12 games.',
      impact: 'Reduce Stutter',
      actionId: 'clean-shader',
      actionLabel: 'Clean Shader Cache',
    });
  } else {
    findings.push({
      id: 'shader-ok',
      category: 'GPU',
      severity: 'ok',
      title: `Shader Cache Clean (${shaderCacheMB} MB)`,
      detail: 'DirectX / NVIDIA / AMD shader cache size is optimal.',
      impact: 'Optimal',
      actionId: 'clean-shader',
      actionLabel: 'Clean Cache',
    });
  }

  // 5. Power Plan check
  const isPerfPlan = /high|ultimate|performance/i.test(powerPlanName);
  if (!isPerfPlan) {
    score -= 7;
    findings.push({
      id: 'power-plan',
      category: 'Windows',
      severity: 'warning',
      title: `Power Plan: ${powerPlanName}`,
      detail: 'Balanced or Power Saver mode parks CPU cores aggressively and can worsen 1% Low FPS.',
      impact: '+1% Low FPS',
      actionId: 'enable-gamemode',
      actionLabel: 'Enable Game Mode',
    });
  } else {
    findings.push({
      id: 'power-ok',
      category: 'Windows',
      severity: 'ok',
      title: `Power Plan: ${powerPlanName}`,
      detail: 'High-performance CPU scheduling is active.',
      impact: 'Optimal',
    });
  }

  // 6. Laptop Thermal Shield
  if (hw.isLaptop) {
    findings.push({
      id: 'laptop-thermal',
      category: 'Termal',
      severity: 'warning',
      title: 'Gaming Laptop Thermal Shield Ready',
      detail: 'Toggle Laptop Cool Mode to cap aggressive CPU Turbo Boost spikes and drop temperatures by 10-20°C.',
      impact: '-15°C Temps',
      actionId: 'laptop-cool',
      actionLabel: 'Toggle Cool Mode',
    });
  }

  // 7. HAGS check
  if (hagsEnabled === false) {
    score -= 4;
    findings.push({
      id: 'hags-off',
      category: 'GPU',
      severity: 'warning',
      title: 'Hardware-Accelerated GPU Scheduling (HAGS) Off',
      detail: 'HAGS is required in Windows Graphics Settings for DLSS 3/4 Frame Generation.',
      impact: 'Frame Gen Ready',
    });
  }

  score = Math.max(40, Math.min(100, score));
  const tier: HardwareAuditReport['tier'] =
    score >= 95 ? 'S+' : score >= 88 ? 'S' : score >= 78 ? 'A' : score >= 65 ? 'B' : 'C';

  return {
    score,
    tier,
    shaderCacheMB,
    powerPlanName,
    hagsEnabled,
    gameModeEnabled,
    findings,
  };
}
