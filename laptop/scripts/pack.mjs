// Makes laptop/out/beam.tgz, the file people install beam from.
// Node only runs TypeScript outside node_modules, so the installed package holds plain JavaScript.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const laptop = fileURLToPath(new URL('..', import.meta.url));
const out = path.join(laptop, 'out');
const folder = path.join(out, 'package');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(folder, 'bin'), { recursive: true });

const run = (command, args, cwd) => execFileSync([command, ...args].join(' '), { cwd, shell: true, stdio: 'inherit' });
const settings = {
  extends: '../tsconfig.json',
  compilerOptions: { noEmit: false, rewriteRelativeImportExtensions: true, rootDir: '../src', outDir: 'package/src' },
  include: ['../src'],
};
fs.writeFileSync(path.join(out, 'tsconfig.json'), JSON.stringify(settings));
run('pnpm', ['exec', 'tsc', '--project', 'out'], laptop);

for (const name of fs.readdirSync(path.join(laptop, 'src'))) {
  if (!name.endsWith('.ts')) fs.copyFileSync(path.join(laptop, 'src', name), path.join(folder, 'src', name));
}
const start = fs.readFileSync(path.join(laptop, 'bin/beam.js'), 'utf8').replace('../src/cli.ts', '../src/cli.js');
fs.writeFileSync(path.join(folder, 'bin/beam.js'), start);
for (const name of ['README.md', 'LICENSE']) fs.copyFileSync(path.join(laptop, '..', name), path.join(folder, name));

const { private: _, scripts, devDependencies, packageManager, ...rest } = JSON.parse(fs.readFileSync(path.join(laptop, 'package.json'), 'utf8'));
fs.writeFileSync(path.join(folder, 'package.json'), JSON.stringify({ ...rest, license: 'MIT', files: ['bin', 'src'] }, null, 2) + '\n');

run('npm', ['pack', '--silent', '--pack-destination', '..'], folder);
fs.renameSync(path.join(out, `${rest.name}-${rest.version}.tgz`), path.join(out, 'beam.tgz'));
