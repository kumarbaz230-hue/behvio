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

export type NavTab =
  | 'dashboard'
  | 'hardware'
  | 'games'
  | 'upscaler'
  | 'framegen'
  | 'osd'
  | 'wallpaper'
  | 'toolbox'
  | 'patchhub'
  | 'optimizer'
  | 'uninstaller'
  | 'network'
  | 'settings';

export interface BehvioBridge {
  window: {
    minimize: () => Promise<void>;
    minimizeToTray?: () => Promise<void>;
    maximize: () => Promise<void>;
    close: () => Promise<void>;
    onIdleChange: (cb: (idle: boolean) => void) => () => void;
  };
  shell: {
    openPath: (targetPath: string) => Promise<void>;
    getDataDir: () => Promise<string>;
    openExternal: (url: string) => Promise<void>;
  };
  updater: {
    check: () => Promise<{
      ok: boolean;
      state: 'available' | 'latest' | 'error';
      message: string;
      version?: string;
      downloadUrl?: string;
    }>;
    downloadAndInstall: (
      downloadUrl: string,
      version: string
    ) => Promise<{ ok: boolean; message: string }>;
    onStatus: (
      cb: (ev: {
        state: string;
        message: string;
        version?: string;
        downloadUrl?: string;
        percent?: number;
      }) => void
    ) => () => void;
  };
  hardware: {
    getStatic: (force?: boolean) => Promise<StaticHardwareInfo>;
    getLive: () => Promise<LiveTelemetry>;
    runAudit: () => Promise<HardwareAuditReport>;
    cleanShaderCache: () => Promise<{ freedMB: number; deletedFiles: number; skippedFiles: number }>;
  };
  games: {
    scan: () => Promise<InstalledGame[]>;
    addCustomFolder: () => Promise<{ ok: boolean; message: string; games?: InstalledGame[] }>;
    compress: (
      gameId: string,
      installPath: string,
      mode: 'LZX' | 'XPRESS8K' | 'UNCOMPRESS'
    ) => Promise<{ ok: boolean; message: string; output: string }>;
    cancelCompress: () => Promise<{ ok: boolean }>;
    boostAndLaunch: (game: InstalledGame) => Promise<{ ok: boolean; message: string }>;
    onCompressProgress: (cb: (ev: CompressionProgressEvent) => void) => () => void;
  };
  upscaler: {
    scan: () => Promise<UpscalerEntry[]>;
    fetchManifest: (force?: boolean) => Promise<UpscalerManifestCatalog>;
    downloadAndSwap: (
      targetPath: string,
      downloadUrl: string,
      version: string,
      hasAntiCheat: boolean
    ) => Promise<{ ok: boolean; message: string }>;
    backup: (filePath: string) => Promise<{ ok: boolean; message: string }>;
    restore: (filePath: string) => Promise<{ ok: boolean; message: string }>;
    pickAndSwap: (
      targetPath: string,
      hasAntiCheat: boolean
    ) => Promise<{ ok: boolean; message: string }>;
  };
  framegen: {
    getEnv: () => Promise<FrameGenEnvironment>;
    scaleForeground: (
      options?: Partial<FrameGenOptions>
    ) => Promise<{ ok: boolean; message: string; title?: string }>;
    restoreScaled: () => Promise<{ ok: boolean; message: string }>;
    toggleHud: (show: boolean, options?: Partial<FrameGenOptions>) => Promise<{ ok: boolean }>;
    onMetrics: (cb: (m: FrameGenHudMetrics | null) => void) => () => void;
    onHotkeyScale: (cb: () => void) => () => void;
  };
  optimizer: {
    scanJunk: () => Promise<JunkCategory[]>;
    cleanJunk: (ids: string[]) => Promise<{ freedMB: number; deletedFiles: number }>;
    listStartup: () => Promise<StartupAppItem[]>;
    toggleStartup: (item: StartupAppItem, enable: boolean) => Promise<{ ok: boolean; message: string }>;
    getTweaks: () => Promise<GamingTweaksState>;
    setTweak: (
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
    ) => Promise<{ ok: boolean; message: string; state: GamingTweaksState }>;
    purgeStandbyRam: () => Promise<{
      ok: boolean;
      message: string;
      beforeFreeGB: number;
      afterFreeGB: number;
      freedMB: number;
    }>;
    applyProBundle: () => Promise<{ ok: boolean; message: string; state: GamingTweaksState }>;
  };
  uninstaller: {
    list: () => Promise<InstalledProgramItem[]>;
    standard: (prog: InstalledProgramItem) => Promise<{ ok: boolean; message: string }>;
    previewForce: (prog: InstalledProgramItem) => Promise<ForceRemovePreview>;
    executeForce: (preview: ForceRemovePreview) => Promise<{
      ok: boolean;
      message: string;
      deletedFolders: number;
      killedProcesses: number;
    }>;
  };
  booster: {
    getState: () => Promise<BoosterState>;
    toggleGameMode: (enable: boolean) => Promise<{ ok: boolean; message: string; state: BoosterState }>;
    toggleLaptopCool: (enable: boolean) => Promise<{ ok: boolean; message: string; state: BoosterState }>;
    lowerPriority: (processName: string) => Promise<{ ok: boolean; message: string }>;
    scanCrashes: () => Promise<CrashEventItem[]>;
  };
  network: {
    pingServers: () => Promise<ServerPingResult[]>;
    getStatus: () => Promise<NetworkStatusReport>;
    enableDpiBypass: (
      interfaceAlias: string,
      dpiMode?: 'mode1' | 'mode2' | 'mode3'
    ) => Promise<{ ok: boolean; message: string }>;
    disableDpiBypass: (interfaceAlias: string) => Promise<{ ok: boolean; message: string }>;
    enableStabilizer: (interfaceAlias: string) => Promise<{ ok: boolean; message: string }>;
    disableStabilizer: (interfaceAlias: string) => Promise<{ ok: boolean; message: string }>;
    optimizeRoute: (
      regionId: string,
      interfaceAlias: string,
      useBackboneTunnel: boolean,
      vpnMode?: 'warp-scan' | 'country-cfon' | 'custom-wg',
      customWgPath?: string | null
    ) => Promise<RouteOptimizeResult>;
    resetRoute: (interfaceAlias: string) => Promise<{ ok: boolean; message: string }>;
    pickWgConf: () => Promise<{ ok: boolean; path?: string; name?: string }>;
    flushDns: () => Promise<{ ok: boolean; message: string }>;
    diagnoseNetShield: () => Promise<{
      serviceState: 'RUNNING' | 'STOPPED' | 'NOT_INSTALLED' | 'UNKNOWN';
      driverState: 'RUNNING' | 'STOPPED' | 'NOT_INSTALLED' | 'UNKNOWN';
      processRunning: boolean;
      dnsOk: boolean;
      discordOk: boolean;
      discordApiOk: boolean;
      discordGatewayOk: boolean;
      httpsOk: boolean;
      latencyMs: number | null;
      summary: string;
    }>;
  };
  autopatch: {
    scan: () => Promise<AutoPatchGameItem[]>;
    install: (
      installPath: string,
      engineType: 'Unity-Mono' | 'Unity-IL2CPP',
      targetLang: string,
      hasAntiCheat: boolean
    ) => Promise<{ ok: boolean; message: string }>;
    uninstall: (installPath: string) => Promise<{ ok: boolean; message: string }>;
    searchCommunity: (gameQuery: string) => Promise<CommunityPatchRepo[]>;
    installCommunityPatch: (
      patchId: number,
      patchName: string,
      downloadUrl: string,
      assetName: string,
      targetDir?: string
    ) => Promise<{ ok: boolean; message: string }>;
    installLocalPatch: (
      targetDir: string,
      gameName: string
    ) => Promise<{ ok: boolean; message: string; patchId?: number }>;
    uninstallCommunityPatch: (patchId: number) => Promise<{ ok: boolean; message: string }>;
  };
  wallpaper: {
    fetchCommunity: (force?: boolean) => Promise<{
      ok: boolean;
      items: CommunityWallpaperItem[];
      categories: string[];
      message?: string;
    }>;
    getState: () => Promise<WallpaperState>;
    applyCommunity: (
      item: CommunityWallpaperItem,
      targetDisplayId?: number | 'all'
    ) => Promise<{ ok: boolean; message: string; state: WallpaperState }>;
    pickLocal: (
      targetDisplayId?: number | 'all'
    ) => Promise<{ ok: boolean; message: string; state: WallpaperState }>;
    setSettings: (opts: { muted?: boolean; autoPauseOnGame?: boolean }) => Promise<WallpaperState>;
    stop: (targetDisplayId?: number | 'all') => Promise<WallpaperState>;
    listDisplays: () => Promise<
      Array<{ id: number; label: string; width: number; height: number; isPrimary: boolean }>
    >;
    searchWallhaven: (
      query: string,
      page?: number,
      sorting?: 'relevance' | 'toplist' | 'random'
    ) => Promise<{
      ok: boolean;
      items: Array<{ id: string; title: string; thumbUrl: string; fullUrl: string; resolution: string }>;
    }>;
    searchReddit: (
      topic?: string,
      page?: number
    ) => Promise<{
      ok: boolean;
      items: Array<{ id: string; title: string; thumbUrl: string; fullUrl: string; resolution: string }>;
    }>;
    searchLiveVideos: (
      query?: string,
      page?: number
    ) => Promise<{
      ok: boolean;
      items: Array<{ id: string; title: string; thumbUrl: string; videoUrl: string; resolution: string }>;
    }>;
    applyRemoteVideo: (
      videoUrl: string,
      title: string,
      targetDisplayId?: number | 'all'
    ) => Promise<{ ok: boolean; message: string; state: WallpaperState }>;
    applyShader: (
      shaderId: string,
      title: string,
      targetDisplayId?: number | 'all'
    ) => Promise<{ ok: boolean; message: string; state: WallpaperState }>;
    applyStatic: (imageUrl: string, title: string) => Promise<{ ok: boolean; message: string }>;
  };
  toolbox: {
    getAdBlockStatus: () => Promise<{ active: boolean; blockedDomains: number }>;
    toggleAdBlock: (enable: boolean) => Promise<{
      ok: boolean;
      message: string;
      active: boolean;
      blockedDomains: number;
    }>;
    getMacroStatus: () => Promise<{ running: boolean }>;
    startMacro: (opts: {
      mode: 'mouse-left' | 'mouse-right' | 'keyboard' | 'sequence';
      cps: number;
      keys: string;
      hotkeyVk: number;
      repeatCount?: number;
      steps?: Array<{ type: 'key' | 'mouse-left' | 'mouse-right' | 'delay'; value: string | number }>;
    }) => Promise<{ ok: boolean; message: string; running: boolean }>;
    stopMacro: () => Promise<{ ok: boolean; running: boolean; message: string }>;
    scanDeletedMedia: () => Promise<
      Array<{ id: string; name: string; path: string; sizeMB: number; ext: string; modifiedAt: string }>
    >;
    recoverMedia: (filePaths: string[]) => Promise<{ ok: boolean; message: string; restored: number }>;
    scanErrors: () => Promise<
      Array<{
        time: string;
        app: string;
        code: string;
        summary: string;
        suggestedFix?: 'vcredist' | 'sfc' | 'network-winsock' | 'shader-temp';
        fixLabel?: string;
      }>
    >;
    runRepair: (
      repairId: 'vcredist' | 'sfc' | 'network-winsock' | 'shader-temp'
    ) => Promise<{ ok: boolean; message: string }>;
    launchRemote: (connectId?: string) => Promise<{ ok: boolean; message: string }>;
  };
  remote: {
    getIdentity: () => Promise<{ id: string; password: string }>;
    regenPassword: () => Promise<{ id: string; password: string }>;
    getSourceId: () => Promise<string | null>;
    injectInput: (line: string) => Promise<void>;
    stopInput: () => Promise<void>;
  };
}

declare global {
  interface Window {
    behvio: BehvioBridge;
  }
}
