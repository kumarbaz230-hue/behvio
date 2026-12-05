import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/**
 * Runs a PowerShell snippet with forced UTF-8 console output so Windows Turkish/localized
 * strings never corrupt into '?' characters.
 */
export async function runPowerShellUtf8(script: string, timeoutMs = 10000): Promise<string> {
  const wrapped = `
    $OutputEncoding = [System.Text.Encoding]::UTF8
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    [Console]::InputEncoding = [System.Text.Encoding]::UTF8
    ${script}
  `;
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', wrapped],
      {
        timeout: timeoutMs,
        windowsHide: true,
        encoding: 'utf8',
        maxBuffer: 4 * 1024 * 1024,
      }
    );
    return sanitizeOutput(stdout);
  } catch {
    return '';
  }
}

/**
 * Normalizes known Windows Turkish powercfg/system garbling & removes replacement characters.
 */
export function sanitizeOutput(text: string): string {
  return text
    .replace(/\uFEFF/g, '')
    .replace(/\uFFFD/g, '')
    .trim();
}

export function normalizePowerPlanName(raw: string): string {
  const cleaned = sanitizeOutput(raw);
  if (!cleaned) return 'Balanced';
  if (/nihai|ultimate/i.test(cleaned)) return 'Ultimate Performance';
  if (/y.ksek|high\s*perf/i.test(cleaned)) return 'High Performance';
  if (/dengeli|balanced/i.test(cleaned)) return 'Balanced';
  if (/tasarruf|power\s*saver/i.test(cleaned)) return 'Power Saver';
  // Remove any accidental '?' from OEM codepages if a custom OEM plan name had one
  return cleaned.replace(/\?/g, '').trim() || 'Balanced';
}
