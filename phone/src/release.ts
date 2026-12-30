/** The parts of GitHub's answer about the latest release that are used here. */
export type Release = {
  tag_name: string;
  body?: string | null;
  assets: { name: string; state: string; size: number; browser_download_url: string }[];
};

export type NewVersion = { version: string; url: string; bytes: number; news: string[] };

const numbers = (version: string) => version.replace(/^v/, '').split('.').map(Number);

export function isNewer(version: string, than: string): boolean {
  const [a, b] = [numbers(version), numbers(than)];
  const place = [0, 1, 2].find((i) => a[i] !== b[i]);
  return place !== undefined && a[place] > b[place];
}

/** The points under "What's new" in the release notes. */
export function readNews(notes: string): string[] {
  const part = notes.split(/^## /m).find((text) => /^what.s new/i.test(text)) ?? '';
  return [...part.matchAll(/^[-*] +(.+?)\s*$/gm)].map((match) => match[1]).slice(0, 4);
}

/** The download for this phone when the release is newer than this app. */
export function findNewVersion(release: Release, current: string, architectures: string[]): NewVersion | null {
  if (!isNewer(release.tag_name, current)) return null;
  const name = architectures.includes('arm64-v8a') ? 'appbeam.apk' : 'appbeam-32bit.apk';
  // GitHub shows a release a moment before its files are there.
  const file = release.assets.find((asset) => asset.name === name && asset.state === 'uploaded');
  if (!file) return null;
  return { version: release.tag_name.replace(/^v/, ''), url: file.browser_download_url, bytes: file.size, news: readNews(release.body ?? '') };
}
