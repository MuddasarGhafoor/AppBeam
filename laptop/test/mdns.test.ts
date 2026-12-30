import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describe } from '../src/announce.ts';
import { cutBytes, encodeAnswer, isAbout, readQuestions, TYPE } from '../src/mdns.ts';

const service = describe({ name: 'My App 2.0', sdk: 58 }, '192.168.1.20', 8081);
const label = (text: string) => Buffer.concat([Buffer.from([Buffer.byteLength(text)]), Buffer.from(text)]);

/** What a phone sends: header, then the question "who offers _appbeam._tcp.local?" */
function ask(names: string[], type: number, kind = 1) {
  const end = Buffer.alloc(4);
  end.writeUInt16BE(type, 0);
  end.writeUInt16BE(kind, 2);
  return Buffer.concat([Buffer.from([0, 7, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), ...names.map(label), Buffer.from([0]), end]);
}

test('reads a question from a phone', () => {
  const { id, questions } = readQuestions(ask(['_APPBEAM', '_tcp', 'local'], TYPE.PTR, 0x8001));
  assert.equal(id, 7);
  assert.deepEqual(questions, [{ name: '_appbeam._tcp.local', type: TYPE.PTR, wantsDirectReply: true }]);
  assert.equal(isAbout(service, questions[0]), true);
});

test('answers follow-up questions and ignores other services', () => {
  const about = (names: string[], type: number) => isAbout(service, readQuestions(ask(names, type)).questions[0]);
  assert.equal(about(['192-168-1-20 8081 My App 2.0', '_appbeam', '_tcp', 'local'], TYPE.SRV), true);
  assert.equal(about(['192-168-1-20 8081 My App 2.0', '_appbeam', '_tcp', 'local'], TYPE.TXT), true);
  assert.equal(about(['appbeam-192-168-1-20-8081', 'local'], TYPE.A), true);
  assert.equal(about(['_appbeam', '_tcp', 'local'], TYPE.A), false);
  assert.equal(about(['_googlecast', '_tcp', 'local'], TYPE.PTR), false);
});

test('the answer has the four records with the right details', () => {
  const answer = encodeAnswer(service, 120);
  assert.equal(answer.readUInt16BE(2), 0x8400);
  assert.equal(answer.readUInt16BE(6), 4);
  assert.ok(answer.includes(label('url=http://192.168.1.20:8081')));
  assert.ok(answer.includes(label('name=My App 2.0')));
  assert.ok(answer.includes(label('192-168-1-20 8081 My App 2.0')), 'dots stay inside one label');
  assert.deepEqual([...answer.subarray(-4)], [192, 168, 1, 20]);
});

test('survives broken messages', () => {
  const loop = Buffer.concat([Buffer.from([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), Buffer.from([0xc0, 12, 0, 12, 0, 1])]);
  for (const message of [Buffer.alloc(0), Buffer.from([1, 2, 3]), loop, ask(['a'], 1).subarray(0, 15), encodeAnswer(service, 1)]) {
    assert.deepEqual(readQuestions(message).questions, []);
  }
});

test('long names are cut between letters', () => {
  assert.equal(cutBytes('دیکھو', 5), 'دی');
  assert.ok(encodeAnswer(describe({ name: '👀'.repeat(60), sdk: 58 }, '1.2.3.4', 1), 1).length < 1400);
});

test('keeps the same project on two laptops, or twice on one, apart', () => {
  const project = { name: '👀'.repeat(60), sdk: 58 };
  const names = [describe(project, '192.168.1.20', 8081), describe(project, '192.168.1.21', 8081), describe(project, '192.168.1.20', 8082)].map(
    // What is sent, cut to the 63 bytes a name can have.
    ({ name }) => Buffer.from(name).subarray(0, 63).toString('latin1')
  );
  assert.equal(new Set(names).size, 3);
});
