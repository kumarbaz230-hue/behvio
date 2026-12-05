import {
  AutoPatchGameItem,
  CommunityPatchRepo,
  FrameGenEnvironment,
  GamingTweaksState,
  InstalledProgramItem,
  JunkCategory,
  NetworkStatusReport,
  ServerPingResult,
  StartupAppItem,
  UpscalerEntry,
  UpscalerManifestCatalog,
} from '../types/behvio';

/**
 * In-memory session cache so switching sidebar tabs is 0ms instant
 * without re-running PowerShell/disk/network scans every time.
 */
export const pageCache: {
  networkPings: ServerPingResult[] | null;
  networkStatus: NetworkStatusReport | null;
  upscalerEntries: UpscalerEntry[] | null;
  upscalerManifest: UpscalerManifestCatalog | null;
  patchGames: AutoPatchGameItem[] | null;
  communityPatches: CommunityPatchRepo[] | null;
  optimizerJunk: JunkCategory[] | null;
  optimizerStartups: StartupAppItem[] | null;
  optimizerTweaks: GamingTweaksState | null;
  uninstallerPrograms: InstalledProgramItem[] | null;
  frameGenEnv: FrameGenEnvironment | null;
} = {
  networkPings: null,
  networkStatus: null,
  upscalerEntries: null,
  upscalerManifest: null,
  patchGames: null,
  communityPatches: null,
  optimizerJunk: null,
  optimizerStartups: null,
  optimizerTweaks: null,
  uninstallerPrograms: null,
  frameGenEnv: null,
};
