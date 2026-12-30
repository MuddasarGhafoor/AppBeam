import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';
import type { LockMessage } from './guard.ts';
import type { Project } from './project.ts';

// Plain JavaScript in the installed package, TypeScript in the repository.
const guard = new URL(import.meta.url.endsWith('.ts') ? './guard.ts' : './guard.js', import.meta.url).href;

export type Metro = {
  port: number;
  /** Resolves once the server answers. Rejects if it stops before that. */
  ready: Promise<void>;
  exited: Promise<number | null>;
  /** Asks phones for this PIN from now on, or for none. */
  lock: (pin: string | null, keepPhones: boolean) => void;
  stop: () => void;
};

export function startMetro(
  project: Project,
  options: { port: number; address: string; clear: boolean; pin: string | null; onLine: (line: string) => void }
): Metro {
  const require = createRequire(path.join(project.root, 'package.json'));
  const args = ['--import', guard, require.resolve('expo/bin/cli'), 'start', '--dev-client', '--scheme', 'appbeam', '--lan'];
  args.push('--port', String(options.port));
  if (options.clear) args.push('--clear');

  const child: ChildProcess = spawn(process.execPath, args, {
    cwd: project.root,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    windowsHide: true,
    env: {
      ...process.env,
      // The address phones use. Without this Expo may pick a virtual adapter.
      REACT_NATIVE_PACKAGER_HOSTNAME: options.address,
      // AppBeam announces the project itself, see announce.ts.
      EXPO_UNSTABLE_BONJOUR: '0',
      BROWSER: 'none',
      FORCE_COLOR: '1',
      APPBEAM_GUARD: '1',
      APPBEAM_PIN: options.pin ?? '',
    },
  });
  for (const stream of [child.stdout!, child.stderr!]) {
    createInterface({ input: stream }).on('line', options.onLine);
  }

  let done = false;
  const exited = new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code) => {
      done = true;
      resolve(code);
    });
  });

  const ready = (async () => {
    while (!done) {
      if (await isRunning(options.port)) return;
      await sleep(300);
    }
    throw new Error('Expo stopped before the project was ready. The lines above say why.');
  })();

  const lock = (pin: string | null, keepPhones: boolean) => {
    if (!done) child.send({ appbeam: 'lock', pin, keepPhones } satisfies LockMessage);
  };
  return { port: options.port, ready, exited, lock, stop: () => void (done || child.kill()) };
}

async function isRunning(port: number): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/status`, { signal: AbortSignal.timeout(2000) });
    return (await response.text()).includes('packager-status:running');
  } catch {
    return false;
  }
}

/** Tells every phone that has the project open to reload, or to show the developer menu. */
export function tellPhones(port: number, method: 'reload' | 'devMenu'): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/message`);
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error('Expo did not answer.'));
    }, 4000);
    socket.onopen = () => {
      socket.send(JSON.stringify({ version: 2, method }));
      clearTimeout(timer);
      socket.close();
      resolve();
    };
    socket.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Could not reach Expo.'));
    };
  });
}

/** Names of the phones that have the project open right now. */
export async function connectedPhones(port: number): Promise<string[]> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2000) });
    const pages = (await response.json()) as { deviceName?: string }[];
    return [...new Set(pages.map((page) => page.deviceName ?? 'Phone'))];
  } catch {
    return [];
  }
}
