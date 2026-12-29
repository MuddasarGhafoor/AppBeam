import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isSafe, nextVersion, pluginsFor, withoutSecrets } from '../src/add.ts';

test('only lets normal package names and versions into a command', () => {
  for (const [name, version] of [['react-native-maps', '1.29.11'], ['@stripe/stripe-react-native', '0.81.0'], ['a_b.c', '2.0.0-beta.1+5']]) {
    assert.equal(isSafe({ name, version }), true, name);
  }
  for (const [name, version] of [['a & calc', '1.0.0'], ['a', '1.0.0 && calc'], ['a', 'latest'], ['--global', '1.0.0'], ['../a', '1.0.0'], ['a', '1.0.0|x'], ['%PATH%', '1.0.0'], ['a', undefined as never]]) {
    assert.equal(isSafe({ name, version }), false, `${name} ${version}`);
  }
});

test('raises the version once until it is committed', () => {
  assert.equal(nextVersion('0.1.4', '0.1.4'), '0.1.5');
  assert.equal(nextVersion('0.1.5', '0.1.4'), '0.1.5');
  assert.equal(nextVersion('0.1.9', '0.1.9'), '0.1.10');
  assert.equal(nextVersion('0.1.4', null), '0.1.5');
});

test("takes the project's settings for the new libraries only", () => {
  const written = (() => {}) as never;
  assert.deepEqual(
    pluginsFor(['new', '@a/b'], ['other', ['new', { x: 1 }], '@a/b/plugin', 'newer', written, 'camera'], ['camera']),
    [['new', { x: 1 }], '@a/b/plugin']
  );
  assert.deepEqual(pluginsFor(['camera'], [['camera', { x: 1 }]], ['camera']), []);
});

test('keeps keys and passwords out of the copied settings', () => {
  const dropped: string[] = [];
  const settings = [['maps', { androidGoogleMapsApiKey: 'a', look: { dark: true, accessToken: 'b' }, list: [{ password: 'c', size: 2 }] }]];
  assert.deepEqual(withoutSecrets(settings, dropped), [['maps', { look: { dark: true }, list: [{ size: 2 }] }]]);
  assert.deepEqual(dropped, ['androidGoogleMapsApiKey', 'accessToken', 'password']);
});
