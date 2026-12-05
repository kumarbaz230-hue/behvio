import fs from 'fs';
import path from 'path';
import net from 'net';
import { execFile } from 'child_process';
import { promisify } from 'util';
import dns from 'dns/promises';
import { app } from 'electron';
import { NetworkStatusReport, RouteOptimizeResult, ServerPingResult } from '../types';
import { getCacheDir, getStateDir } from '../paths';
import { runPowerShellUtf8, sanitizeOutput } from './ps';

const execFileAsync = promisify(execFile);
const ROUTE_STATE_FILE = getStateDir('active_route.json');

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

function readActiveRouteRegion(): string | null {
  try {
    if (!fs.existsSync(ROUTE_STATE_FILE)) return null;
    const data = JSON.parse(fs.readFileSync(ROUTE_STATE_FILE, 'utf8'));
    return data?.regionId || null;
  } catch {
    return null;
  }
}

function saveActiveRouteRegion(regionId: string | null) {
  try {
    fs.mkdirSync(path.dirname(ROUTE_STATE_FILE), { recursive: true });
    fs.writeFileSync(ROUTE_STATE_FILE, JSON.stringify({ regionId }), 'utf8');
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

  const [raw, dpiActive] = await Promise.all([
    runPowerShellUtf8(
      `
      $ad = Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and $_.HardwareInterface -eq $true } | Sort-Object LinkSpeed -Descending | Select-Object -First 1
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

  return {
    adapterName,
    interfaceAlias,
    connectionType,
    dnsServers,
    pingSabotageRisk,
    dpiActive,
    stabilizerActive,
    activeRouteRegionId: readActiveRouteRegion(),
    warpConnected: false,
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

export async function optimizeCountryRoute(
  regionId: string,
  interfaceAlias: string,
  enableDeepNicTuning: boolean
): Promise<RouteOptimizeResult> {
  const target = REGION_SERVERS.find((r) => r.id === regionId) || REGION_SERVERS[0];
  const [before, bestGw] = await Promise.all([
    probeTarget(target),
    pickFastestGatewayForHost(target.host),
  ]);

  const safeAlias = interfaceAlias.replace(/[^a-zA-Z0-9\s._()-]/g, '').trim();
  const adapterSelect = safeAlias
    ? `$ad = Get-NetAdapter -Name '${safeAlias}' -ErrorAction SilentlyContinue`
    : `$ad = Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and $_.HardwareInterface -eq $true } | Sort-Object LinkSpeed -Descending | Select-Object -First 1`;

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

# 1. Fastest Regional IXP Anycast Gateway (100% native inside Behvio — zero external popups)
if ($ad) {
  Set-DnsClientServerAddress -InterfaceIndex $ad.ifIndex -ServerAddresses ('${bestGw.primary}','${bestGw.secondary}')
}

# 2. DSCP 46 (Expedited Forwarding) Real-Time Gaming Packet Priority
Remove-NetQosPolicy -Name 'BehvioRoutePriority' -Confirm:$false | Out-Null
New-NetQosPolicy -Name 'BehvioRoutePriority' -Default -DSCPAction 46 -NetworkProfile All | Out-Null

# 3. Proven Windows Low-Latency TCP/IP & Multimedia Stack (Nagle Off, Zero Throttling, RSS On)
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

# 4. NIC Hardware Low-Latency Tuning (EEE Off, Interrupt Moderation Off, FlowControl Off)
${nicHardwareBlock}

# 5. Flush stale ARP & DNS route caches
arp -d * 2>&1 | Out-Null
ipconfig /flushdns | Out-Null
exit 0
`;

  const ok = await runElevatedScriptFile(psScript, 25000);
  if (!ok) {
    return {
      ok: false,
      message: 'Rota optimizasyonu uygulanamadı — yönetici (UAC) onayını kabul etmelisin.',
    };
  }

  saveActiveRouteRegion(target.id);
  resolvedIpCache.delete(target.host);
  const after = await probeTarget(target);

  return {
    ok: true,
    regionId: target.id,
    beforeMs: before.avgMs,
    afterMs: after.avgMs,
    beforeJitter: before.jitterMs,
    afterJitter: after.jitterMs,
    gatewayUsed: bestGw.name,
    tunnelActive: enableDeepNicTuning,
    message: `${target.region} optimize edildi (${bestGw.name} + DSCP 46${enableDeepNicTuning ? ' + NIC Kilidi' : ''}) • ${before.avgMs ?? '--'} ms → ${after.avgMs ?? '--'} ms`,
  };
}

export async function resetCountryRoute(
  interfaceAlias: string
): Promise<{ ok: boolean; message: string }> {
  const safeAlias = interfaceAlias.replace(/[^a-zA-Z0-9\s._()-]/g, '').trim();
  const adapterSelect = safeAlias
    ? `$ad = Get-NetAdapter -Name '${safeAlias}' -ErrorAction SilentlyContinue`
    : `$ad = Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and $_.HardwareInterface -eq $true } | Sort-Object LinkSpeed -Descending | Select-Object -First 1`;

  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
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
    saveActiveRouteRegion(null);
    resolvedIpCache.clear();
    return {
      ok: true,
      message: 'Bölge rotası ve ağ kartı ayarları varsayılana döndürüldü.',
    };
  }
  return {
    ok: false,
    message: 'Rota sıfırlanamadı — yönetici onayı gerekiyor.',
  };
}

export async function enableDpiBypass(
  _interfaceAlias: string
): Promise<{ ok: boolean; message: string }> {
  const netDir = getNetShieldDir();
  const exePath = path.join(netDir, 'behvio-netshield.exe');

  if (!fs.existsSync(exePath)) {
    return { ok: false, message: 'Behvio NetShield motoru bulunamadı.' };
  }

  if (await isNetShieldRunningFast()) {
    return {
      ok: true,
      message: 'Behvio NetShield zaten arka planda aktif.',
    };
  }

  const exeEsc = exePath.replace(/'/g, "''");
  const dirEsc = netDir.replace(/'/g, "''");

  const directLaunch = `
    try {
      Start-Process -FilePath '${exeEsc}' -WorkingDirectory '${dirEsc}' -ArgumentList @('-5','--dns-addr','77.88.8.8','--dns-port','1253','--dnsv6-addr','2a02:6b8::feed:0ff','--dnsv6-port','1253') -Verb RunAs -WindowStyle Hidden
      Start-Sleep -Milliseconds 180
      Write-Output 'LAUNCHED'
    } catch {
      Write-Output 'CANCELLED'
    }
  `;

  await runPowerShellUtf8(directLaunch, 15000);
  const alive = await isNetShieldRunningFast();
  if (alive) {
    return {
      ok: true,
      message: 'Behvio NetShield aktif! Filtresiz bağlantı arka planda çalışıyor.',
    };
  }

  return {
    ok: false,
    message: 'Behvio NetShield başlatılamadı — Windows yönetici (UAC) onayını kabul etmelisin.',
  };
}

export async function disableDpiBypass(
  _interfaceAlias: string
): Promise<{ ok: boolean; message: string }> {
  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
Get-Process -Name 'behvio-netshield','goodbyedpi' | Stop-Process -Force
Start-Sleep -Milliseconds 120
sc.exe stop WinDivert1.4 2>&1 | Out-Null
sc.exe delete WinDivert1.4 2>&1 | Out-Null
sc.exe stop WinDivert 2>&1 | Out-Null
sc.exe delete WinDivert 2>&1 | Out-Null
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
