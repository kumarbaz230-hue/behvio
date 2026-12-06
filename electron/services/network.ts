import fs from 'fs';
import path from 'path';
import net from 'net';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import dns from 'dns/promises';
import { app, BrowserWindow, dialog } from 'electron';
import { NetworkStatusReport, RouteOptimizeResult, ServerPingResult } from '../types';
import { getCacheDir, getStateDir } from '../paths';
import { runPowerShellUtf8, sanitizeOutput } from './ps';

const execFileAsync = promisify(execFile);
const ROUTE_STATE_FILE = getStateDir('active_route.json');

function getVpnDir(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'vpn');
  }
  return path.join(app.getAppPath(), 'resources', 'vpn');
}

const REGION_TO_COUNTRY: Record<string, string> = {
  'tr-ist': 'AT',
  'de-fra': 'DE',
  'fr-par': 'FR',
  'nl-ams': 'IE',
  'gb-lon': 'GB',
  'pl-waw': 'CH',
  'at-vie': 'AT',
  'se-sto': 'SE',
  'bh-me': 'IT',
  'us-nyc': 'US',
  'sa-ruh': 'IN',
  'in-bom': 'IN',
  'za-cpt': 'GB',
  'jp-tyo': 'JP',
};

function getNetShieldDir(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'netshield');
  }
  return path.join(app.getAppPath(), 'resources', 'netshield');
}

export const REGION_SERVERS: Array<{
  id: string;
  game: string;
  region: string;
  host: string;
  probe: 'tcp443' | 'icmp';
}> = [
  { id: 'tr-ist', game: 'Türkiye Hub', region: 'İstanbul (TR)', host: '1.1.1.1', probe: 'tcp443' },
  { id: 'de-fra', game: 'Almanya Hub', region: 'Frankfurt (DE)', host: 'ec2.eu-central-1.amazonaws.com', probe: 'tcp443' },
  { id: 'fr-par', game: 'Fransa Hub', region: 'Paris (FR)', host: 'ec2.eu-west-3.amazonaws.com', probe: 'tcp443' },
  { id: 'nl-ams', game: 'İrlanda / Batı EU', region: 'İrlanda — Batı EU', host: 'ec2.eu-west-1.amazonaws.com', probe: 'tcp443' },
  { id: 'gb-lon', game: 'İngiltere Hub', region: 'Londra (UK)', host: 'ec2.eu-west-2.amazonaws.com', probe: 'tcp443' },
  { id: 'pl-waw', game: 'İsviçre Hub', region: 'Zürih (CH)', host: 'ec2.eu-central-2.amazonaws.com', probe: 'tcp443' },
  { id: 'at-vie', game: 'Avusturya Hub', region: 'Viyana (AT)', host: '146.66.155.1', probe: 'icmp' },
  { id: 'se-sto', game: 'İsveç Hub', region: 'Stokholm (SE)', host: 'ec2.eu-north-1.amazonaws.com', probe: 'tcp443' },
  { id: 'bh-me', game: 'İtalya Hub', region: 'Milano (IT)', host: 'ec2.eu-south-1.amazonaws.com', probe: 'tcp443' },
  { id: 'us-nyc', game: 'ABD Doğu Hub', region: 'Virginia / NY (US)', host: 'ec2.us-east-1.amazonaws.com', probe: 'tcp443' },
  { id: 'sa-ruh', game: 'Suudi Arabistan Hub', region: 'Riyad (SA)', host: 'ec2.me-central-1.amazonaws.com', probe: 'tcp443' },
  { id: 'in-bom', game: 'Hindistan Hub', region: 'Mumbai (IN)', host: 'ec2.ap-south-1.amazonaws.com', probe: 'tcp443' },
  { id: 'za-cpt', game: 'Güney Afrika Hub', region: 'Cape Town (ZA)', host: 'ec2.af-south-1.amazonaws.com', probe: 'tcp443' },
  { id: 'jp-tyo', game: 'Japonya Hub', region: 'Tokyo (JP)', host: 'ec2.ap-northeast-1.amazonaws.com', probe: 'tcp443' },
];

const IXP_GATEWAYS = [
  { name: 'Cloudflare Anycast', primary: '1.1.1.1', secondary: '1.0.0.1' },
  { name: 'Quad9 EU-IXP (DE-CIX / France-IX)', primary: '9.9.9.9', secondary: '149.112.112.112' },
  { name: 'Google Global Edge', primary: '8.8.8.8', secondary: '8.8.4.4' },
  { name: 'Cisco OpenDNS Edge', primary: '208.67.222.222', secondary: '208.67.220.220' },
];

const resolvedIpCache = new Map<string, string>();

async function isVpnTunRunningFast(): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync(
      'tasklist.exe',
      ['/FI', 'IMAGENAME eq tun2socks.exe', '/NH'],
      { timeout: 2500, windowsHide: true, encoding: 'utf8' }
    );
    return /tun2socks\.exe/i.test(stdout);
  } catch {
    return false;
  }
}

interface SavedRouteState {
  regionId: string | null;
  vpnMode?: 'off' | 'warp-scan' | 'country-cfon' | 'custom-wg';
  vpnCountry?: string | null;
  customWgPath?: string | null;
}

function readRouteState(): SavedRouteState {
  try {
    if (!fs.existsSync(ROUTE_STATE_FILE)) return { regionId: null };
    const data = JSON.parse(fs.readFileSync(ROUTE_STATE_FILE, 'utf8'));
    return {
      regionId: typeof data?.regionId === 'string' ? data.regionId : null,
      vpnMode: data?.vpnMode || 'off',
      vpnCountry: data?.vpnCountry || null,
      customWgPath: data?.customWgPath || null,
    };
  } catch {
    return { regionId: null };
  }
}

function saveRouteState(state: SavedRouteState | null) {
  try {
    if (!state || !state.regionId) {
      if (fs.existsSync(ROUTE_STATE_FILE)) fs.unlinkSync(ROUTE_STATE_FILE);
      return;
    }
    fs.mkdirSync(path.dirname(ROUTE_STATE_FILE), { recursive: true });
    fs.writeFileSync(ROUTE_STATE_FILE, JSON.stringify(state), 'utf8');
  } catch {
    // ignore
  }
}

async function isNetShieldRunningFast(): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync(
      'tasklist.exe',
      ['/FI', 'IMAGENAME eq behvio-netshield.exe', '/NH'],
      { timeout: 2500, windowsHide: true, encoding: 'utf8' }
    );
    return /behvio-netshield\.exe/i.test(stdout);
  } catch {
    return false;
  }
}

async function resolveIpv4Once(host: string): Promise<string> {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return host;
  const cached = resolvedIpCache.get(host);
  if (cached) return cached;
  try {
    const res = await dns.lookup(host, { family: 4 });
    if (res?.address) {
      resolvedIpCache.set(host, res.address);
      return res.address;
    }
  } catch {
    // fallback to hostname
  }
  return host;
}

function tcpConnectOnce(ip: string, port = 443, timeoutMs = 1100): Promise<number | null> {
  return new Promise((resolve) => {
    const start = performance.now();
    const socket = net.createConnection({ host: ip, port });
    let done = false;

    const finish = (val: number | null) => {
      if (done) return;
      done = true;
      socket.removeAllListeners();
      socket.destroy();
      resolve(val);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(Math.max(1, Math.round(performance.now() - start))));
    socket.once('timeout', () => finish(null));
    socket.once('error', () => finish(null));
  });
}

async function measureTcpHost(host: string): Promise<{
  avgMs: number | null;
  minMs: number | null;
  maxMs: number | null;
  jitterMs: number | null;
  lossPercent: number;
}> {
  // Resolve IPv4 FIRST so DNS lookup latency never inflates ping or jitter!
  const ip = await resolveIpv4Once(host);
  const times: number[] = [];
  const attempts = 3;
  for (let i = 0; i < attempts; i++) {
    const ms = await tcpConnectOnce(ip, 443, 1100);
    if (ms !== null) times.push(ms);
  }
  const received = times.length;
  const lossPercent = Math.round(((attempts - received) / attempts) * 100);
  if (received === 0) {
    return { avgMs: null, minMs: null, maxMs: null, jitterMs: null, lossPercent: 100 };
  }
  const minMs = Math.min(...times);
  const maxMs = Math.max(...times);
  const avgMs = Math.round(times.reduce((a, b) => a + b, 0) / received);
  let jitterSum = 0;
  for (let i = 1; i < times.length; i++) {
    jitterSum += Math.abs(times[i] - times[i - 1]);
  }
  const jitterMs = times.length > 1 ? Math.round((jitterSum / (times.length - 1)) * 10) / 10 : 0;
  return { avgMs, minMs, maxMs, jitterMs, lossPercent };
}

async function measureIcmpHost(host: string): Promise<{
  avgMs: number | null;
  minMs: number | null;
  maxMs: number | null;
  jitterMs: number | null;
  lossPercent: number;
}> {
  try {
    const { stdout } = await execFileAsync('ping.exe', ['-n', '2', '-w', '800', host], {
      timeout: 3000,
      windowsHide: true,
      encoding: 'utf8',
    });

    const times: number[] = [];
    const regex = /(?:time|s.{1,2}re|zeit|tiempo|время)[=<]\s*(\d+)\s*ms/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(stdout)) !== null) {
      times.push(Number(match[1]));
    }

    const sent = 2;
    const received = times.length;
    const lossPercent = Math.round(((sent - received) / sent) * 100);
    if (received === 0) {
      return { avgMs: null, minMs: null, maxMs: null, jitterMs: null, lossPercent: 100 };
    }
    const minMs = Math.min(...times);
    const maxMs = Math.max(...times);
    const avgMs = Math.round(times.reduce((a, b) => a + b, 0) / received);
    const jitterMs = times.length > 1 ? Math.abs(times[1] - times[0]) : 0;
    return { avgMs, minMs, maxMs, jitterMs, lossPercent };
  } catch {
    return { avgMs: null, minMs: null, maxMs: null, jitterMs: null, lossPercent: 100 };
  }
}

async function probeTarget(srv: (typeof REGION_SERVERS)[0]) {
  return srv.probe === 'icmp' ? measureIcmpHost(srv.host) : measureTcpHost(srv.host);
}

function classifyPing(avgMs: number | null, lossPercent: number): ServerPingResult['quality'] {
  if (avgMs === null || lossPercent >= 50) return 'Erişilemedi';
  if (avgMs <= 32 && lossPercent === 0) return 'Mükemmel';
  if (avgMs <= 68 && lossPercent === 0) return 'İyi';
  if (avgMs <= 125) return 'Orta';
  return 'Kötü';
}

export async function pingGameServers(): Promise<ServerPingResult[]> {
  return Promise.all(
    REGION_SERVERS.map(async (srv) => {
      const stats = await probeTarget(srv);
      return {
        id: srv.id,
        game: srv.game,
        region: srv.region,
        host: srv.host,
        ...stats,
        quality: classifyPing(stats.avgMs, stats.lossPercent),
      };
    })
  );
}

export async function getNetworkStatus(): Promise<NetworkStatusReport> {
  let adapterName = 'Aktif Ağ Bağdaştırıcısı';
  let interfaceAlias = '';
  let connectionType: NetworkStatusReport['connectionType'] = 'Bilinmiyor';
  let dnsServers: string[] = [];
  const pingSabotageRisk: string[] = [];
  let stabilizerActive = false;

  const [raw, dpiActive, tunAlive] = await Promise.all([
    runPowerShellUtf8(
      `
      $ad = Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and $_.HardwareInterface -eq $true -and $_.Name -ne 'BehvioVPN' } | Sort-Object LinkSpeed -Descending | Select-Object -First 1
      $dns = @()
      if ($ad) {
        $dns = (Get-DnsClientServerAddress -InterfaceIndex $ad.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).ServerAddresses
      }
      $sab = @()
      if (Get-Process -Name 'OneDrive' -ErrorAction SilentlyContinue) { $sab += 'ONEDRIVE' }
      if (Get-Process -Name 'TiWorker','UsoClient' -ErrorAction SilentlyContinue) { $sab += 'WINUPDATE' }
      if (Get-Process -Name 'qbittorrent','utorrent','BitTorrent' -ErrorAction SilentlyContinue) { $sab += 'TORRENT' }
      $nt = (Get-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile' -Name 'NetworkThrottlingIndex' -ErrorAction SilentlyContinue).NetworkThrottlingIndex
      $stab = ($nt -eq 0xffffffff -or $nt -eq -1 -or $nt -eq 4294967295)
      [PSCustomObject]@{
        name = if ($ad) { $ad.InterfaceDescription } else { 'Active Adapter' }
        alias = if ($ad) { $ad.Name } else { '' }
        media = if ($ad) { "$($ad.Name) $($ad.InterfaceDescription)" } else { '' }
        dns = $dns
        sab = $sab
        stab = $stab
      } | ConvertTo-Json -Compress
    `,
      6000
    ),
    isNetShieldRunningFast(),
    isVpnTunRunningFast(),
  ]);

  try {
    const parsed = JSON.parse(raw || '{}');
    if (parsed.name) adapterName = sanitizeOutput(String(parsed.name)).replace(/\?/g, '');
    if (parsed.alias) interfaceAlias = sanitizeOutput(String(parsed.alias));
    const media = String(parsed.media || '');
    if (/wi-?fi|wireless|wlan|802\.11/i.test(media)) connectionType = 'Wi-Fi';
    else if (/ethernet|lan|gigabit|realtek pcie|intel.*i2/i.test(media)) connectionType = 'Ethernet';

    if (Array.isArray(parsed.dns)) dnsServers = parsed.dns;
    else if (typeof parsed.dns === 'string') dnsServers = [parsed.dns];

    if (Array.isArray(parsed.sab)) pingSabotageRisk.push(...parsed.sab);
    else if (typeof parsed.sab === 'string') pingSabotageRisk.push(parsed.sab);

    stabilizerActive = Boolean(parsed.stab);
  } catch {
    // ignore
  }

  const savedRoute = readRouteState();
  return {
    adapterName,
    interfaceAlias,
    connectionType,
    dnsServers,
    pingSabotageRisk,
    dpiActive,
    stabilizerActive,
    activeRouteRegionId: savedRoute.regionId,
    warpConnected: tunAlive,
    vpnMode: tunAlive ? (savedRoute.vpnMode || 'warp-scan') : 'off',
    vpnCountry: tunAlive ? savedRoute.vpnCountry || null : null,
    customWgPath: savedRoute.customWgPath || null,
  };
}

async function runElevatedScriptFile(scriptContent: string, timeoutMs = 30000): Promise<boolean> {
  const tmpDir = getCacheDir('tmp');
  fs.mkdirSync(tmpDir, { recursive: true });
  const psFile = path.join(tmpDir, 'behvio_net_task.ps1');
  fs.writeFileSync(psFile, scriptContent, 'utf8');

  const launcher = `
    $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    try {
      if ($isAdmin) {
        & '${psFile.replace(/'/g, "''")}'
        Write-Output 'OK'
      } else {
        $p = Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -PassThru -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','${psFile.replace(/'/g, "''")}')
        if ($p.ExitCode -eq 0) { Write-Output 'OK' } else { Write-Output 'ERR' }
      }
    } catch {
      Write-Output 'CANCELLED'
    }
  `;
  const out = await runPowerShellUtf8(launcher, timeoutMs);
  return out.includes('OK');
}

async function pickFastestGatewayForHost(targetHost: string): Promise<(typeof IXP_GATEWAYS)[0]> {
  const results = await Promise.all(
    IXP_GATEWAYS.map(async (gw) => {
      const tcpMs = await tcpConnectOnce(gw.primary, 443, 800);
      const resolver = new dns.Resolver();
      resolver.setServers([gw.primary]);
      const t0 = performance.now();
      try {
        await Promise.race([
          resolver.resolve4(
            /^\d+\.\d+\.\d+\.\d+$/.test(targetHost) ? 'cloudflare.com' : targetHost
          ),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 1000)),
        ]);
        const resolveMs = performance.now() - t0;
        return { gw, score: (tcpMs ?? 90) + resolveMs * 0.35 };
      } catch {
        return { gw, score: 9999 };
      }
    })
  );
  results.sort((a, b) => a.score - b.score);
  return results[0]?.gw || IXP_GATEWAYS[0];
}

export async function pickWireGuardConf(
  win: BrowserWindow | null
): Promise<{ ok: boolean; path?: string; name?: string }> {
  const res = await dialog.showOpenDialog(win || undefined as unknown as BrowserWindow, {
    title: 'WireGuard Profil (.conf) Seç',
    properties: ['openFile'],
    filters: [{ name: 'WireGuard Config', extensions: ['conf'] }],
  });
  if (res.canceled || res.filePaths.length === 0) {
    return { ok: false };
  }
  const chosen = res.filePaths[0];
  return { ok: true, path: chosen, name: path.basename(chosen) };
}

export async function optimizeCountryRoute(
  regionId: string,
  interfaceAlias: string,
  enableDeepNicTuning: boolean,
  vpnMode: 'warp-scan' | 'country-cfon' | 'custom-wg' = 'warp-scan',
  customWgPath?: string | null
): Promise<RouteOptimizeResult> {
  const target = REGION_SERVERS.find((r) => r.id === regionId) || REGION_SERVERS[0];
  const [before, bestGw] = await Promise.all([
    probeTarget(target),
    pickFastestGatewayForHost(target.host),
  ]);

  const safeAlias = interfaceAlias.replace(/[^a-zA-Z0-9\s._()-]/g, '').trim();
  const adapterSelect = safeAlias
    ? `$ad = Get-NetAdapter -Name '${safeAlias}' -ErrorAction SilentlyContinue`
    : `$ad = Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and $_.HardwareInterface -eq $true -and $_.Name -ne 'BehvioVPN' } | Sort-Object LinkSpeed -Descending | Select-Object -First 1`;

  const vpnDir = getVpnDir();
  const warpExe = path.join(vpnDir, 'warp-plus.exe');
  const tunExe = path.join(vpnDir, 'tun2socks.exe');
  const vpnCacheDir = getCacheDir('vpn');
  fs.mkdirSync(vpnCacheDir, { recursive: true });

  const hasVpnBins = fs.existsSync(warpExe) && fs.existsSync(tunExe);
  const countryCode = REGION_TO_COUNTRY[target.id] || 'DE';

  let warpArgsPs = `'--scan','--rtt','900ms','-4','-b','127.0.0.1:8086','--cache-dir','${vpnCacheDir.replace(/'/g, "''")}'`;
  if (vpnMode === 'country-cfon') {
    warpArgsPs = `'--cfon','--country','${countryCode}','-4','-b','127.0.0.1:8086','--cache-dir','${vpnCacheDir.replace(/'/g, "''")}'`;
  } else if (vpnMode === 'custom-wg' && customWgPath && fs.existsSync(customWgPath)) {
    warpArgsPs = `'--wgconf','${customWgPath.replace(/'/g, "''")}','-b','127.0.0.1:8086','--cache-dir','${vpnCacheDir.replace(/'/g, "''")}'`;
  }

  const vpnStartBlock = hasVpnBins
    ? `
# Start Headless BehvioVPN TUN (warp-plus + tun2socks + wintun — ZERO external popups)
Get-Process -Name 'tun2socks','warp-plus' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 300
$phyName = if ($ad) { $ad.Name } else { '' }
Start-Process -FilePath '${warpExe.replace(/'/g, "''")}' -ArgumentList @(${warpArgsPs}) -WorkingDirectory '${vpnDir.replace(/'/g, "''")}' -WindowStyle Hidden
$ready = $false
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Milliseconds 350
  try {
    $tc = New-Object System.Net.Sockets.TcpClient
    $ar = $tc.BeginConnect('127.0.0.1', 8086, $null, $null)
    if ($ar.AsyncWaitHandle.WaitOne(200)) {
      $tc.EndConnect($ar)
      $tc.Close()
      $ready = $true
      break
    }
    $tc.Close()
  } catch {}
}
if ($ready) {
  $t2sArgs = @('-device','tun://BehvioVPN','-proxy','socks5://127.0.0.1:8086','-loglevel','silent')
  if ($phyName) { $t2sArgs += @('-interface', $phyName) }
  Start-Process -FilePath '${tunExe.replace(/'/g, "''")}' -ArgumentList $t2sArgs -WorkingDirectory '${vpnDir.replace(/'/g, "''")}' -WindowStyle Hidden
  for ($j = 0; $j -lt 20; $j++) {
    Start-Sleep -Milliseconds 300
    $tunAd = Get-NetAdapter -Name 'BehvioVPN' -ErrorAction SilentlyContinue
    if ($tunAd) {
      netsh interface ip set address name="BehvioVPN" static 172.19.0.2 255.255.255.252 172.19.0.1 3 | Out-Null
      netsh interface ip set dns name="BehvioVPN" static 1.1.1.1 | Out-Null
      break
    }
  }
}
`
    : '';

  const nicHardwareBlock = enableDeepNicTuning
    ? `
if ($ad) {
  Set-NetAdapterAdvancedProperty -Name $ad.Name -RegistryKeyword '*EEE' -RegistryValue 0 -NoRestart -ErrorAction SilentlyContinue
  Set-NetAdapterAdvancedProperty -Name $ad.Name -RegistryKeyword 'EEE' -RegistryValue 0 -NoRestart -ErrorAction SilentlyContinue
  Set-NetAdapterAdvancedProperty -Name $ad.Name -RegistryKeyword '*InterruptModeration' -RegistryValue 0 -NoRestart -ErrorAction SilentlyContinue
  Set-NetAdapterAdvancedProperty -Name $ad.Name -RegistryKeyword '*FlowControl' -RegistryValue 0 -NoRestart -ErrorAction SilentlyContinue
  Set-NetAdapterAdvancedProperty -Name $ad.Name -RegistryKeyword '*RSS' -RegistryValue 1 -NoRestart -ErrorAction SilentlyContinue
  Disable-NetAdapterRsc -Name $ad.Name -ErrorAction SilentlyContinue
  Disable-NetAdapterPowerManagement -Name $ad.Name -ErrorAction SilentlyContinue
}
`
    : `
if ($ad) {
  Disable-NetAdapterRsc -Name $ad.Name -ErrorAction SilentlyContinue
}
`;

  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
${adapterSelect}

if ($ad) {
  Set-DnsClientServerAddress -InterfaceIndex $ad.ifIndex -ServerAddresses ('${bestGw.primary}','${bestGw.secondary}')
}

Remove-NetQosPolicy -Name 'BehvioRoutePriority' -Confirm:$false | Out-Null
New-NetQosPolicy -Name 'BehvioRoutePriority' -Default -DSCPAction 46 -NetworkProfile All | Out-Null

$mm = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile'
Set-ItemProperty -Path $mm -Name 'NetworkThrottlingIndex' -Type DWord -Value 0xffffffff
Set-ItemProperty -Path $mm -Name 'SystemResponsiveness' -Type DWord -Value 0

$psched = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched'
if (!(Test-Path $psched)) { New-Item -Path $psched -Force | Out-Null }
Set-ItemProperty -Path $psched -Name 'NonBestEffortLimit' -Type DWord -Value 0

$ifaces = Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces'
foreach ($iface in $ifaces) {
  Set-ItemProperty -Path $iface.PSPath -Name 'TcpAckFrequency' -Type DWord -Value 1
  Set-ItemProperty -Path $iface.PSPath -Name 'TCPNoDelay' -Type DWord -Value 1
  Set-ItemProperty -Path $iface.PSPath -Name 'TcpDelAckTicks' -Type DWord -Value 0
}

netsh int tcp set global autotuninglevel=normal heuristics=disabled rss=enabled ecncapability=disabled timestamps=disabled rsc=disabled nonsackrttresiliency=disabled initialRto=2000 2>&1 | Out-Null
netsh int ip set global taskoffload=enabled 2>&1 | Out-Null

${nicHardwareBlock}
${vpnStartBlock}

arp -d * 2>&1 | Out-Null
ipconfig /flushdns | Out-Null
exit 0
`;

  const ok = await runElevatedScriptFile(psScript, 45000);
  if (!ok) {
    return {
      ok: false,
      message: 'VPN & Rota tüneli başlatılamadı — yönetici (UAC) onayını kabul etmelisin.',
    };
  }

  const tunAlive = await isVpnTunRunningFast();
  saveRouteState({
    regionId: target.id,
    vpnMode,
    vpnCountry: vpnMode === 'country-cfon' ? countryCode : null,
    customWgPath: customWgPath || null,
  });
  resolvedIpCache.delete(target.host);
  const after = await probeTarget(target);

  const modeDesc =
    vpnMode === 'country-cfon'
      ? `BehvioVPN (${countryCode} Çıkışı)`
      : vpnMode === 'custom-wg'
      ? 'Özel WireGuard Tüneli'
      : 'BehvioVPN WARP Omurgası';

  return {
    ok: true,
    regionId: target.id,
    beforeMs: before.avgMs,
    afterMs: after.avgMs,
    beforeJitter: before.jitterMs,
    afterJitter: after.jitterMs,
    gatewayUsed: tunAlive ? modeDesc : bestGw.name,
    tunnelActive: tunAlive,
    message: `${target.region} • ${tunAlive ? `${modeDesc} AKTİF` : `${bestGw.name} + NIC Optimize`} • ${before.avgMs ?? '--'} ms → ${after.avgMs ?? '--'} ms`,
  };
}

export async function resetCountryRoute(
  interfaceAlias: string
): Promise<{ ok: boolean; message: string }> {
  const safeAlias = interfaceAlias.replace(/[^a-zA-Z0-9\s._()-]/g, '').trim();
  const adapterSelect = safeAlias
    ? `$ad = Get-NetAdapter -Name '${safeAlias}' -ErrorAction SilentlyContinue`
    : `$ad = Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and $_.HardwareInterface -eq $true -and $_.Name -ne 'BehvioVPN' } | Sort-Object LinkSpeed -Descending | Select-Object -First 1`;

  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
Get-Process -Name 'tun2socks','warp-plus' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
${adapterSelect}
Remove-NetQosPolicy -Name 'BehvioRoutePriority' -Confirm:$false | Out-Null

$mm = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile'
Set-ItemProperty -Path $mm -Name 'NetworkThrottlingIndex' -Type DWord -Value 10
Set-ItemProperty -Path $mm -Name 'SystemResponsiveness' -Type DWord -Value 20

$ifaces = Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces'
foreach ($iface in $ifaces) {
  Remove-ItemProperty -Path $iface.PSPath -Name 'TcpAckFrequency'
  Remove-ItemProperty -Path $iface.PSPath -Name 'TCPNoDelay'
  Remove-ItemProperty -Path $iface.PSPath -Name 'TcpDelAckTicks'
}

if ($ad) {
  Set-DnsClientServerAddress -InterfaceIndex $ad.ifIndex -ResetServerAddresses
  Set-NetAdapterAdvancedProperty -Name $ad.Name -RegistryKeyword '*EEE' -RegistryValue 1 -NoRestart -ErrorAction SilentlyContinue
  Set-NetAdapterAdvancedProperty -Name $ad.Name -RegistryKeyword '*InterruptModeration' -RegistryValue 1 -NoRestart -ErrorAction SilentlyContinue
  Enable-NetAdapterRsc -Name $ad.Name -ErrorAction SilentlyContinue
}
ipconfig /flushdns | Out-Null
exit 0
`;

  const ok = await runElevatedScriptFile(psScript, 25000);
  if (ok) {
    saveRouteState(null);
    resolvedIpCache.clear();
    return {
      ok: true,
      message: 'BehvioVPN tüneli kapatıldı ve ağ kartı ayarları varsayılana döndürüldü.',
    };
  }
  return {
    ok: false,
    message: 'Rota sıfırlanamadı — yönetici onayı gerekiyor.',
  };
}

export interface NetShieldDiagnostics {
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
}

async function probeHttps(url: string, timeoutMs = 3500): Promise<{ ok: boolean; status: number; ms: number }> {
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'User-Agent': 'Behvio-NetShield-Diag/1.5' },
    });
    return { ok: res.status > 0 && res.status < 500, status: res.status, ms: Date.now() - t0 };
  } catch {
    return { ok: false, status: 0, ms: Date.now() - t0 };
  }
}

export async function runNetShieldDiagnostics(): Promise<NetShieldDiagnostics> {
  const [svcOut, drvOut, procRunning, dnsOk, discordProbe, apiProbe, gwProbe, httpsProbe] = await Promise.all([
    execFileAsync('sc.exe', ['query', 'GoodbyeDPI'], { windowsHide: true, timeout: 3000 })
      .then((r) => r.stdout)
      .catch(() => 'NOT_INSTALLED'),
    execFileAsync('sc.exe', ['query', 'WinDivert1.4'], { windowsHide: true, timeout: 3000 })
      .then((r) => r.stdout)
      .catch(() => 'NOT_INSTALLED'),
    isNetShieldRunningFast(),
    import('dns').then((d) =>
      d.promises
        .resolve4('discord.com')
        .then((addrs) => addrs.length > 0)
        .catch(() => false)
    ),
    probeHttps('https://discord.com', 3500),
    probeHttps('https://discord.com/api/v10/gateway', 3500),
    probeHttps('https://gateway.discord.gg', 3500),
    probeHttps('https://www.google.com', 3000),
  ]);

  const parseState = (txt: string): 'RUNNING' | 'STOPPED' | 'NOT_INSTALLED' | 'UNKNOWN' => {
    if (/NOT_INSTALLED|1060/.test(txt)) return 'NOT_INSTALLED';
    if (/RUNNING/.test(txt)) return 'RUNNING';
    if (/STOPPED/.test(txt)) return 'STOPPED';
    return 'UNKNOWN';
  };

  const serviceState = parseState(svcOut);
  const driverState = parseState(drvOut);
  const allDiscordOk = discordProbe.ok && apiProbe.ok && gwProbe.ok;
  const summary = allDiscordOk
    ? `Discord Web, API ve Gateway erişilebilir (${apiProbe.ms} ms).`
    : procRunning
    ? 'NetShield çalışıyor ancak Discord bağlantısı doğrulanamadı.'
    : 'NetShield kapalı veya Discord erişimi engelli.';

  return {
    serviceState,
    driverState,
    processRunning: procRunning,
    dnsOk,
    discordOk: discordProbe.ok,
    discordApiOk: apiProbe.ok,
    discordGatewayOk: gwProbe.ok,
    httpsOk: httpsProbe.ok,
    latencyMs: apiProbe.ok ? apiProbe.ms : null,
    summary,
  };
}

export async function enableDpiBypass(
  _interfaceAlias: string,
  dpiMode: 'mode1' | 'mode2' | 'mode3' = 'mode1'
): Promise<{ ok: boolean; message: string }> {
  const netDir = getNetShieldDir();
  const exePath = path.join(netDir, 'behvio-netshield.exe');

  if (!fs.existsSync(exePath)) {
    return { ok: false, message: 'Behvio NetShield motoru bulunamadı.' };
  }

  // Exact ValdikSS/GoodbyeDPI presets:
  // mode1 = exact 2_any_country_dnsredir.cmd (-5 + Yandex 1253 DNS redirect)
  // mode2 = Turkey strict ISP preset (-5 --set-ttl 3 + Yandex 1253 DNS redirect)
  // mode3 = ValdikSS modern -9 preset (+ Yandex 1253 DNS redirect)
  const modeArgsMap: Record<string, string[]> = {
    mode1: ['-5', '--dns-addr', '77.88.8.8', '--dns-port', '1253', '--dnsv6-addr', '2a02:6b8::feed:0ff', '--dnsv6-port', '1253'],
    mode2: ['-5', '--set-ttl', '3', '--dns-addr', '77.88.8.8', '--dns-port', '1253', '--dnsv6-addr', '2a02:6b8::feed:0ff', '--dnsv6-port', '1253'],
    mode3: ['-9', '--dns-addr', '77.88.8.8', '--dns-port', '1253', '--dnsv6-addr', '2a02:6b8::feed:0ff', '--dnsv6-port', '1253'],
  };
  const dpiArgs = modeArgsMap[dpiMode] || modeArgsMap.mode1;
  const binPathValue = `"${exePath}" ${dpiArgs.join(' ')}`;

  // 1. Always stop any stale old service/process and ensure WinDivert1.4 is NOT disabled
  const serviceScript = `
$ErrorActionPreference = 'SilentlyContinue'
sc.exe stop "GoodbyeDPI" 2>&1 | Out-Null
sc.exe delete "GoodbyeDPI" 2>&1 | Out-Null
Get-Process -Name 'behvio-netshield','goodbyedpi' | Stop-Process -Force
Start-Sleep -Milliseconds 250
sc.exe config "WinDivert1.4" start= demand 2>&1 | Out-Null
sc.exe config "WinDivert" start= demand 2>&1 | Out-Null
sc.exe create "GoodbyeDPI" binPath= '${binPathValue.replace(/'/g, "''")}' start= "auto" 2>&1 | Out-Null
sc.exe description "GoodbyeDPI" "Behvio NetShield Active DPI Circumvention Service" 2>&1 | Out-Null
sc.exe start "GoodbyeDPI" 2>&1 | Out-Null
ipconfig /flushdns | Out-Null
exit 0
`;
  await runElevatedScriptFile(serviceScript, 15000);
  await new Promise((r) => setTimeout(r, 400));

  let alive = await isNetShieldRunningFast();

  // Fallback: direct process spawn if SCM service start was blocked by security software
  if (!alive) {
    try {
      const child = spawn(exePath, dpiArgs, {
        cwd: netDir,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
      await new Promise((r) => setTimeout(r, 450));
      await execFileAsync('ipconfig.exe', ['/flushdns'], { windowsHide: true, timeout: 4000 }).catch(() => {});
      alive = await isNetShieldRunningFast();
    } catch {
      // ignore
    }
  }

  if (alive) {
    const apiCheck = await probeHttps('https://discord.com/api/v10/gateway', 3500);
    const modeLabel =
      dpiMode === 'mode2' ? 'Mod 2: Katı ISS' : dpiMode === 'mode3' ? 'Mod 3: Modern -9' : 'Mod 1: Standart -5';
    return {
      ok: true,
      message: apiCheck.ok
        ? `Behvio NetShield (${modeLabel}) aktif ve Discord API erişimi doğrulandı (${apiCheck.ms} ms)!`
        : `Behvio NetShield (${modeLabel}) servisi başlatıldı, ancak Discord API henüz yanıt vermedi — Mod 2 veya Mod 3'ü deneyebilirsin.`,
    };
  }

  return {
    ok: false,
    message: 'Behvio NetShield başlatılamadı — antivirüs WinDivert sürücüsünü engelliyor olabilir.',
  };
}

export async function disableDpiBypass(
  _interfaceAlias: string
): Promise<{ ok: boolean; message: string }> {
  // Only stop/delete Behvio's GoodbyeDPI service and behvio-netshield.exe;
  // do NOT force-stop third-party WinDivert consumers.
  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
sc.exe stop "GoodbyeDPI" 2>&1 | Out-Null
sc.exe delete "GoodbyeDPI" 2>&1 | Out-Null
Get-Process -Name 'behvio-netshield' | Stop-Process -Force
Start-Sleep -Milliseconds 200
ipconfig /flushdns | Out-Null
exit 0
`;

  await runElevatedScriptFile(psScript);
  const stillRunning = await isNetShieldRunningFast();
  if (!stillRunning) {
    return {
      ok: true,
      message: 'Behvio NetShield kapatıldı ve ağ bağlantın normal moda döndü.',
    };
  }
  return {
    ok: false,
    message: 'NetShield kapatılamadı — Windows yönetici onayı gerekiyor.',
  };
}

export async function enablePingStabilizer(
  interfaceAlias: string
): Promise<{ ok: boolean; message: string }> {
  const res = await optimizeCountryRoute('de-fra', interfaceAlias, true);
  return { ok: res.ok, message: res.message };
}

export async function disablePingStabilizer(
  interfaceAlias: string
): Promise<{ ok: boolean; message: string }> {
  return resetCountryRoute(interfaceAlias);
}

export async function flushDnsCache(): Promise<{ ok: boolean; message: string }> {
  try {
    await execFileAsync('ipconfig.exe', ['/flushdns'], { timeout: 6000, windowsHide: true });
    return { ok: true, message: 'Ağ önbelleği temizlendi.' };
  } catch {
    return { ok: false, message: 'Ağ önbelleği temizlenemedi.' };
  }
}
