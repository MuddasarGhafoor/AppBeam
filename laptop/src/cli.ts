import { randomInt } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { addMissing } from './add.ts';
import { announce, describe } from './announce.ts';
import { build, showKey } from './build.ts';
import { checkFirewall, checkVersions, type Check, type PhoneApp } from './checks.ts';
import { Dashboard } from './dashboard.ts';
import { connectedPhones, startMetro, tellPhones } from './metro.ts';
import { findFreePort, findLanAddress } from './network.ts';
import { savedPin, savePin } from './home.ts';
import { openInBrowser } from './open.ts';
import { installedPackage, readJson, readProject, type Project } from './project.ts';
import { isInstalled, runHere } from './run.ts';
import { bold, cyan, dim, green, plain, red, say, yellow } from './ui.ts';

const HELP = `
  ${bold('beam')}               Run the mobile project in this folder
  ${bold('beam new my-app')}    Make a new mobile project
  ${bold('beam add')}           Put this project's missing libraries into the phone app
  ${bold('beam build')}         Make the app file of this project, on GitHub
  ${bold('beam key')}           Give GitHub the key that signs this project's app
  ${bold('beam doctor')}        Check the project and this laptop, without running

  --clear             Start with an empty cache
  --port 8081         Port for the project
  --pin               Ask phones for a PIN, --no-pin to stop asking
  --no-open           Do not open the page in the browser
`;

const phoneApp: PhoneApp = readJson(fileURLToPath(new URL('./phone-app.json', import.meta.url)));
const WEB_PACKAGES = ['react-dom', 'react-native-web'];

export const phoneLink = (url: string, pin: string | null = null) =>
  `appbeam://expo-development-client/?url=${encodeURIComponent(pin ? `${url}/?pin=${pin}` : url)}`;

const newPin = () => String(randomInt(10_000)).padStart(4, '0');

const hasWeb = (project: Project) => WEB_PACKAGES.every((name) => installedPackage(project.root, name));

export async function main(argv: string[]) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    allowNegative: true,
    options: {
      port: { type: 'string' },
      clear: { type: 'boolean', default: false },
      'no-open': { type: 'boolean', default: false },
      pin: { type: 'boolean' },
      help: { type: 'boolean', short: 'h', default: false },
      version: { type: 'boolean', short: 'v', default: false },
    },
  });
  if (values.help) return console.log(HELP);
  if (values.version) return console.log(readJson(fileURLToPath(new URL('../package.json', import.meta.url))).version);

  const [command, name] = positionals;
  if (command === 'new') return createProject(name);
  if (command === 'doctor') return doctor(name ?? '.');
  if (command === 'add') return add(name);
  if (command === 'build') return build(name ?? '.');
  if (command === 'key') return showKey(name ?? '.');

  const port = values.port === undefined ? 8081 : Number(values.port);
  if (!Number.isInteger(port) || port < 1024 || port > 65000) {
    throw new Error('--port needs a number between 1024 and 65000.');
  }
  await start(command ?? '.', { port, clear: values.clear, open: !values['no-open'], pin: values.pin });
}

function printCheck(check: Check) {
  const mark = { ok: green('✓'), warn: yellow('!'), stop: red('✗') }[check.level];
  say(`${mark} ${check.title}`);
  if (check.fix) say(`  ${dim(check.fix)}`);
}

async function doctor(folder: string) {
  const project = readProject(folder);
  say();
  say(bold(project.name));
  say();
  const [address, firewall] = await Promise.all([findLanAddress(), checkFirewall()]);
  const checks: Check[] = [];
  if (project.installed) checks.push(...checkVersions(project, phoneApp));
  else checks.push({ level: 'stop', title: 'Packages are not installed', fix: `Run: ${project.packageManager} install` });
  checks.push(
    address
      ? { level: 'ok', title: `This laptop is on the network as ${address}` }
      : { level: 'stop', title: 'This laptop is not on a network', fix: 'Connect to the same Wi-Fi as the phone.' }
  );
  if (firewall) checks.push(firewall);
  checks.push(
    hasWeb(project)
      ? { level: 'ok', title: 'Browser preview is ready' }
      : { level: 'warn', title: 'Browser preview is off', fix: 'Turn it on from the AppBeam page.' }
  );
  checks.forEach(printCheck);
  say();
  if (checks.some((check) => check.level === 'stop')) process.exitCode = 1;
}

async function add(library: string | undefined) {
  if (library) throw new Error(`Install ${library} in the project first, then run: beam add`);
  const project = readProject('.');
  if (!project.installed) throw new Error(`Install the project's packages first: ${project.packageManager} install`);
  const [first] = checkVersions(project, phoneApp);
  if (first.level === 'stop') throw new Error(`${first.title}\n  ${first.fix}`);
  await addMissing(project, phoneApp);
}

async function createProject(name: string | undefined) {
  if (!name || !/^[a-z0-9][a-z0-9-_]*$/.test(name)) {
    throw new Error('Give the project a name in small letters, for example: beam new my-app');
  }
  const folder = path.resolve(name);
  if (fs.existsSync(folder)) throw new Error(`${folder} already exists.`);

  say();
  say(`Making ${bold(name)}...`);
  const template = ['--template', `blank-typescript@sdk-${phoneApp.sdk}`, '--no-install'];
  if (await isInstalled('pnpm')) {
    await runHere('pnpm', ['create', 'expo', name, ...template], process.cwd());
    // pnpm never runs a library's install script by itself, but it also stops at the first one.
    fs.writeFileSync(path.join(folder, 'pnpm-workspace.yaml'), 'strictDepBuilds: false\n');
    await runHere('pnpm', ['install'], folder);
    await runHere('pnpm', ['exec', 'expo', 'install', ...WEB_PACKAGES], folder);
  } else {
    // npm comes with Node.js, so this works on every laptop that has beam.
    await runHere('npx', ['--yes', 'create-expo-app@latest', name, ...template], process.cwd());
    await runHere('npm', ['install'], folder);
    await runHere('npx', ['expo', 'install', ...WEB_PACKAGES], folder);
  }
  say();
  say(`${green('✓')} Ready. Now run:`);
  say();
  say(`  cd ${name}`);
  say('  beam');
  say();
}

async function start(folder: string, options: { port: number; clear: boolean; open: boolean; pin?: boolean }) {
  let project = readProject(folder);
  if (!project.installed) {
    say();
    say('Installing packages first...');
    await runHere(project.packageManager, ['install'], project.root);
    project = readProject(folder);
  }

  const checks = checkVersions(project, phoneApp);
  const address = await findLanAddress();
  if (!address) {
    checks.push({ level: 'warn', title: 'This laptop is not on a network', fix: 'Connect to the same Wi-Fi as the phone, then start again.' });
  }

  const port = await findFreePort(options.port);
  const pagePort = await findFreePort(4646, [port]);
  const url = `http://${address ?? '127.0.0.1'}:${port}`;
  let pin = options.pin === false ? null : (savedPin(project.root) ?? (options.pin ? newPin() : null));
  savePin(project.root, pin);
  const pageUrl = `http://localhost:${pagePort}`;

  let stopping = false;
  const dashboard = new Dashboard(
    {
      name: project.name,
      folder: project.root,
      sdk: project.sdk,
      status: 'starting',
      url,
      link: phoneLink(url, pin),
      webUrl: `http://localhost:${port}`,
      pin,
      web: hasWeb(project) ? 'ready' : 'missing',
      phones: [],
      checks,
    },
    {
      reload: () => tellPhones(port, 'reload'),
      menu: () => tellPhones(port, 'devMenu'),
      addWeb: () => addWeb(),
      pin: (change) => {
        pin = change === 'off' ? null : change === 'new' || !pin ? newPin() : pin;
        savePin(project.root, pin);
        // Turning the PIN on is not meant for the phones already in use. A new PIN is.
        metro.lock(pin, change !== 'new');
        dashboard.update({ pin, link: phoneLink(url, pin) });
      },
    }
  );
  await dashboard.listen(pagePort);

  const metro = startMetro(project, {
    port,
    address: address ?? '127.0.0.1',
    clear: options.clear,
    pin,
    onLine: (line) => {
      const text = plain(line);
      // The advert React prints each time the preview loads.
      if (!text.trim() || text.includes('Download the React DevTools')) return;
      console.log(`  ${dim('|')} ${line}`);
      dashboard.log(text);
    },
  });

  async function addWeb() {
    if (dashboard.state.web !== 'missing') return;
    dashboard.update({ web: 'installing' });
    try {
      const cli = createRequire(path.join(project.root, 'package.json')).resolve('expo/bin/cli');
      await new Promise<void>((resolve, reject) => {
        const child = spawn(process.execPath, [cli, 'install', ...WEB_PACKAGES], { cwd: project.root, stdio: 'inherit' });
        child.once('error', reject);
        child.once('exit', (code) => (code === 0 ? resolve() : reject(new Error('The preview packages could not be installed.'))));
      });
    } finally {
      dashboard.update({ web: hasWeb(project) ? 'ready' : 'missing' });
    }
  }

  let stopAnnouncing: (() => Promise<void>) | undefined;
  let timer: NodeJS.Timeout | undefined;
  const stop = async (code: number) => {
    if (stopping) return;
    stopping = true;
    clearInterval(timer);
    dashboard.update({ status: 'stopped', phones: [] });
    dashboard.close();
    metro.stop();
    // Tells the phones the project is gone. Never let a slow network hold the exit up.
    await Promise.race([stopAnnouncing?.(), new Promise((resolve) => setTimeout(resolve, 1500))]);
    process.exit(code);
  };
  process.on('SIGINT', () => void stop(0));
  process.on('SIGTERM', () => void stop(0));
  void metro.exited.then((code) => stop(code ?? 1));

  await metro.ready;
  dashboard.update({ status: 'running' });
  if (address) {
    stopAnnouncing = announce(describe(project, address, port), (error) => {
      say(yellow(`The phone cannot find this project by itself (${error.message}). Scan the code instead.`));
    });
  }

  say();
  say(`${bold(project.name)} is running`);
  say();
  say(`Phone    ${cyan(url.replace('http://', ''))}`);
  say(`Laptop   ${cyan(pageUrl)}`);
  if (pin) say(`PIN      ${cyan(pin)}`);
  say();
  console.log((await QRCode.toString(phoneLink(url, pin), { type: 'terminal', small: true })).replace(/^/gm, '  '));
  say(dim('Open AppBeam on the phone and tap the project, or scan this code.'));
  if (process.stdin.isTTY) say(dim('r reload   m phone menu   o open page   q quit'));
  say();
  checks.filter((check) => check.level !== 'ok').forEach(printCheck);

  if (options.open) openInBrowser(pageUrl);
  watchKeys({
    r: () => tellPhones(port, 'reload'),
    m: () => tellPhones(port, 'devMenu'),
    o: () => openInBrowser(pageUrl),
    q: () => stop(0),
  });

  // Asks Windows about the firewall after start, it takes a few seconds.
  void checkFirewall().then((check) => {
    if (!check || stopping) return;
    dashboard.update({ checks: [...dashboard.state.checks, check] });
    if (check.level !== 'ok') printCheck(check);
  });

  let moved = false;
  timer = setInterval(async () => {
    const [phones, now] = await Promise.all([connectedPhones(port), findLanAddress()]);
    if (stopping) return;
    if (!moved && address && now && now !== address) {
      moved = true;
      const check: Check = { level: 'warn', title: 'This laptop moved to another network', fix: 'Stop AppBeam and start it again.' };
      dashboard.update({ checks: [...dashboard.state.checks, check] });
      printCheck(check);
    }
    for (const phone of phones) {
      if (!dashboard.state.phones.includes(phone)) say(`${green('●')} ${phone} opened the project`);
    }
    dashboard.update({ phones });
  }, 2000);
}

function watchKeys(keys: Record<string, () => unknown>) {
  if (!process.stdin.isTTY) return;
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.on('data', async (data) => {
    const key = data.toString();
    try {
      await (key === '\u0003' ? keys.q : keys[key])?.();
    } catch (error) {
      say(red((error as Error).message));
    }
  });
}
