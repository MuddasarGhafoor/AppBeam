import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { installedPackage, type Project } from './project.ts';

const run = promisify(execFile);

/** What the installed phone app was built with. Written by phone/scripts/write-native-list.mjs. */
export type PhoneApp = { sdk: number; packages: Record<string, string> };

export type Check = {
  level: 'ok' | 'warn' | 'stop';
  title: string;
  /** What to do about it, in one or two plain sentences. */
  fix?: string;
};

/** Compares the parts of a version that change native code: 4.7.1 and 4.7.9 match, 4.7 and 4.8 do not. */
export function sameNative(a: string, b: string): boolean {
  const key = (v: string) => v.split('.').slice(0, 2).join('.');
  return key(a) === key(b);
}

/** Whether a package contains Android code, which has to be built into the phone app. */
export function hasNativeCode(dir: string): boolean {
  const config = path.join(dir, 'expo-module.config.json');
  if (fs.existsSync(config)) {
    // The same rule Expo uses. Some iPhone-only libraries still have an empty "android" entry.
    const platforms: string[] = JSON.parse(fs.readFileSync(config, 'utf8')).platforms ?? [];
    return platforms.includes('android');
  }
  // Libraries written only in C++ have a CMakeLists.txt and no Gradle file.
  return ['build.gradle', 'build.gradle.kts', 'CMakeLists.txt'].some((file) => fs.existsSync(path.join(dir, 'android', file)));
}

/** Libraries that are not in the phone app, and the one in it that does the same job. */
const insteadOf: Record<string, string> = {
  '@notifee/react-native': 'expo-notifications',
  'react-native-argon2': 'react-native-quick-crypto',
};

export function checkVersions(project: Project, phone: PhoneApp): Check[] {
  const checks: Check[] = [];
  const install = `${project.packageManager === 'npm' ? 'npx' : project.packageManager + " exec"} expo install`;

  if (project.sdk !== phone.sdk) {
    checks.push({
      level: 'stop',
      title: `This project uses Expo ${project.sdk}, the phone app is built for Expo ${phone.sdk}`,
      fix:
        (project.sdk ?? 0) < phone.sdk
          ? `Update the project: ${install} expo@^${phone.sdk}.0.0 --fix`
          : `Rebuild the phone app for Expo ${project.sdk} (see "New Expo version" in the README).`,
    });
    return checks;
  }

  const missing: string[] = [];
  const different: string[] = [];
  const names = new Set(['react-native', ...Object.keys(project.dependencies)]);
  for (const name of names) {
    const found = installedPackage(project.root, name);
    if (!found) continue;
    const built = phone.packages[name];
    if (built) {
      if (!sameNative(found.json.version, built)) {
        different.push(`${name} (project ${found.json.version}, phone app ${built})`);
      }
    } else if (hasNativeCode(found.dir)) {
      missing.push(name);
    }
  }

  if (different.length) {
    checks.push({
      level: 'warn',
      title: `Different version than the phone app: ${different.join(', ')}`,
      fix: `Match them with: ${install} --fix`,
    });
  }
  if (missing.length) {
    checks.push({
      level: 'warn',
      title: `Not built into the phone app: ${missing.join(', ')}`,
      fix: 'Screens that use these will show an error. Add them to phone/package.json and rebuild the phone app.',
    });
  }
  for (const name of missing) {
    const other = insteadOf[name];
    if (other) checks.push({ level: 'warn', title: `${other} does the job of ${name}`, fix: `It is in the phone app. Add it with: ${install} ${other}` });
  }
  if (!checks.length) checks.push({ level: 'ok', title: `Expo ${project.sdk} and its libraries match the phone app` });
  return checks;
}

/** Windows only: would the firewall drop the phone's connection to Node? */
export async function checkFirewall(): Promise<Check | null> {
  if (process.platform !== 'win32') return null;
  const script = `
    $profile = (Get-NetConnectionProfile | Where-Object IPv4Connectivity -ne 'Disconnected' | Select-Object -First 1).NetworkCategory
    $rules = Get-NetFirewallApplicationFilter -Program '${process.execPath.replaceAll("'", "''")}' -ErrorAction SilentlyContinue |
      Get-NetFirewallRule | Where-Object { $_.Direction -eq 'Inbound' -and $_.Enabled -eq 'True' }
    @{ profile = "$profile"; rules = @($rules | ForEach-Object { @{ action = "$($_.Action)"; profile = "$($_.Profile)" } }) } | ConvertTo-Json -Depth 4 -Compress`;
  try {
    const { stdout } = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      timeout: 30_000,
      windowsHide: true,
    });
    return readFirewall(JSON.parse(stdout));
  } catch {
    return { level: 'warn', title: 'Could not read the Windows firewall settings' };
  }
}

export function readFirewall(info: { profile: string; rules: { action: string; profile: string }[] }): Check {
  const network = info.profile.startsWith('Domain') ? 'Domain' : info.profile;
  const relevant = info.rules.filter((r) => r.profile === 'Any' || r.profile.includes(network));
  if (relevant.some((r) => r.action === 'Block')) {
    return {
      level: 'warn',
      title: `Windows Firewall blocks Node.js on ${network.toLowerCase()} networks`,
      fix: `Windows Security > Firewall > Allow an app: tick "${network}" for Node.js.`,
    };
  }
  if (!relevant.some((r) => r.action === 'Allow')) {
    return {
      level: 'warn',
      title: `Windows Firewall has no rule for Node.js on ${network.toLowerCase()} networks`,
      fix: 'Windows asks the first time a project runs. Choose Allow.',
    };
  }
  return { level: 'ok', title: `Windows Firewall lets the phone reach Node.js (${network.toLowerCase()} network)` };
}
