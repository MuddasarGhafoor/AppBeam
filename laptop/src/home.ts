import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** What AppBeam remembers on this laptop: PINs and signing keys. Never inside a project. */
export const homeFolder = () => path.join(os.homedir(), '.appbeam');

const pinsFile = () => path.join(homeFolder(), 'pins.json');

function readPins(): Record<string, string> {
  try {
    return JSON.parse(fs.readFileSync(pinsFile(), 'utf8'));
  } catch {
    return {};
  }
}

export const savedPin = (project: string): string | null => readPins()[project] ?? null;

export function savePin(project: string, pin: string | null) {
  const pins = readPins();
  if ((pins[project] ?? null) === pin) return;
  if (pin) pins[project] = pin;
  else delete pins[project];
  fs.mkdirSync(homeFolder(), { recursive: true });
  fs.writeFileSync(pinsFile(), JSON.stringify(pins, null, 2) + '\n', { mode: 0o600 });
}
