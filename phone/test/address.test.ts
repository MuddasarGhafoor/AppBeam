import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openLink, readAddress } from '../src/address.ts';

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

test('refuses things that are not a project', () => {
  for (const text of ['', 'hello', 'WIFI:S:Home;T:WPA;P:secret;;', '999.1.1.1', '10.0.0.1:99999', 'mailto:a@b.c', 'appbeam://?url=%E0%A4%A']) {
    assert.equal(readAddress(text), null, text);
  }
});
