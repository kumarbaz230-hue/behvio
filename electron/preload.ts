import { contextBridge, ipcRenderer } from 'electron';

const behvioApi = {
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    minimizeToTray: () => ipcRenderer.invoke('window:minimizeToTray'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    onIdleChange: (cb: (idle: boolean) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, idle: boolean) => cb(idle);
      ipcRenderer.on('window:idle', listener);
      return () => ipcRenderer.removeListener('window:idle', listener);
    },
  },
  shell: {
    openPath: (targetPath: string) => ipcRenderer.invoke('shell:openPath', targetPath),
    getDataDir: () => ipcRenderer.invoke('shell:getDataDir'),
    openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  },
  updater: {
    check: () => ipcRenderer.invoke('updater:check'),
    downloadAndInstall: (downloadUrl: string, version: string) =>
      ipcRenderer.invoke('updater:downloadAndInstall', downloadUrl, version),
    onStatus: (
      cb: (ev: {
        state: string;
        message: string;
        version?: string;
        downloadUrl?: string;
        percent?: number;
      }) => void
    ) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        payload: {
          state: string;
          message: string;
          version?: string;
          downloadUrl?: string;
          percent?: number;
        }
      ) => cb(payload);
      ipcRenderer.on('updater:status', listener);
      return () => ipcRenderer.removeListener('updater:status', listener);
    },
  },
  hardware: {
    getStatic: (force = false) => ipcRenderer.invoke('hardware:getStatic', force),
    getLive: () => ipcRenderer.invoke('hardware:getLive'),
    runAudit: () => ipcRenderer.invoke('hardware:runAudit'),
    cleanShaderCache: () => ipcRenderer.invoke('hardware:cleanShaderCache'),
  },
  games: {
    scan: () => ipcRenderer.invoke('games:scan'),
    addCustomFolder: () => ipcRenderer.invoke('games:addCustomFolder'),
    compress: (gameId: string, installPath: string, mode: 'LZX' | 'XPRESS8K' | 'UNCOMPRESS') =>
      ipcRenderer.invoke('games:compress', gameId, installPath, mode),
    cancelCompress: () => ipcRenderer.invoke('games:cancelCompress'),
    boostAndLaunch: (game: unknown) => ipcRenderer.invoke('games:boostAndLaunch', game),
    onCompressProgress: (cb: (ev: unknown) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, ev: unknown) => cb(ev);
      ipcRenderer.on('games:compressProgress', listener);
      return () => ipcRenderer.removeListener('games:compressProgress', listener);
    },
  },
  upscaler: {
    scan: () => ipcRenderer.invoke('upscaler:scan'),
    fetchManifest: (force = false) => ipcRenderer.invoke('upscaler:fetchManifest', force),
    downloadAndSwap: (targetPath: string, downloadUrl: string, version: string, hasAntiCheat: boolean) =>
      ipcRenderer.invoke('upscaler:downloadAndSwap', targetPath, downloadUrl, version, hasAntiCheat),
    backup: (filePath: string) => ipcRenderer.invoke('upscaler:backup', filePath),
    restore: (filePath: string) => ipcRenderer.invoke('upscaler:restore', filePath),
    pickAndSwap: (targetPath: string, hasAntiCheat: boolean) =>
      ipcRenderer.invoke('upscaler:pickAndSwap', targetPath, hasAntiCheat),
  },
  framegen: {
    getEnv: () => ipcRenderer.invoke('framegen:getEnv'),
    scaleForeground: (options?: unknown) => ipcRenderer.invoke('framegen:scaleForeground', options),
    restoreScaled: () => ipcRenderer.invoke('framegen:restoreScaled'),
    toggleHud: (show: boolean, options?: unknown) =>
      ipcRenderer.invoke('framegen:toggleHud', show, options),
    onMetrics: (cb: (m: unknown) => void) => {
      const listener = (_e: Electron.IpcRendererEvent, m: unknown) => cb(m);
      ipcRenderer.on('framegen:metrics', listener);
      return () => ipcRenderer.removeListener('framegen:metrics', listener);
    },
    onHotkeyScale: (cb: () => void) => {
      const listener = () => cb();
      ipcRenderer.on('framegen:hotkey', listener);
      return () => ipcRenderer.removeListener('framegen:hotkey', listener);
    },
  },
  optimizer: {
    scanJunk: () => ipcRenderer.invoke('optimizer:scanJunk'),
    cleanJunk: (ids: string[]) => ipcRenderer.invoke('optimizer:cleanJunk', ids),
    listStartup: () => ipcRenderer.invoke('optimizer:listStartup'),
    toggleStartup: (item: unknown, enable: boolean) => ipcRenderer.invoke('optimizer:toggleStartup', item, enable),
    getTweaks: () => ipcRenderer.invoke('optimizer:getTweaks'),
    setTweak: (key: string, enableOpt: boolean) => ipcRenderer.invoke('optimizer:setTweak', key, enableOpt),
    purgeStandbyRam: () => ipcRenderer.invoke('optimizer:purgeStandbyRam'),
    applyProBundle: () => ipcRenderer.invoke('optimizer:applyProBundle'),
  },
  uninstaller: {
    list: () => ipcRenderer.invoke('uninstaller:list'),
    standard: (prog: unknown) => ipcRenderer.invoke('uninstaller:standard', prog),
    previewForce: (prog: unknown) => ipcRenderer.invoke('uninstaller:previewForce', prog),
    executeForce: (preview: unknown) => ipcRenderer.invoke('uninstaller:executeForce', preview),
  },
  booster: {
    getState: () => ipcRenderer.invoke('booster:getState'),
    toggleGameMode: (enable: boolean) => ipcRenderer.invoke('booster:toggleGameMode', enable),
    toggleLaptopCool: (enable: boolean) => ipcRenderer.invoke('booster:toggleLaptopCool', enable),
    lowerPriority: (processName: string) => ipcRenderer.invoke('booster:lowerPriority', processName),
    scanCrashes: () => ipcRenderer.invoke('booster:scanCrashes'),
  },
  network: {
    pingServers: () => ipcRenderer.invoke('network:pingServers'),
    getStatus: () => ipcRenderer.invoke('network:getStatus'),
    enableDpiBypass: (interfaceAlias: string, dpiMode: 'mode1' | 'mode2' | 'mode3' = 'mode1') =>
      ipcRenderer.invoke('network:enableDpiBypass', interfaceAlias, dpiMode),
    disableDpiBypass: (interfaceAlias: string) =>
      ipcRenderer.invoke('network:disableDpiBypass', interfaceAlias),
    enableStabilizer: (interfaceAlias: string) =>
      ipcRenderer.invoke('network:enableStabilizer', interfaceAlias),
    disableStabilizer: (interfaceAlias: string) =>
      ipcRenderer.invoke('network:disableStabilizer', interfaceAlias),
    optimizeRoute: (
      regionId: string,
      interfaceAlias: string,
      useBackboneTunnel: boolean,
      vpnMode?: 'warp-scan' | 'country-cfon' | 'custom-wg',
      customWgPath?: string | null
    ) => ipcRenderer.invoke('network:optimizeRoute', regionId, interfaceAlias, useBackboneTunnel, vpnMode, customWgPath),
    resetRoute: (interfaceAlias: string) =>
      ipcRenderer.invoke('network:resetRoute', interfaceAlias),
    pickWgConf: () => ipcRenderer.invoke('network:pickWgConf'),
    flushDns: () => ipcRenderer.invoke('network:flushDns'),
    diagnoseNetShield: () => ipcRenderer.invoke('network:diagnoseNetShield'),
  },
  autopatch: {
    scan: () => ipcRenderer.invoke('autopatch:scan'),
    install: (
      installPath: string,
      engineType: 'Unity-Mono' | 'Unity-IL2CPP',
      targetLang: string,
      hasAntiCheat: boolean
    ) => ipcRenderer.invoke('autopatch:install', installPath, engineType, targetLang, hasAntiCheat),
    uninstall: (installPath: string) => ipcRenderer.invoke('autopatch:uninstall', installPath),
    searchCommunity: (gameQuery: string) => ipcRenderer.invoke('autopatch:searchCommunity', gameQuery),
    installCommunityPatch: (
      patchId: number,
      patchName: string,
      downloadUrl: string,
      assetName: string,
      targetDir?: string
    ) =>
      ipcRenderer.invoke(
        'autopatch:installCommunityPatch',
        patchId,
        patchName,
        downloadUrl,
        assetName,
        targetDir
      ),
    uninstallCommunityPatch: (patchId: number) =>
      ipcRenderer.invoke('autopatch:uninstallCommunityPatch', patchId),
    installLocalPatch: (targetDir: string, gameName: string) =>
      ipcRenderer.invoke('autopatch:installLocalPatch', targetDir, gameName),
  },
  wallpaper: {
    fetchCommunity: (force = false) => ipcRenderer.invoke('wallpaper:fetchCommunity', force),
    getState: () => ipcRenderer.invoke('wallpaper:getState'),
    applyCommunity: (item: unknown, targetDisplayId: number | 'all' = 'all') =>
      ipcRenderer.invoke('wallpaper:applyCommunity', item, targetDisplayId),
    pickLocal: (targetDisplayId: number | 'all' = 'all') =>
      ipcRenderer.invoke('wallpaper:pickLocal', targetDisplayId),
    setSettings: (opts: { muted?: boolean; autoPauseOnGame?: boolean }) =>
      ipcRenderer.invoke('wallpaper:setSettings', opts),
    stop: (targetDisplayId: number | 'all' = 'all') =>
      ipcRenderer.invoke('wallpaper:stop', targetDisplayId),
    listDisplays: () => ipcRenderer.invoke('wallpaper:listDisplays'),
    searchWallhaven: (query: string, page = 1, sorting = 'relevance') =>
      ipcRenderer.invoke('wallpaper:searchWallhaven', query, page, sorting),
    searchReddit: (topic = 'Ataturk', page = 1) =>
      ipcRenderer.invoke('wallpaper:searchReddit', topic, page),
    searchLiveVideos: (query = 'Space', page = 1) =>
      ipcRenderer.invoke('wallpaper:searchLiveVideos', query, page),
    applyRemoteVideo: (videoUrl: string, title: string, targetDisplayId: number | 'all' = 'all') =>
      ipcRenderer.invoke('wallpaper:applyRemoteVideo', videoUrl, title, targetDisplayId),
    applyShader: (shaderId: string, title: string, targetDisplayId: number | 'all' = 'all') =>
      ipcRenderer.invoke('wallpaper:applyShader', shaderId, title, targetDisplayId),
    applyStatic: (imageUrl: string, title: string) =>
      ipcRenderer.invoke('wallpaper:applyStatic', imageUrl, title),
  },
  toolbox: {
    getAdBlockStatus: () => ipcRenderer.invoke('toolbox:getAdBlockStatus'),
    toggleAdBlock: (enable: boolean) => ipcRenderer.invoke('toolbox:toggleAdBlock', enable),
    getMacroStatus: () => ipcRenderer.invoke('toolbox:getMacroStatus'),
    startMacro: (opts: unknown) => ipcRenderer.invoke('toolbox:startMacro', opts),
    stopMacro: () => ipcRenderer.invoke('toolbox:stopMacro'),
    scanDeletedMedia: () => ipcRenderer.invoke('toolbox:scanDeletedMedia'),
    recoverMedia: (filePaths: string[]) => ipcRenderer.invoke('toolbox:recoverMedia', filePaths),
    scanErrors: () => ipcRenderer.invoke('toolbox:scanErrors'),
    runRepair: (repairId: string) => ipcRenderer.invoke('toolbox:runRepair', repairId),
    launchRemote: (connectId?: string) => ipcRenderer.invoke('toolbox:launchRemote', connectId),
  },
  remote: {
    getIdentity: () => ipcRenderer.invoke('remote:getIdentity'),
    regenPassword: () => ipcRenderer.invoke('remote:regenPassword'),
    getSourceId: () => ipcRenderer.invoke('remote:getSourceId'),
    injectInput: (line: string) => ipcRenderer.invoke('remote:injectInput', line),
    stopInput: () => ipcRenderer.invoke('remote:stopInput'),
  },
};

contextBridge.exposeInMainWorld('behvio', behvioApi);
