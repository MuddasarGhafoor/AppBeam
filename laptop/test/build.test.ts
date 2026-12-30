import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import forge from 'node-forge';
import { makeBuildCommit, readRemote, readSettings, writeRecipe, type Recipe } from '../src/build.ts';
import { fingerprint, KEY_ALIAS, makeKey } from '../src/key.ts';

const recipe: Recipe = {
  folder: '.',
  file: 'shop',
  tag: 'android-1.2.0',
  title: 'Shop 1.2.0',
  commit: 'abc123',
  install: ['npm install --global pnpm@12.21.0', 'pnpm install --frozen-lockfile'],
  settings: [],
  setsVersionCode: false,
};

test('finds the repository in every kind of address', () => {
  const expected = { owner: 'some-one', name: 'my.app' };
  assert.deepEqual(readRemote('https://github.com/some-one/my.app.git'), expected);
  assert.deepEqual(readRemote('https://github.com/some-one/my.app'), expected);
  assert.deepEqual(readRemote('git@github.com:some-one/my.app.git\n'), expected);
  assert.equal(readRemote('https://gitlab.com/some-one/my.app.git'), null);
  assert.equal(readRemote(''), null);
});

test('reads only the names of public settings', () => {
  const text = 'SECRET=1\nEXPO_PUBLIC_API=https://x.com?EXPO_PUBLIC_NO=1\n# EXPO_PUBLIC_OLD=2\n export EXPO_PUBLIC_KEY = "3"\n';
  assert.deepEqual(readSettings(text), ['EXPO_PUBLIC_API', 'EXPO_PUBLIC_KEY']);
});

test('the recipe has everything filled in', () => {
  const plain = writeRecipe(recipe);
  assert.doesNotMatch(plain, /(?<!\$)\{\{/);
  assert.match(plain, /npm install --global pnpm@12\.21\.0\n {10}pnpm install --frozen-lockfile/);
  assert.match(plain, /versionCode \$GITHUB_RUN_NUMBER/);
  assert.match(plain, /for name in APPBEAM_KEY ; do/);

  const full = writeRecipe({ ...recipe, folder: 'apps/my shop', settings: ['EXPO_PUBLIC_A', 'EXPO_PUBLIC_B'], setsVersionCode: true });
  assert.match(full, /working-directory: "apps\/my shop"\n/);
  assert.match(full, /working-directory: "apps\/my shop\/android"\n/);
  assert.match(full, /\n {6}EXPO_PUBLIC_A: \$\{\{ vars\.EXPO_PUBLIC_A \}\}\n {6}EXPO_PUBLIC_B: /);
  assert.doesNotMatch(full, /GITHUB_RUN_NUMBER/);
});

test('the build commit leaves the project as it was', async () => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'appbeam-test-'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: top, encoding: 'utf8' }).trim();
  try {
    git('init', '--quiet');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.com');
    fs.writeFileSync(path.join(top, 'a.txt'), 'one\n');
    git('add', '.');
    git('commit', '--quiet', '-m', 'First');
    const first = git('rev-parse', 'HEAD');
    fs.writeFileSync(path.join(top, 'a.txt'), 'two\n');
    fs.writeFileSync(path.join(top, 'b.txt'), 'staged\n');
    git('add', 'b.txt');
    const before = git('status', '--porcelain');

    const commit = await makeBuildCommit({ top, commit: first }, 'name: x\n');
    assert.equal(git('rev-parse', 'HEAD'), first);
    assert.equal(git('rev-parse', `${commit}^`), first);
    assert.equal(git('status', '--porcelain'), before);
    assert.equal(git('diff', '--name-only', first, commit), '.github/workflows/appbeam-android.yml');
    assert.equal(git('show', `${commit}:.github/workflows/appbeam-android.yml`), 'name: x');
    assert.equal(git('show', `${commit}:a.txt`), 'one');
  } finally {
    fs.rmSync(top, { recursive: true, force: true });
  }
});

test('the key opens with its own password and lasts long enough for Google Play', () => {
  const text = makeKey('Café');
  const [password, file] = text.split('.');
  assert.match(password, /^[0-9a-f]{48}$/);
  const read = (secret: string) => forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.decode64(file)), secret);
  assert.throws(() => read('wrong'));
  const { [forge.pki.oids.certBag]: bags = [] } = read(password).getBags({ bagType: forge.pki.oids.certBag });
  assert.equal(bags.length, 1);
  const certificate = bags[0].cert!;
  assert.ok(certificate.verify(certificate));
  assert.match(fingerprint(text), /^([0-9A-F]{2}:){19}[0-9A-F]{2}$/);
  assert.ok(certificate.validity.notAfter > new Date('2033-10-23'));
  assert.deepEqual(bags[0].attributes.friendlyName, [KEY_ALIAS]);
  assert.notEqual(makeKey('Café').split('.')[0], password);
});
