import { spawn } from 'node:child_process';

/** Runs a program with its output in this terminal. */
export function runHere(command: string, args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // Package managers are .cmd files on Windows, which only start through a shell.
    // Callers may only pass text written in this code or checked by them.
    const child = spawn([command, ...args].join(' '), { cwd, stdio: 'inherit', shell: true });
    child.once('error', reject);
    child.once('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${command} stopped with an error.`))));
  });
}

export const isInstalled = (command: string): Promise<boolean> =>
  new Promise((resolve) => {
    const child = spawn(`${command} --version`, { stdio: 'ignore', shell: true, windowsHide: true });
    child.once('error', () => resolve(false));
    child.once('exit', (code) => resolve(code === 0));
  });
