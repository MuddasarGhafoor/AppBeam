/**
 * The small part of mDNS (RFC 6762) and DNS-SD (RFC 6763) that is needed to
 * announce one service. Phones have the other half built in.
 */
export const TYPE = { A: 1, PTR: 12, TXT: 16, SRV: 33, ANY: 255 } as const;
const CLASS_IN = 1;
/** On an answer: replaces older copies. On a question: "reply straight to me". */
const TOP_BIT = 0x8000;

export type Service = {
  /** Shown to people. Unique on the network. */
  name: string;
  /** For example "_appbeam._tcp". */
  type: string;
  host: string;
  address: string;
  port: number;
  txt: Record<string, string>;
};

export type Question = { name: string; type: number; wantsDirectReply: boolean };

/** Cuts text to a number of bytes without breaking a letter in half. */
export function cutBytes(text: string, max: number): string {
  let result = '';
  let size = 0;
  for (const letter of text) {
    size += Buffer.byteLength(letter);
    if (size > max) break;
    result += letter;
  }
  return result;
}

const label = (text: string) => {
  const bytes = Buffer.from(cutBytes(text, 63));
  return Buffer.concat([Buffer.from([bytes.length]), bytes]);
};
const encodeName = (labels: string[]) => Buffer.concat([...labels.map(label), Buffer.from([0])]);
const uint16 = (...values: number[]) => {
  const buffer = Buffer.alloc(values.length * 2);
  values.forEach((value, i) => buffer.writeUInt16BE(value, i * 2));
  return buffer;
};

function names(service: Service) {
  const type = [...service.type.split('.'), 'local'];
  // The name is one label, so dots in "My App 2.0" stay part of it.
  return { type, instance: [cutBytes(service.name, 63), ...type], host: [service.host, 'local'] };
}

/** One message with everything a phone needs, so it never has to ask twice. A `ttl` of 0 means goodbye. */
export function encodeAnswer(service: Service, ttl: number, asked?: { id: number; question: Buffer }): Buffer {
  const { type, instance, host } = names(service);
  const record = (name: string[], kind: number, unique: boolean, data: Buffer) => {
    const time = Buffer.alloc(4);
    time.writeUInt32BE(ttl);
    return Buffer.concat([
      encodeName(name),
      uint16(kind, CLASS_IN | (unique && !asked ? TOP_BIT : 0)),
      time,
      uint16(data.length),
      data,
    ]);
  };
  const txt = Object.entries(service.txt).map(([key, value]) => {
    const bytes = Buffer.from(cutBytes(`${key}=${value}`, 255));
    return Buffer.concat([Buffer.from([bytes.length]), bytes]);
  });
  const records = [
    record(type, TYPE.PTR, false, encodeName(instance)),
    record(instance, TYPE.SRV, true, Buffer.concat([uint16(0, 0, service.port), encodeName(host)])),
    record(instance, TYPE.TXT, true, txt.length ? Buffer.concat(txt) : Buffer.from([0])),
    record(host, TYPE.A, true, Buffer.from(service.address.split('.').map(Number))),
  ];
  const header = uint16(asked?.id ?? 0, 0x8400, asked ? 1 : 0, records.length, 0, 0);
  return Buffer.concat([header, ...(asked ? [asked.question] : []), ...records]);
}

function readName(message: Buffer, start: number): { name: string; next: number } {
  const labels: string[] = [];
  let at = start;
  let next = -1;
  // Names can point back to earlier ones. The limit stops a message that points in circles.
  for (let steps = 0; steps < 128; steps++) {
    const length = message.readUInt8(at);
    if (length === 0) return { name: labels.join('.').toLowerCase(), next: next < 0 ? at + 1 : next };
    if ((length & 0xc0) === 0xc0) {
      if (next < 0) next = at + 2;
      at = message.readUInt16BE(at) & 0x3fff;
    } else {
      labels.push(message.toString('utf8', at + 1, at + 1 + length));
      at += 1 + length;
    }
  }
  throw new RangeError('Name does not end');
}

/** The questions in a message, or none when it is an answer or not readable. */
export function readQuestions(message: Buffer): { id: number; questions: Question[]; end: number } {
  const none = { id: 0, questions: [], end: 0 };
  try {
    if (message.readUInt16BE(2) & 0x8000) return none;
    const questions: Question[] = [];
    let at = 12;
    for (let left = message.readUInt16BE(4); left > 0; left--) {
      const { name, next } = readName(message, at);
      const kind = message.readUInt16BE(next + 2);
      questions.push({ name, type: message.readUInt16BE(next), wantsDirectReply: Boolean(kind & TOP_BIT) });
      at = next + 4;
    }
    return { id: message.readUInt16BE(0), questions, end: at };
  } catch (error) {
    // Anyone on the Wi-Fi can send anything here.
    if (error instanceof RangeError) return none;
    throw error;
  }
}

export function isAbout(service: Service, question: Question): boolean {
  const { type, instance, host } = names(service);
  const matches = (labels: string[], ...types: number[]) =>
    question.name === labels.join('.').toLowerCase() && [...types, TYPE.ANY].includes(question.type as never);
  return matches(type, TYPE.PTR) || matches(instance, TYPE.SRV, TYPE.TXT) || matches(host, TYPE.A);
}
