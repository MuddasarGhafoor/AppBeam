import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Lock } from '../src/lock.ts';

const mine = '192.168.1.30';
const other = '192.168.1.31';

test('without a PIN everyone gets in', () => {
  assert.equal(new Lock().ask(other, '/'), 'open');
});

test('the right PIN lets one phone in, for every later request', () => {
  const lock = new Lock();
  lock.set('4821');
  assert.equal(lock.ask(mine, '/'), 'locked');
  assert.equal(lock.ask(mine, '/status'), 'open');
  assert.equal(lock.ask(mine, '/?pin=1111'), 'wrong');
  assert.equal(lock.ask(mine, '/index.bundle'), 'locked');
  assert.equal(lock.ask(mine, '/?platform=android&pin=4821'), 'open');
  assert.equal(lock.ask(mine, '/index.bundle?platform=android'), 'open');
  assert.equal(lock.ask(other, '/index.bundle?platform=android'), 'locked');
});

test('nobody can try all PINs', () => {
  const lock = new Lock();
  lock.set('4821');
  for (let i = 0; i < 5; i++) assert.equal(lock.ask(other, `/?pin=000${i}`, 1000), 'wrong');
  assert.equal(lock.ask(other, '/?pin=4821', 2000), 'wait');
  assert.equal(lock.ask(mine, '/?pin=4821', 2000), 'open');
  assert.equal(lock.ask(other, '/?pin=4821', 62_000), 'open');
  // Many devices together are stopped as well.
  lock.set('4821');
  for (let i = 0; i < 20; i++) lock.ask(`10.0.0.${i}`, '/?pin=0000', 1000);
  assert.equal(lock.ask('10.0.0.99', '/?pin=4821', 1000), 'wait');
});

test('a new PIN locks everyone out, except the phones that may stay', () => {
  const lock = new Lock();
  lock.set('1111', [mine]);
  assert.equal(lock.ask(mine, '/'), 'open');
  assert.equal(lock.ask(other, '/'), 'locked');
  lock.set('2222');
  assert.equal(lock.ask(mine, '/'), 'locked');
  lock.set(null);
  assert.equal(lock.ask(other, '/'), 'open');
});
