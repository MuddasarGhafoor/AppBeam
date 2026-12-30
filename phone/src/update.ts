import { Directory, File, Paths } from 'expo-file-system';
import { startActivityAsync } from 'expo-intent-launcher';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import type { NewVersion } from './release';

const folder = () => new Directory(Paths.cache, 'new-version');
const fileOf = (version: NewVersion) => new File(folder(), `appbeam-${version.version}.apk`);

/** True when the whole file is here. A download that was cut off is smaller. */
export function isDownloaded(version: NewVersion): boolean {
  const file = fileOf(version);
  return file.exists && file.size === version.bytes;
}

export function clearDownloads() {
  if (folder().exists) folder().delete();
}

export async function download(version: NewVersion, onProgress: (done: number) => void, signal: AbortSignal) {
  clearDownloads();
  folder().create({ intermediates: true });
  // Some phones pause a download when the screen turns off.
  await activateKeepAwakeAsync('new-version').catch(() => {});
  try {
    await File.createDownloadTask(version.url, fileOf(version), {
      onProgress: ({ bytesWritten }) => onProgress(Math.min(1, bytesWritten / version.bytes)),
      signal,
    }).downloadAsync();
  } finally {
    void deactivateKeepAwake('new-version').catch(() => {});
  }
  if (!isDownloaded(version)) throw new Error('The download is not complete.');
}

/**
 * Hands the file to Android's installer. Android asks the person once more, and only
 * accepts a file with the same signature as this app.
 */
export async function install(version: NewVersion) {
  const FLAG_GRANT_READ_URI_PERMISSION = 1;
  await startActivityAsync('android.intent.action.VIEW', {
    data: fileOf(version).contentUri,
    type: 'application/vnd.android.package-archive',
    flags: FLAG_GRANT_READ_URI_PERMISSION,
  });
}
