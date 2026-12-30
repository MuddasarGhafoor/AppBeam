import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { insteadOf, missingLibraries, type Library, type PhoneApp } from './checks.ts';
import { readJson, type Plugin, type Project } from './project.ts';
import { runHere } from './run.ts';
import { bold, cyan, dim, green, say, yellow } from './ui.ts';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../../', import.meta.url));
const phone = path.join(root, 'phone');
const CHANGED = [
  'phone/package.json',
  'phone/pnpm-lock.yaml',
  'phone/pnpm-workspace.yaml',
  'phone/app.json',
  'phone/src/phone.json',
  'laptop/src/phone-app.json',
];

/** Names and versions go into a command line, so nothing else than these is let through. */
export const isSafe = ({ name, version }: Library) =>
  /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i.test(name) && /^\d[\w.+-]*$/.test(version);

// A project's app.config.ts may also hold plugins written as functions, which have no name.
const nameOf = (plugin: Plugin) => String(Array.isArray(plugin) ? plugin[0] : plugin);

/** AppBeam's repository can be public, so keys and passwords in a project's settings stay out of it. */
export function withoutSecrets(value: unknown, dropped: string[]): unknown {
  if (Array.isArray(value)) return value.map((item) => withoutSecrets(item, dropped));
  if (!value || typeof value !== 'object') return value;
  const kept = Object.entries(value).filter(([name]) => {
    const secret = /key|token|secret|password|auth|dsn/i.test(name);
    if (secret) dropped.push(name);
    return !secret;
  });
  return Object.fromEntries(kept.map(([name, item]) => [name, withoutSecrets(item, dropped)]));
}

/** The project's own Android settings for these libraries, without the ones the phone app has already. */
export function pluginsFor(names: string[], project: Plugin[], phoneApp: Plugin[]): Plugin[] {
  const has = phoneApp.map(nameOf);
  return project.filter((plugin) => {
    const name = nameOf(plugin);
    return !has.includes(name) && names.some((library) => name === library || name.startsWith(`${library}/`));
  });
}

/** 0.1.4 becomes 0.1.5, but only once: libraries added before a push share one new version. */
export function nextVersion(now: string, pushed: string | null): string {
  if (pushed !== null && now !== pushed) return now;
  const [major, minor, patch] = now.split('.').map(Number);
  return `${major}.${minor}.${patch + 1}`;
}

async function pushedVersion(): Promise<string | null> {
  try {
    const { stdout } = await run('git', ['show', 'HEAD:phone/app.json'], { cwd: root, windowsHide: true });
    return JSON.parse(stdout).expo.version;
  } catch {
    return null;
  }
}

/** Makes the Android project like the build on GitHub does, which fails when a library's settings are wrong. */
async function settingsWork(): Promise<boolean> {
  const generated = path.join(phone, 'android');
  const wasThere = fs.existsSync(generated);
  try {
    const cli = createRequire(path.join(phone, 'package.json')).resolve('expo/bin/cli');
    await run(process.execPath, [cli, 'prebuild', '--platform', 'android', '--no-install', '--clean'], {
      cwd: phone,
      env: { ...process.env, CI: '1' },
      maxBuffer: 50_000_000,
      windowsHide: true,
    });
    return true;
  } catch {
    return false;
  } finally {
    if (!wasThere) fs.rmSync(generated, { recursive: true, force: true });
  }
}

async function releasesPage(): Promise<string> {
  try {
    const { stdout } = await run('git', ['remote', 'get-url', 'origin'], { cwd: root, windowsHide: true });
    return `${stdout.trim().replace(/\.git$/, '')}/releases`;
  } catch {
    return 'the Releases page';
  }
}

export async function addMissing(project: Project, phoneApp: PhoneApp) {
  const missing = missingLibraries(project, phoneApp);
  const replaced = missing.filter(({ name }) => insteadOf[name]);
  const wanted = missing.filter(({ name }) => !insteadOf[name]);

  say();
  for (const { name } of replaced) {
    say(`${yellow('!')} ${name} is left out. ${insteadOf[name]} does the same job and is in AppBeam.`);
  }
  if (!wanted.length) {
    say(`${green('✓')} AppBeam has every ${replaced.length ? 'other ' : ''}library ${project.name} uses.`);
    return say();
  }
  if (!fs.existsSync(path.join(phone, 'app.json'))) {
    const names = wanted.map(({ name }) => name).join(', ');
    throw new Error(
      `AppBeam does not have ${names}.\n  Libraries are added in AppBeam's own code: get it from github.com/MuddasarGhafoor/AppBeam and run its beam there.`
    );
  }
  const odd = wanted.find((library) => !isSafe(library));
  if (odd) throw new Error(`${odd.name} ${odd.version} is not a normal package version, so it cannot be added.`);

  const before = CHANGED.map((file) => [path.join(root, file), fs.readFileSync(path.join(root, file))] as const);
  const list = wanted.map(({ name, version }) => `${name}@${version}`);
  say(`Adding ${bold(list.join(', '))} to AppBeam...`);
  say();

  const file = path.join(phone, 'app.json');
  const save = (app: unknown) => fs.writeFileSync(file, JSON.stringify(app, null, 2) + '\n');
  let version: string;
  let settingsLeftOut = false;
  const secrets: string[] = [];
  let plugins: Plugin[] = [];
  try {
    await runHere('pnpm', ['add', ...list], phone);

    const app = readJson(file);
    version = nextVersion(app.expo.version, await pushedVersion());
    app.expo.version = version;
    save(app);
    say();
    say('Checking that the phone app can still be made...');
    const own = pluginsFor(wanted.map(({ name }) => name), project.plugins, app.expo.plugins ?? []);
    plugins = withoutSecrets(own, secrets) as Plugin[];
    if (plugins.length) {
      save({ ...app, expo: { ...app.expo, plugins: [...(app.expo.plugins ?? []), ...plugins] } });
      if (!(await settingsWork())) {
        save(app);
        settingsLeftOut = true;
      }
    }
    if ((!plugins.length || settingsLeftOut) && !(await settingsWork())) throw new Error('AppBeam cannot be built with this library.');

    const pkg = path.join(phone, 'package.json');
    fs.writeFileSync(pkg, JSON.stringify({ ...readJson(pkg), version }, null, 2) + '\n');
    await runHere('node', ['scripts/write-native-list.mjs'], phone);
  } catch (error) {
    say();
    say('That did not work. Putting AppBeam back as it was...');
    for (const [target, content] of before) fs.writeFileSync(target, content);
    await runHere('pnpm', ['install'], phone).catch(() => {});
    throw error;
  }

  const names = wanted.map(({ name }) => name).join(', ');
  say();
  say(`${green('✓')} Added to AppBeam ${version}: ${names}`);
  if (settingsLeftOut) say(`${yellow('!')} The project's own settings for it did not fit and were left out.`);
  else if (plugins.length) say(`  With these settings from the project: ${JSON.stringify(plugins)}`);
  if (secrets.length) say(`${yellow('!')} Left out because it may be secret: ${secrets.join(', ')}`);
  say();
  say('Now send it to GitHub, which builds the new phone app in about 20 minutes:');
  say();
  say(cyan(`cd "${root.replace(/[\\/]$/, '')}"`));
  say(cyan('git add .'));
  say(cyan(`git commit -m "Add ${names}"`));
  say(cyan('git push'));
  say();
  say(`When it is done, AppBeam on the phone offers version ${version}. It is also on ${await releasesPage()}`);
  say(dim(`If the build fails there, the library does not fit Expo ${phoneApp.sdk}. The version on the phone keeps working.`));
  say();
}
