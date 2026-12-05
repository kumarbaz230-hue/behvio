import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { app } from 'electron';
import { NetworkStatusReport, ServerPingResult } from '../types';
import { getCacheDir } from '../paths';
import { runPowerShellUtf8, sanitizeOutput } from './ps';

const execFileAsync = promisify(execFile);

function getNetShieldDir(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'netshield');
  }
  return path.join(app.getAppPath(), 'resources', 'netshield');
}

const GAME_SERVERS = [
  { id: 'val-tr', game: 'Valorant / LoL (TR)', region: 'Istanbul (TR)', host: 'tr.leagueoflegends.com' },
  { id: 'val-fr', game: 'Valorant / LoL (DE)', region: 'Frankfurt (EU)', host: 'euw.leagueoflegends.com' },
  { id: 'val-pa', game: 'Valorant / AWS (FR)', region: 'Paris (EU)', host: 'ec2.eu-west-3.amazonaws.com' },
  { id: 'val-lo', game: 'Valorant / AWS (UK)', region: 'London (EU)', host: 'ec2.eu-west-2.amazonaws.com' },
  { id: 'val-wa', game: 'Valorant / LoL (PL)', region: 'Warsaw (EU)', host: 'eune.leagueoflegends.com' },
  { id: 'val-st', game: 'Valorant / AWS (SE)', region: 'Stockholm (EU)', host: 'ec2.eu-north-1.amazonaws.com' },
  { id: 'cs2-vi', game: 'CS2 / Steam', region: 'Vienna (EU)', host: '146.66.155.1' },
  { id: 'fn-bh', game: 'Fortnite / AWS', region: 'Bahrain (ME)', host: 'ec2.me-south-1.amazonaws.com' },
  { id: 'cf-edge', game: 'Cloudflare Edge', region: 'Nearest PoP', host: '1.1.1.1' },
];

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

async function pingHost(host: string): Promise<{
  avgMs: number | null;
  minMs: number | null;
  maxMs: number | null;
  jitterMs: number | null;
  lossPercent: number;
}> {
  try {
    const { stdout } = await execFileAsync('ping.exe', ['-n', '4', '-w', '1500', host], {
      timeout: 8000,
      windowsHide: true,
      encoding: 'utf8',
    });

    const times: number[] = [];
    const regex = /(?:time|s.{1,2}re|zeit|tiempo)[=<]\s*(\d+)\s*ms/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(stdout)) !== null) {
      times.push(Number(match[1]));
    }

    const sent = 4;
    const received = times.length;
    const lossPercent = Math.round(((sent - received) / sent) * 100);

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
  } catch {
    return { avgMs: null, minMs: null, maxMs: null, jitterMs: null, lossPercent: 100 };
  }
}

function classifyPing(avgMs: number | null, lossPercent: number): ServerPingResult['quality'] {
  if (avgMs === null || lossPercent >= 50) return 'Erişilemedi';
  if (avgMs <= 28 && lossPercent === 0) return 'Mükemmel';
  if (avgMs <= 60 && lossPercent === 0) return 'İyi';
  if (avgMs <= 95) return 'Orta';
  return 'Kötü';
}

export async function pingGameServers(): Promise<ServerPingResult[]> {
  return Promise.all(
    GAME_SERVERS.map(async (srv) => {
      const stats = await pingHost(srv.host);
      return {
        ...srv,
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
      8000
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
  };
}

async function runElevatedScriptFile(scriptContent: string): Promise<boolean> {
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
  const out = await runPowerShellUtf8(launcher, 25000);
  return out.includes('OK');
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

  // Direct UAC elevation on behvio-netshield.exe — avoids spawning a second PowerShell host!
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
  const safeAlias = interfaceAlias.replace(/[^a-zA-Z0-9\s._()-]/g, '').trim();
  const rscCmd = safeAlias
    ? `Disable-NetAdapterRsc -Name '${safeAlias}' -ErrorAction SilentlyContinue`
    : `Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | Disable-NetAdapterRsc -ErrorAction SilentlyContinue`;

  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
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

${rscCmd}
ipconfig /flushdns | Out-Null
exit 0
`;

  const ok = await runElevatedScriptFile(psScript);
  if (ok) {
    return {
      ok: true,
      message:
        'Oyun Ping & Jitter Sabitleyici aktif! TCP Nagle kapatıldı, Network Throttling ve RSC devre dışı bırakıldı.',
    };
  }
  return {
    ok: false,
    message: 'Sabitleyici uygulanamadı — Windows yönetici (UAC) onayı gerekiyor.',
  };
}

export async function disablePingStabilizer(
  interfaceAlias: string
): Promise<{ ok: boolean; message: string }> {
  const safeAlias = interfaceAlias.replace(/[^a-zA-Z0-9\s._()-]/g, '').trim();
  const rscCmd = safeAlias
    ? `Enable-NetAdapterRsc -Name '${safeAlias}' -ErrorAction SilentlyContinue`
    : `Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | Enable-NetAdapterRsc -ErrorAction SilentlyContinue`;

  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$mm = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile'
Set-ItemProperty -Path $mm -Name 'NetworkThrottlingIndex' -Type DWord -Value 10
Set-ItemProperty -Path $mm -Name 'SystemResponsiveness' -Type DWord -Value 20

$ifaces = Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces'
foreach ($iface in $ifaces) {
  Remove-ItemProperty -Path $iface.PSPath -Name 'TcpAckFrequency'
  Remove-ItemProperty -Path $iface.PSPath -Name 'TCPNoDelay'
  Remove-ItemProperty -Path $iface.PSPath -Name 'TcpDelAckTicks'
}

${rscCmd}
exit 0
`;

  const ok = await runElevatedScriptFile(psScript);
  if (ok) {
    return {
      ok: true,
      message: 'Ping Sabitleyici kapatıldı, Windows ağ ayarları varsayılana döndürüldü.',
    };
  }
  return {
    ok: false,
    message: 'Ayarlar geri alınamadı — Windows yönetici onayı gerekiyor.',
  };
}

export async function flushDnsCache(): Promise<{ ok: boolean; message: string }> {
  try {
    await execFileAsync('ipconfig.exe', ['/flushdns'], { timeout: 6000, windowsHide: true });
    return { ok: true, message: 'Ağ önbelleği temizlendi.' };
  } catch {
    return { ok: false, message: 'Ağ önbelleği temizlenemedi.' };
  }
}
