import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { checkVersions, hasNativeCode, missingLibraries, readFirewall, sameNative } from '../src/checks.ts';
import { readProject, type Project } from '../src/project.ts';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'appbeam-test-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));

function add(name: string, version: string, files: Record<string, string> = {}) {
  const dir = path.join(root, 'node_modules', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name, version }));
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
  return dir;
}

const project = (dependencies: string[], sdk = 58): Project => ({
  root, name: 'x', slug: 'x', version: '1.0.0', android: {}, sdk, installed: true, packageManager: 'pnpm', plugins: [],
  dependencies: Object.fromEntries(dependencies.map((name) => [name, '*'])),
});
const phone = { version: '0.1.4', sdk: 58, packages: { 'react-native': '0.88.2', 'expo-camera': '58.0.15' } };

test('patch versions share native code, minor versions do not', () => {
  assert.equal(sameNative('4.7.1', '4.7.9'), true);
  assert.equal(sameNative('4.7.1', '4.8.0'), false);
  assert.equal(sameNative('0.88.2', '0.89.1'), false);
});

test('finds native code in Expo modules and React Native libraries', () => {
  assert.equal(hasNativeCode(add('js-only', '1.0.0')), false);
  assert.equal(hasNativeCode(add('gradle', '1.0.0', { 'android/build.gradle': '' })), true);
  assert.equal(hasNativeCode(add('only-cpp', '1.0.0', { 'android/CMakeLists.txt': '' })), true);
  assert.equal(hasNativeCode(add('module', '1.0.0', { 'expo-module.config.json': '{"platforms":["android"]}' })), true);
  assert.equal(hasNativeCode(add('ios-only', '1.0.0', { 'expo-module.config.json': '{"platforms":["apple"],"android":{}}' })), false);
});

test('a matching project has one green check', () => {
  add('react-native', '0.88.5');
  add('expo-camera', '58.0.20');
  assert.deepEqual(checkVersions(project(['expo-camera', 'js-only']), phone).map((c) => c.level), ['ok']);
});

test('warns about libraries that are missing or different', () => {
  add('expo-camera', '58.1.0');
  const titles = checkVersions(project(['expo-camera', 'gradle', 'js-only']), phone).map((c) => c.title).join('\n');
  assert.match(titles, /Different version.*expo-camera \(project 58\.1\.0, phone app 58\.0\.15\)/);
  assert.match(titles, /Not built into the phone app: gradle$/m);
});

test('lists missing libraries with the version the project uses', () => {
  assert.deepEqual(missingLibraries(project(['expo-camera', 'gradle', 'js-only', 'not-installed']), phone), [{ name: 'gradle', version: '1.0.0' }]);
});

test('names the library in the phone app that does the same job', () => {
  add('react-native-argon2', '2.0.1', { 'android/build.gradle': '' });
  const checks = checkVersions(project(['react-native-argon2']), phone);
  assert.deepEqual(checks.map((c) => c.title), [
    'react-native-argon2 is not in the phone app, but react-native-quick-crypto does the same job',
  ]);
  assert.match(checks[0].fix!, /pnpm exec expo install react-native-quick-crypto$/);
});

test('another Expo version stops the check with the right advice', () => {
  const older = checkVersions(project([], 57), phone);
  assert.equal(older[0].level, 'stop');
  assert.match(older[0].fix!, /expo@\^58/);
  assert.match(checkVersions(project([], 59), phone)[0].fix!, /Rebuild the phone app/);
});

test('reads the firewall for the network in use', () => {
  const rule = (action: string, profile: string) => ({ action, profile });
  assert.equal(readFirewall({ profile: 'Public', rules: [rule('Allow', 'Public')] }).level, 'ok');
  assert.equal(readFirewall({ profile: 'Private', rules: [rule('Allow', 'Domain, Private')] }).level, 'ok');
  assert.equal(readFirewall({ profile: 'Public', rules: [rule('Allow', 'Private')] }).level, 'warn');
  assert.equal(readFirewall({ profile: 'Public', rules: [rule('Allow', 'Any'), rule('Block', 'Public')] }).level, 'warn');
  assert.equal(readFirewall({ profile: 'DomainAuthenticated', rules: [rule('Allow', 'Domain')] }).level, 'ok');
});

test('explains folders that are not mobile projects', () => {
  const dir = path.join(root, 'other');
  fs.mkdirSync(dir);
  assert.throws(() => readProject(dir), /There is no project/);
  fs.writeFileSync(path.join(dir, 'package.json'), '{"dependencies":{"next":"16"}}');
  assert.throws(() => readProject(dir), /Next\.js project/);
});
