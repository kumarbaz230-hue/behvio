export interface StaticHardwareInfo {
  cpu: {
    brand: string;
    manufacturer: string;
    cores: number;
    physicalCores: number;
    speedGHz: number;
    isHybridOrX3D: boolean;
    architectureNote: string;
  };
  gpus: Array<{
    name: string;
    vendor: string;
    vramMB: number;
    driverVersion: string;
  }>;
  ram: {
    totalGB: number;
    sticks: number;
    speedMHz: number;
    type: string;
    channelMode: 'Dual/Multi Channel' | 'Single Channel' | 'Bilinmiyor';
  };
  displays: Array<{
    model: string;
    resolution: string;
    currentHz: number;
    isPrimary: boolean;
  }>;
  disks: Array<{
    mount: string;
    sizeGB: number;
    freeGB: number;
    usedPercent: number;
    fsType: string;
  }>;
  os: {
    distro: string;
    release: string;
    hostname: string;
  };
  isLaptop: boolean;
}

export interface LiveTelemetry {
  timestamp: number;
  cpuLoad: number;
  cpuSpeedGHz: number;
  cpuTemp: number | null;
  ramUsedGB: number;
  ramTotalGB: number;
  ramPercent: number;
  gpuLoad: number | null;
  gpuTemp: number | null;
  gpuVramUsedMB: number | null;
  gpuVramTotalMB: number | null;
  gpuPowerW: number | null;
}

export interface AuditFinding {
  id: string;
  category: 'RAM' | 'Ekran' | 'Depolama' | 'GPU' | 'Windows' | 'Termal';
  severity: 'critical' | 'warning' | 'ok';
  title: string;
  detail: string;
  impact: string;
  actionId?: 'clean-shader' | 'enable-gamemode' | 'laptop-cool';
  actionLabel?: string;
}

export interface HardwareAuditReport {
  score: number;
  tier: 'S+' | 'S' | 'A' | 'B' | 'C';
  shaderCacheMB: number;
  powerPlanName: string;
  hagsEnabled: boolean | null;
  gameModeEnabled: boolean | null;
  findings: AuditFinding[];
}

export interface InstalledGame {
  id: string;
  name: string;
  platform: 'Steam' | 'Epic' | 'Riot' | 'Xbox' | 'EA' | 'Ubisoft' | 'GOG' | 'PC';
  installPath: string;
  sizeGB: number;
  coverUrl?: string;
  hasAntiCheat: boolean;
  antiCheatName?: string;
  appId?: string;
}

export interface CompressionProgressEvent {
  gameId: string;
  mode: 'LZX' | 'XPRESS8K' | 'UNCOMPRESS';
  percent: number;
  processedFiles: number;
  totalFiles: number;
  skippedFiles: number;
  savedMB: number;
  workers: number;
  currentFile: string;
  elapsedSec: number;
  etaSec: number | null;
}

export type UpscalerTech =
  | 'DLSS'
  | 'DLSS Frame Gen'
  | 'DLSS Ray Recon'
  | 'AMD FSR DX12'
  | 'AMD FSR Vulkan'
  | 'Intel XeSS'
  | 'Intel XeSS FG';

export interface UpscalerEntry {
  id: string;
  gameId: string;
  gameName: string;
  coverUrl?: string;
  platform: string;
  installPath: string;
  hasAntiCheat: boolean;
  antiCheatName?: string;
  tech: UpscalerTech;
  manifestKey: 'dlss' | 'dlss_g' | 'dlss_d' | 'fsr_31_dx12' | 'fsr_31_vk' | 'xess' | 'xess_fg';
  fileName: string;
  filePath: string;
  version: string;
  hasBackup: boolean;
  status: 'up-to-date' | 'outdated' | 'unknown';
}

export interface ManifestDllVersion {
  version: string;
  downloadUrl: string;
  md5Hash: string;
  fileSizeKB: number;
  signedDate: string;
  label: string;
}

export interface UpscalerManifestCatalog {
  updatedAt: string;
  source: string;
  dlss: ManifestDllVersion[];
  dlss_g: ManifestDllVersion[];
  dlss_d: ManifestDllVersion[];
  fsr_31_dx12: ManifestDllVersion[];
  fsr_31_vk: ManifestDllVersion[];
  xess: ManifestDllVersion[];
  xess_fg: ManifestDllVersion[];
}

export interface CrashEventItem {
  time: string;
  source: string;
  eventId: number;
  title: string;
  diagnosis: string;
  fixSuggestion: string;
  severity: 'critical' | 'warning';
}

export interface BoosterState {
  gameModeActive: boolean;
  laptopCoolActive: boolean;
  activePowerPlanName: string;
  activePowerPlanGuid: string;
  hasSnapshot: boolean;
  snapshotTime?: string;
  backgroundHeavyApps: Array<{
    name: string;
    pid: number;
    ramMB: number;
  }>;
}

export interface ServerPingResult {
  id: string;
  game: string;
  region: string;
  host: string;
  avgMs: number | null;
  minMs: number | null;
  maxMs: number | null;
  jitterMs: number | null;
  lossPercent: number;
  quality: 'Mükemmel' | 'İyi' | 'Orta' | 'Kötü' | 'Erişilemedi';
}

export interface NetworkStatusReport {
  adapterName: string;
  interfaceAlias: string;
  connectionType: 'Ethernet' | 'Wi-Fi' | 'Bilinmiyor';
  dnsServers: string[];
  pingSabotageRisk: string[];
  dpiActive: boolean;
  stabilizerActive: boolean;
  activeRouteRegionId?: string | null;
  warpConnected?: boolean;
  vpnMode?: 'off' | 'warp-scan' | 'country-cfon' | 'custom-wg';
  vpnCountry?: string | null;
  customWgPath?: string | null;
}

export interface RouteOptimizeResult {
  ok: boolean;
  message: string;
  regionId?: string;
  beforeMs?: number | null;
  afterMs?: number | null;
  beforeJitter?: number | null;
  afterJitter?: number | null;
  gatewayUsed?: string;
  tunnelActive?: boolean;
}

export interface FrameGenOptions {
  fgType: 'off' | 'fg40' | 'fg45';
  multiplier: 2 | 3 | 4;
  scaleType: 'off' | 'behvio-ai' | 'fsr' | 'nis' | 'fsrcnnx' | 'anime4k' | 'lanczos' | 'integer';
  sharpness?: number;
  captureMethod?: 0 | 1 | 2;
  delaySec?: number;
  windowedScale?: boolean;
  gameMode3d?: boolean;
  frameRateLimit?: number;
  borderless: boolean;
  showFps: boolean;
  hudCorner: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
  hudStyle?: 'glass' | 'transparent';
  hudClickThrough?: boolean;
  hudShowFps?: boolean;
  hudShowGpu?: boolean;
  hudShowCpu?: boolean;
  hudShowRam?: boolean;
  hudShowDisk?: boolean;
}

export interface FrameGenHudMetrics {
  baseFps: number;
  outputFps: number;
  onePercentLowFps: number;
  frameTimeMs: number;
  frameTimeHistory: number[];
  gpuLoad: number;
  gpuTemp: number | null;
  cpuLoad: number;
  cpuTemp: number | null;
  ramPercent: number;
  ramUsedGB: number;
  ramTotalGB: number;
  diskPercent: number;
  modeLabel: string;
  scaleLabel: string;
  windowTitle: string;
}

export interface FrameGenEnvironment {
  hagsEnabled: boolean | null;
  monitorHz: number;
  gpuName: string;
  isScalingActive: boolean;
  scaledWindowTitle: string | null;
  hudActive?: boolean;
  latestMetrics?: FrameGenHudMetrics | null;
}

export interface JunkCategory {
  id: string;
  name: string;
  path: string;
  sizeMB: number;
  fileCount: number;
}

export interface StartupAppItem {
  id: string;
  name: string;
  command: string;
  scope: 'HKCU' | 'HKLM';
  enabled: boolean;
}

export interface GamingTweaksState {
  mouseAccelDisabled: boolean;
  gameDvrDisabled: boolean;
  gameModeEnabled: boolean;
  timerResActive: boolean;
  timerResCurrentMs: number;
  mmcssOptimized: boolean;
  networkThrottleDisabled: boolean;
  powerThrottlingDisabled: boolean;
  hagsEnabled: boolean;
  tcpNoDelayEnabled: boolean;
}

export interface InstalledProgramItem {
  id: string;
  name: string;
  publisher: string;
  version: string;
  sizeMB: number;
  installLocation: string;
  uninstallString: string;
  quietUninstallString: string;
  registryPath: string;
  isSystemProtected: boolean;
}

export interface ForceRemovePreview {
  programName: string;
  registryPath: string;
  runningProcesses: Array<{ pid: number; name: string }>;
  leftoverPaths: Array<{ path: string; sizeMB: number }>;
  totalReclaimMB: number;
  blockedReason?: string;
}

export interface AutoPatchGameItem {
  gameId: string;
  gameName: string;
  platform: string;
  coverUrl?: string;
  installPath: string;
  engineType: 'Unity-Mono' | 'Unity-IL2CPP';
  hasAntiCheat: boolean;
  antiCheatName?: string;
  patchInstalled: boolean;
  targetLang: string;
}

export interface CommunityPatchRepo {
  id: number;
  name: string;
  description: string;
  rating: number;
  updatedAt: string;
  downloadUrl: string;
  assetName: string;
  assetSizeMB: number;
  matchedGameId?: string;
  matchedGameName?: string;
  matchedInstallPath?: string;
  hasAntiCheat?: boolean;
  isInstalledBackup?: boolean;
}

export interface CommunityWallpaperItem {
  id: string;
  title: string;
  category: string;
  folderName: string;
  baseUrl: string;
  coverUrl: string;
  liveUrl: string;
}

export interface WallpaperState {
  active: boolean;
  title: string | null;
  sourcePath: string | null;
  kind: 'video' | 'gif' | 'web' | null;
  muted: boolean;
  autoPauseOnGame: boolean;
  pausedByGame: boolean;
}
