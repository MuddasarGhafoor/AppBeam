import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import QRCode from 'qrcode';
import { fingerprint, getKey, KEY_ALIAS, KEY_SECRET } from './key.ts';
import { openInBrowser } from './open.ts';
import { readJson, readProject, type Project } from './project.ts';
import { bold, cyan, dim, green, red, say, yellow } from './ui.ts';

const run = promisify(execFile);
const BRANCH = 'appbeam-build';
const RECIPE = '.github/workflows/appbeam-android.yml';

type Repo = { top: string; owner: string; name: string; commit: string };

export type Recipe = {
  folder: string;
  file: string;
  tag: string;
  title: string;
  commit: string;
  install: string[];
  /** Names of settings the app needs that are not in the repository. */
  settings: string[];
  setsVersionCode: boolean;
};

/** Fills in the steps GitHub follows. Everything put into it is checked by the callers. */
export function writeRecipe(recipe: Recipe): string {
  const values: Record<string, string> = {
    folder: JSON.stringify(recipe.folder),
    file: recipe.file,
    tag: recipe.tag,
    title: recipe.title,
    commit: recipe.commit,
    alias: KEY_ALIAS,
    install: recipe.install.join('\n          '),
    settings: recipe.settings.map((name) => `${name}: \${{ vars.${name} }}`).join('\n      '),
    names: recipe.settings.join(' '),
    // Android refuses an update with a lower number, so without one of its own the app counts builds.
    versionCode: recipe.setsVersionCode ? '' : 'sed -i "s/versionCode [0-9]*/versionCode $GITHUB_RUN_NUMBER/" android/app/build.gradle',
  };
  return fs
    .readFileSync(new URL('./android-app.yml', import.meta.url), 'utf8')
    // Git on Windows may have changed the line endings, and the steps run on Linux.
    .replaceAll('\r\n', '\n')
    .replace(/working-directory: \{\{folder\}\}\/android/, () => `working-directory: ${JSON.stringify(`${recipe.folder}/android`)}`)
    .replace(/(?<!\$)\{\{(\w+)\}\}/g, (_, name: string) => values[name])
    .replace(/^ +\n/gm, '');
}

/** The GitHub repository behind an address of "git remote". */
export function readRemote(url: string): { owner: string; name: string } | null {
  const match = /github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(url.trim());
  return match && { owner: match[1], name: match[2] };
}

/** Names of the public settings in the text of a .env file. */
export const readSettings = (text: string): string[] =>
  [...text.matchAll(/^\s*(?:export\s+)?(EXPO_PUBLIC_\w+)\s*=/gm)].map((match) => match[1]);

export async function installSteps(project: Project): Promise<string[]> {
  const { packageManager: tool, root } = project;
  if (tool === 'npm') return ['npm ci'];
  // The same version as on this laptop, so the lockfile means the same.
  const { stdout } = await run(`${tool} --version`, { cwd: root, shell: true, windowsHide: true });
  const version = stdout.trim();
  if (!/^\d+\.\d+\.\d+[\w.-]*$/.test(version)) throw new Error(`Could not read the version of ${tool}.`);
  if (tool === 'yarn' && !version.startsWith('1.')) return ['corepack enable', 'yarn install --immutable'];
  return [`npm install --global ${tool}@${version}`, `${tool} install --frozen-lockfile`];
}

const git = async (cwd: string, args: string[], env?: Record<string, string>) =>
  (await run('git', args, { cwd, env: { ...process.env, ...env }, maxBuffer: 1 << 26, windowsHide: true })).stdout.trim();

async function findRepo(folder: string): Promise<Repo> {
  const how = 'Make a repository on github.com and push the project to it. GitHub is where the app is built.';
  const top = await git(folder, ['rev-parse', '--show-toplevel']).catch(() => {
    throw new Error(`This project is not on GitHub yet.\n  ${how}`);
  });
  const remote = readRemote(await git(folder, ['remote', 'get-url', 'origin']).catch(() => ''));
  if (!remote) throw new Error(`This project's repository is not on GitHub.\n  ${how}`);
  const commit = await git(folder, ['rev-parse', 'HEAD']).catch(() => {
    throw new Error('Commit the project first, then run this again.');
  });
  return { top, ...remote, commit };
}

/** Puts the recipe on top of the last commit, on a branch of its own. The person's branches and files stay as they are. */
export async function makeBuildCommit(repo: Pick<Repo, 'top' | 'commit'>, recipe: string): Promise<string> {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'appbeam-'));
  try {
    const file = path.join(folder, 'recipe.yml');
    fs.writeFileSync(file, recipe);
    const env = { GIT_INDEX_FILE: path.join(folder, 'index') };
    const blob = await git(repo.top, ['hash-object', '-w', '--no-filters', file]);
    await git(repo.top, ['read-tree', repo.commit], env);
    await git(repo.top, ['update-index', '--add', '--cacheinfo', `100644,${blob},${RECIPE}`], env);
    const tree = await git(repo.top, ['write-tree'], env);
    return await git(repo.top, ['commit-tree', tree, '-p', repo.commit, '-m', 'Build the Android app']);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

async function ask(question: string): Promise<string> {
  if (!process.stdin.isTTY) throw new Error('This needs an answer from you. Run it in a terminal.');
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await lines.question(`  ${question} `)).trim();
  } finally {
    lines.close();
  }
}

/** The app's name for Android, like com.example.shop. Suggests one and writes it down when there is none. */
async function getPackage(project: Project, owner: string): Promise<string> {
  if (project.android.package) return project.android.package;
  const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(?=\d)/, 'app') || 'app';
  const suggestion = `com.${letters(owner)}.${letters(project.slug)}`;
  const file = path.join(project.root, 'app.json');
  const fix = `In the app's settings, under "android", add: "package": "${suggestion}"`;
  const hasCode = ['app.config.ts', 'app.config.js', 'app.config.mjs', 'app.config.cjs'].some((name) => fs.existsSync(path.join(project.root, name)));
  if (hasCode || !fs.existsSync(file)) throw new Error(`Android needs a name for this app that never changes.\n  ${fix}`);

  say('Android needs a name for this app that never changes. Nobody sees it.');
  const answer = (await ask(`Name ${dim(`(Enter for ${suggestion})`)}:`)) || suggestion;
  if (!/^[a-zA-Z]\w*(\.[a-zA-Z]\w*)+$/.test(answer)) throw new Error('It has to look like com.example.shop: letters and dots.');
  const json = readJson(file);
  const settings = json.expo ?? json;
  settings.android = { ...settings.android, package: answer };
  fs.writeFileSync(file, JSON.stringify(json, null, 2) + '\n');
  throw new Error(`Saved ${answer} in app.json. Commit and push that change, then run this again.`);
}

async function copyText(text: string): Promise<boolean> {
  const [command, args]: [string, string[]] =
    process.platform === 'win32' ? ['clip', []] : process.platform === 'darwin' ? ['pbcopy', []] : ['xclip', ['-selection', 'clipboard']];
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true });
    child.once('error', () => resolve(false));
    child.once('exit', (code) => resolve(code === 0));
    child.stdin.on('error', () => {});
    child.stdin.end(text);
  });
}

async function giveKeyToGitHub(repo: Repo, key: { text: string; file: string }) {
  const page = `https://github.com/${repo.owner}/${repo.name}/settings/secrets/actions/new`;
  say('GitHub needs this key to sign the app. You only do this once:');
  say();
  say(`1. Name      ${cyan(KEY_SECRET)}`);
  say('2. Secret    paste, the key will be on your clipboard');
  say('3. Click     Add secret');
  say();
  await ask('Press Enter to copy the key and open the page.');
  if (!(await copyText(key.text))) say(yellow(`Could not copy it. Copy the text in ${key.file} yourself.`));
  openInBrowser(page);
  say(dim(page));
  say();
}

function sayKey(name: string, key: { file: string; isNew: boolean }) {
  say(`${green('✓')} ${key.isNew ? 'Made a signing key for' : 'Found the signing key of'} ${name}`);
  say(`  ${dim(key.file)}`);
  if (key.isNew) say(`  ${yellow('Keep a copy of this file somewhere safe. Without it the app can never be updated.')}`);
  say();
}

/** beam key: makes the project's signing key, or gives the same one again. */
export async function showKey(folder: string) {
  const project = readProject(folder);
  const repo = await findRepo(project.root);
  say();
  const key = getKey(await getPackage(project, repo.owner), project.name);
  sayKey(project.name, key);
  say('For Google Maps and Google sign-in:');
  say(`  SHA-1  ${dim(fingerprint(key.text))}`);
  say();
  await giveKeyToGitHub(repo, key);
}

/** beam build: GitHub turns the last commit into an app file and puts it on the Releases page. */
export async function build(folder: string) {
  const project = readProject(folder);
  if (!project.installed) throw new Error(`Install the project's packages first: ${project.packageManager} install`);
  if (!/^[\w.+-]+$/.test(project.version)) throw new Error(`The version "${project.version}" in the app's settings needs to look like 1.0.0.`);
  const repo = await findRepo(project.root);
  say();
  const androidPackage = await getPackage(project, repo.owner);

  const changes = await git(project.root, ['status', '--porcelain', '--', '.']);
  if (changes) {
    say(yellow('Some changes are not committed yet. The app is built from the last commit, without them.'));
    if (!/^y/i.test(await ask('Build anyway? (y/N)'))) return;
    say();
  }

  const key = getKey(androidPackage, project.name);
  if (key.isNew) {
    sayKey(project.name, key);
    await giveKeyToGitHub(repo, key);
    await ask('Press Enter when the key is saved on GitHub.');
    say();
  }

  // Settings in files that Git ignores never reach GitHub, so the app would be built without them.
  const settings = new Set<string>();
  for (const name of ['.env', '.env.production', '.env.local', '.env.production.local']) {
    const file = path.join(project.root, name);
    if (!fs.existsSync(file) || (await git(project.root, ['ls-files', '--', name]))) continue;
    for (const setting of readSettings(fs.readFileSync(file, 'utf8'))) settings.add(setting);
  }
  const page = `https://github.com/${repo.owner}/${repo.name}`;
  if (settings.size) {
    say(`These settings are only in a file on this laptop: ${[...settings].join(', ')}`);
    say(`Add them once, with their values: ${cyan(`${page}/settings/variables/actions`)}`);
    say();
  }

  const file = project.slug.replace(/[^\w.-]/g, '-');
  const tag = `android-${project.version}`;
  const recipe = writeRecipe({
    folder: path.relative(fs.realpathSync(repo.top), fs.realpathSync(project.root)).replaceAll('\\', '/') || '.',
    file,
    tag,
    title: `${project.name.replace(/[^\p{L}\p{N} ._-]/gu, '')} ${project.version}`,
    commit: repo.commit,
    install: await installSteps(project),
    settings: [...settings],
    setsVersionCode: project.android.versionCode !== undefined,
  });
  const commit = await makeBuildCommit(repo, recipe);
  say(`Sending ${bold(project.name)} ${project.version} to GitHub...`);
  await new Promise<void>((resolve, reject) => {
    const child = spawn('git', ['push', '--quiet', 'origin', `+${commit}:refs/heads/${BRANCH}`], { cwd: repo.top, stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', (code) => (code === 0 ? resolve() : reject(new Error('Git could not send the project. The lines above say why.'))));
  });

  say(`${green('✓')} GitHub is building it now. This takes about 20 minutes.`);
  say(`  ${cyan(`${page}/actions`)}`);
  say(dim('You can close this window, the build goes on without it.'));
  say();
  await waitForBuild(repo, commit, `${page}/releases/download/${tag}/${file}.apk`);
}

async function waitForBuild(repo: Repo, commit: string, download: string) {
  const api = `https://api.github.com/repos/${repo.owner}/${repo.name}`;
  // GitHub answers 60 questions an hour without an account.
  const get = async (url: string) => {
    const response = await fetch(url, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20_000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(String(response.status));
    return response.json() as Promise<any>;
  };

  for (let minute = 0; minute < 95; minute++) {
    await sleep(60_000);
    let runs: any;
    try {
      runs = await get(`${api}/actions/runs?head_sha=${commit}`);
    } catch {
      continue; // The internet comes and goes.
    }
    if (!runs) {
      say('The repository is private, so the result is only on the page above.');
      say('The app will be under Releases. The phone needs to be signed in to GitHub to download it.');
      return;
    }
    const latest = runs.workflow_runs.find((one: any) => one.path?.startsWith(RECIPE));
    if (latest?.status !== 'completed') continue;
    if (latest.conclusion === 'success') {
      say(`${green('✓')} Your app is ready. Scan this with the phone's camera to download it:`);
      say();
      console.log((await QRCode.toString(download, { type: 'terminal', small: true })).replace(/^/gm, '  '));
      say(cyan(download));
      say();
      return;
    }
    say(red(`✗ The build stopped (${latest.conclusion}).`));
    const jobs = await get(latest.jobs_url).catch(() => null);
    for (const job of jobs?.jobs ?? []) {
      const notes = await get(`${api}/check-runs/${job.id}/annotations`).catch(() => null);
      for (const one of notes ?? []) {
        if (one.annotation_level === 'failure') say(`${one.title ? `${one.title}: ` : ''}${one.message.replaceAll('\n', '\n  ')}`);
      }
    }
    say(cyan(latest.html_url));
    say();
    process.exitCode = 1;
    return;
  }
}
