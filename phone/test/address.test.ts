import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openLink, readAddress, readPin } from '../src/address.ts';

test('reads every kind of code and address', () => {
  const home = 'http://192.168.1.20:8081';
  assert.equal(readAddress(openLink(home)), home);
  assert.equal(readAddress(`appbeam://?__expo_url=${encodeURIComponent(home)}`), home);
  assert.equal(readAddress(`exp+shop://expo-development-client/?disableFab=1&url=${encodeURIComponent(home)}`), home);
  assert.equal(readAddress('exp://192.168.1.20:8081'), home);
  assert.equal(readAddress('http://192.168.1.20:8081/'), home);
  assert.equal(readAddress(' 192.168.1.20 '), home);
  assert.equal(readAddress('192.168.1.20:8082'), 'http://192.168.1.20:8082');
  assert.equal(readAddress('my-laptop.local:8081'), 'http://my-laptop.local:8081');
  assert.equal(readAddress('https://abc.exp.direct'), 'https://abc.exp.direct');
  assert.equal(readAddress('exps://abc.exp.direct'), 'https://abc.exp.direct');
});

test('reads the PIN from a code, and only from there', () => {
  const locked = openLink('http://192.168.1.20:8081/?pin=0482');
  assert.equal(readAddress(locked), 'http://192.168.1.20:8081');
  assert.equal(readPin(locked), '0482');
  assert.equal(readPin(openLink('http://192.168.1.20:8081')), null);
  assert.equal(readPin('http://192.168.1.20:8081/?pin=12'), null);
  assert.equal(readPin('appbeam://?url=%E0%A4%A'), null);
});

test('refuses things that are not a project', () => {
  for (const text of ['', 'hello', 'WIFI:S:Home;T:WPA;P:secret;;', '999.1.1.1', '10.0.0.1:99999', 'mailto:a@b.c', 'appbeam://?url=%E0%A4%A']) {
    assert.equal(readAddress(text), null, text);
  }
});
