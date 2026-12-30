import dgram from 'node:dgram';
import os from 'node:os';
import { encodeAnswer, isAbout, readQuestions, type Service } from './mdns.ts';
import type { Project } from './project.ts';

const GROUP = '224.0.0.251';
const PORT = 5353;
/** Seconds a phone remembers the project if this laptop disappears without saying goodbye. */
const REMEMBER = 120;

export function describe(project: Pick<Project, 'name' | 'sdk'>, address: string, port: number): Service {
  return {
    // Phones list one project per name. Friends can run the same project on two laptops, so the
    // address and port come first, where a long project name cannot push them out.
    name: `${address.replaceAll('.', '-')} ${port} ${project.name.slice(0, 30)}`,
    type: '_appbeam._tcp',
    host: `appbeam-${address.replaceAll('.', '-')}-${port}`,
    address,
    port,
    txt: {
      // The full address, so the phone never has to guess which adapter is the right one.
      url: `http://${address}:${port}`,
      name: project.name,
      sdk: String(project.sdk ?? ''),
      laptop: os.hostname(),
    },
  };
}

/**
 * Announces the project on the Wi-Fi so it shows up in the phone app by itself.
 * Answers phones that ask, and also repeats itself every few seconds: other
 * programs on Windows share this port, so a question can end up with them.
 */
export function announce(service: Service, onProblem: (error: Error) => void): () => Promise<void> {
  const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  let lastSent = 0;
  let timer: NodeJS.Timeout | undefined;
  let open = false;

  const send = (message: Buffer, port = PORT, address = GROUP) =>
    new Promise<void>((resolve) => {
      if (!open) return resolve();
      // Fails while the Wi-Fi is off. The next repeat works again once it is back.
      socket.send(message, port, address, () => resolve());
    });

  const tellEveryone = () => {
    lastSent = Date.now();
    return send(encodeAnswer(service, REMEMBER));
  };

  socket.on('message', (message, from) => {
    const { id, questions, end } = readQuestions(message);
    const mine = questions.filter((question) => isAbout(service, question));
    if (!mine.length) return;
    if (from.port !== PORT) {
      // A simple program that expects an ordinary DNS reply, with its question repeated.
      if (questions.length === 1) void send(encodeAnswer(service, 10, { id, question: message.subarray(12, end) }), from.port, from.address);
      return;
    }
    if (mine.some((question) => question.wantsDirectReply)) void send(encodeAnswer(service, REMEMBER), from.port, from.address);
    // The standard asks for at least a second between messages to everyone.
    if (Date.now() - lastSent > 1000) void tellEveryone();
  });

  socket.on('error', (error) => {
    open = false;
    clearInterval(timer);
    onProblem(error);
  });

  socket.bind(PORT, () => {
    try {
      socket.addMembership(GROUP, service.address);
      socket.setMulticastInterface(service.address);
      socket.setMulticastTTL(255);
    } catch (error) {
      onProblem(error as Error);
      socket.close();
      return;
    }
    open = true;
    void tellEveryone();
    timer = setInterval(tellEveryone, 5000);
  });

  return async () => {
    clearInterval(timer);
    if (!open) return;
    await send(encodeAnswer(service, 0));
    open = false;
    socket.close();
  };
}
