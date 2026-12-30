import { File, Paths } from 'expo-file-system';
import phone from './phone.json';

export type Project = { url: string; name: string; laptop?: string; pin?: string };

/** Something the person can read and act on, shown as it is. */
export class ProblemError extends Error {}

/** The laptop asks for a PIN: none was sent, it was wrong, or there were too many tries. */
export class LockedError extends Error {
  readonly why: 'locked' | 'wrong' | 'wait';
  constructor(why: LockedError['why']) {
    super(why);
    this.why = why;
  }
}

async function get(url: string, headers: Record<string, string> = {}) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 4000);
  try {
    return await fetch(url, { headers, signal: abort.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function isRunning(url: string): Promise<boolean> {
  try {
    const response = await get(`${url}/status`);
    return (await response.text()).includes('packager-status:running');
  } catch {
    return false;
  }
}

/** Asks the laptop which project this is, and makes sure this app can run it. */
export async function readProject(url: string, pin?: string): Promise<Project> {
  let app: { name?: string; sdkVersion?: string } | undefined;
  let locked: LockedError['why'] | undefined;
  try {
    const response = await get(pin ? `${url}/?pin=${pin}` : url, { 'expo-platform': 'android', accept: 'application/expo+json' });
    const answer = await response.json();
    app = answer?.extra?.expoClient;
    locked = answer?.appbeam;
  } catch {
    throw new ProblemError(
      `Nothing answers at ${url.replace(/^https?:\/\//, '')}. Check that AppBeam is running on the laptop and that both devices are on the same Wi-Fi.`
    );
  }
  if (locked) throw new LockedError(locked);
  if (!app) throw new ProblemError('This address is not a mobile project.');

  const sdk = Number.parseInt(app.sdkVersion ?? '', 10);
  if (sdk && sdk !== phone.sdk) {
    throw new ProblemError(
      `${app.name ?? 'This project'} uses Expo ${sdk}. This app runs Expo ${phone.sdk} projects. Run "beam doctor" on the laptop to see how to fix it.`
    );
  }
  return { url, name: app.name ?? url, ...(pin ? { pin } : null) };
}

// A file rather than AsyncStorage: projects opened in this app share its
// storage, and one that clears AsyncStorage would empty this list too.
const file = new File(Paths.document, 'appbeam-recent.json');

export function loadRecent(): Project[] {
  try {
    const saved = JSON.parse(file.textSync());
    return Array.isArray(saved) ? saved.filter((p) => typeof p?.url === 'string' && typeof p?.name === 'string') : [];
  } catch {
    return [];
  }
}

export function saveRecent(projects: Project[]): Project[] {
  const next = projects.slice(0, 8);
  try {
    file.writeSync(JSON.stringify(next));
  } catch {
    // The list is a convenience. Opening a project must not fail because of it.
  }
  return next;
}
