import { app } from 'electron';
import path from 'node:path';

/**
 * Returns the root directory for Behvio's runtime data (backups, state, cache).
 * - In packaged builds, uses Electron's OS-standard userData folder (%APPDATA%\Behvio)
 *   so it works on every Windows PC even if there is no D: drive.
 * - In local development on this machine, defaults to D:\Behvio (or BEHVIO_DATA_DIR).
 */
export function getAppDataRoot(): string {
  if (process.env.BEHVIO_DATA_DIR) {
    return process.env.BEHVIO_DATA_DIR;
  }
  return app.isPackaged ? app.getPath('userData') : 'D:\\Behvio';
}

export function getCacheDir(...parts: string[]): string {
  return path.join(getAppDataRoot(), '.cache', ...parts);
}

export function getStateDir(...parts: string[]): string {
  return path.join(getAppDataRoot(), 'state', ...parts);
}

export function getBackupsDir(...parts: string[]): string {
  return path.join(getAppDataRoot(), 'backups', ...parts);
}
