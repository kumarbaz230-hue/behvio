import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawn, ChildProcess } from 'child_process';
import { desktopCapturer } from 'electron';
import { getCacheDir, getStateDir } from '../paths';

const REMOTE_ID_FILE = getStateDir('remote_identity.json');
let inputProc: ChildProcess | null = null;
const pressedKeys = new Set<number>();
const pressedButtons = new Set<number>();

function randomPassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function getRemoteIdentity(): { id: string; password: string } {
  try {
    if (fs.existsSync(REMOTE_ID_FILE)) {
      const data = JSON.parse(fs.readFileSync(REMOTE_ID_FILE, 'utf-8'));
      if (data?.id && data?.password) {
        return { id: String(data.id), password: String(data.password) };
      }
    }
  } catch {
    // ignore
  }
  const num = Math.floor(100000000 + Math.random() * 899999999);
  const id = String(num).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
  const password = randomPassword();
  fs.mkdirSync(path.dirname(REMOTE_ID_FILE), { recursive: true });
  fs.writeFileSync(REMOTE_ID_FILE, JSON.stringify({ id, password }), 'utf-8');
  return { id, password };
}

export function regenerateRemotePassword(): { id: string; password: string } {
  const cur = getRemoteIdentity();
  const next = { id: cur.id, password: randomPassword() };
  fs.mkdirSync(path.dirname(REMOTE_ID_FILE), { recursive: true });
  fs.writeFileSync(REMOTE_ID_FILE, JSON.stringify(next), 'utf-8');
  return next;
}

export async function getDesktopSourceId(): Promise<string | null> {
  const sources = await desktopCapturer.getSources({ types: ['screen'] });
  return sources[0]?.id || null;
}

function ensureInputProcess(): ChildProcess | null {
  if (inputProc && !inputProc.killed) return inputProc;

  const psScript = `
    Add-Type -TypeDefinition @"
      using System;
      using System.Runtime.InteropServices;
      public class BehvioRemoteInput {
        [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
        [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
        [DllImport("user32.dll")] public static extern int GetSystemMetrics(int nIndex);
        [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, int dwData, int dwExtraInfo);
        [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, int dwExtraInfo);
      }
"@
    [BehvioRemoteInput]::SetProcessDPIAware() | Out-Null
    while ($true) {
      $line = [Console]::In.ReadLine()
      if ($null -eq $line) { break }
      $parts = $line.Split('|')
      $cmd = $parts[0]
      try {
        $sw = [BehvioRemoteInput]::GetSystemMetrics(0)
        $sh = [BehvioRemoteInput]::GetSystemMetrics(1)
        if ($cmd -eq 'M') {
          $nx = [double]::Parse($parts[1], [System.Globalization.CultureInfo]::InvariantCulture)
          $ny = [double]::Parse($parts[2], [System.Globalization.CultureInfo]::InvariantCulture)
          $x = [int]($nx * $sw)
          $y = [int]($ny * $sh)
          [BehvioRemoteInput]::SetCursorPos($x, $y) | Out-Null
        } elseif ($cmd -eq 'MD' -or $cmd -eq 'MU') {
          $btn = $parts[1]
          if ($parts.Length -ge 4) {
            $nx = [double]::Parse($parts[2], [System.Globalization.CultureInfo]::InvariantCulture)
            $ny = [double]::Parse($parts[3], [System.Globalization.CultureInfo]::InvariantCulture)
            [BehvioRemoteInput]::SetCursorPos([int]($nx * $sw), [int]($ny * $sh)) | Out-Null
          }
          if ($cmd -eq 'MD') {
            $flag = if ($btn -eq '2') { 0x08 } elseif ($btn -eq '1') { 0x20 } else { 0x02 }
          } else {
            $flag = if ($btn -eq '2') { 0x10 } elseif ($btn -eq '1') { 0x40 } else { 0x04 }
          }
          [BehvioRemoteInput]::mouse_event([uint32]$flag, 0, 0, 0, 0)
        } elseif ($cmd -eq 'W') {
          $delta = [int]$parts[1]
          [BehvioRemoteInput]::mouse_event(0x0800, 0, 0, $delta, 0)
        } elseif ($cmd -eq 'KD') {
          $vk = [byte][int]$parts[1]
          $ext = if (@(33,34,35,36,37,38,39,40,45,46,91,92,93,111,144) -contains [int]$vk) { 1 } else { 0 }
          [BehvioRemoteInput]::keybd_event($vk, 0, [uint32]$ext, 0)
        } elseif ($cmd -eq 'KU') {
          $vk = [byte][int]$parts[1]
          $ext = if (@(33,34,35,36,37,38,39,40,45,46,91,92,93,111,144) -contains [int]$vk) { 1 } else { 0 }
          [BehvioRemoteInput]::keybd_event($vk, 0, [uint32](2 -bor $ext), 0)
        }
      } catch {}
    }
  `;

  const psFile = getCacheDir('tmp', 'behvio_remote_input.ps1');
  fs.mkdirSync(path.dirname(psFile), { recursive: true });
  fs.writeFileSync(psFile, psScript, 'utf-8');

  inputProc = spawn(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psFile],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] }
  );
  inputProc.on('exit', () => {
    inputProc = null;
  });
  return inputProc;
}

function validateAndNormalizeCommand(line: string): string | null {
  if (typeof line !== 'string' || line.length > 64) return null;
  const parts = line.trim().split('|');
  const cmd = parts[0];
  if (cmd === 'M' && parts.length === 3) {
    const x = Number(parts[1]);
    const y = Number(parts[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return null;
    return `M|${x.toFixed(4)}|${y.toFixed(4)}`;
  }
  if ((cmd === 'MD' || cmd === 'MU') && (parts.length === 2 || parts.length === 4)) {
    const btn = Number(parts[1]);
    if (![0, 1, 2].includes(btn)) return null;
    if (cmd === 'MD') pressedButtons.add(btn);
    else pressedButtons.delete(btn);
    if (parts.length === 4) {
      const x = Number(parts[2]);
      const y = Number(parts[3]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return null;
      return `${cmd}|${btn}|${x.toFixed(4)}|${y.toFixed(4)}`;
    }
    return `${cmd}|${btn}`;
  }
  if (cmd === 'W' && parts.length === 2) {
    const delta = Math.trunc(Number(parts[1]));
    if (!Number.isFinite(delta) || delta < -1200 || delta > 1200) return null;
    return `W|${delta}`;
  }
  if ((cmd === 'KD' || cmd === 'KU') && parts.length === 2) {
    const vk = Math.trunc(Number(parts[1]));
    if (!Number.isFinite(vk) || vk < 1 || vk > 254) return null;
    if (cmd === 'KD') pressedKeys.add(vk);
    else pressedKeys.delete(vk);
    return `${cmd}|${vk}`;
  }
  return null;
}

export function injectRemoteInput(line: string): void {
  const safe = validateAndNormalizeCommand(line);
  if (!safe) return;
  const p = ensureInputProcess();
  if (p?.stdin?.writable) {
    p.stdin.write(`${safe}\n`);
  }
}

export function stopRemoteInput(): void {
  if (inputProc?.stdin?.writable) {
    try {
      for (const vk of pressedKeys) {
        inputProc.stdin.write(`KU|${vk}\n`);
      }
      for (const btn of pressedButtons) {
        inputProc.stdin.write(`MU|${btn}\n`);
      }
    } catch {
      // ignore
    }
  }
  pressedKeys.clear();
  pressedButtons.clear();
  if (inputProc) {
    try {
      inputProc.kill();
    } catch {
      // ignore
    }
    inputProc = null;
  }
}
