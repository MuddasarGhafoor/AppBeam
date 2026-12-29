import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findNewVersion, isNewer, type Release } from '../src/release.ts';

const file = (name: string, size: number, state = 'uploaded') => ({ name, size, state, browser_download_url: `https://github.com/x/${name}` });
const release = (assets: Release['assets']): Release => ({ tag_name: 'v0.1.10', assets });
const both = release([file('appbeam-32bit.apk', 74_721_948), file('appbeam.apk', 89_419_352)]);

test('compares versions as numbers', () => {
  assert.equal(isNewer('v0.1.10', '0.1.9'), true);
  assert.equal(isNewer('v0.2.0', '0.1.9'), true);
  assert.equal(isNewer('v1.0.0', '0.9.9'), true);
  assert.equal(isNewer('v0.1.9', '0.1.9'), false);
  assert.equal(isNewer('v0.1.9', '0.1.10'), false);
  assert.equal(isNewer('v0.9.9', '1.0.0'), false);
  assert.equal(isNewer('nightly', '0.1.9'), false);
});

test('offers the download for this kind of phone', () => {
  assert.deepEqual(findNewVersion(both, '0.1.9', ['arm64-v8a', 'armeabi-v7a']), { version: '0.1.10', url: 'https://github.com/x/appbeam.apk', megabytes: 89 });
  assert.equal(findNewVersion(both, '0.1.9', ['armeabi-v7a', 'armeabi'])?.url, 'https://github.com/x/appbeam-32bit.apk');
});

test('offers nothing when this is the latest, or its file is not there yet', () => {
  assert.equal(findNewVersion(both, '0.1.10', ['arm64-v8a']), null);
  assert.equal(findNewVersion(release([]), '0.1.9', ['arm64-v8a']), null);
  assert.equal(findNewVersion(release([file('appbeam.apk', 0, 'starter')]), '0.1.9', ['arm64-v8a']), null);
});
