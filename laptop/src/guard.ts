// Runs inside Expo's own process, before Expo starts (see metro.ts). Everything a phone asks
// for passes through here, so there is no second port that would go around the PIN.
import http from 'node:http';
import type { Duplex } from 'node:stream';
import { Lock } from './lock.ts';

export type LockMessage = { appbeam: 'lock'; pin: string | null; keepPhones: boolean };

if (process.env.APPBEAM_GUARD && process.send) {
  // Expo starts helper programs that load this file too. They serve nobody.
  delete process.env.APPBEAM_GUARD;
  guard();
}

function guard() {
  const lock = new Lock();
  lock.set(process.env.APPBEAM_PIN || null);
  delete process.env.APPBEAM_PIN;
  /** Open connections of each phone. A phone keeps one as long as the project is on its screen. */
  const connections = new Map<Duplex, string>();

  process.on('message', (message: LockMessage) => {
    if (message?.appbeam !== 'lock') return;
    lock.set(message.pin, message.keepPhones ? connections.values() : []);
    if (message.pin && !message.keepPhones) for (const socket of connections.keys()) socket.destroy();
  });
  // Without the beam command nobody could see or stop this server any more.
  process.on('disconnect', () => process.exit(0));

  const emit = http.Server.prototype.emit;
  http.Server.prototype.emit = function (this: http.Server, event: string, ...args: any[]) {
    if (event !== 'request' && event !== 'upgrade') return emit.apply(this, [event, ...args] as Parameters<typeof emit>);

    const request: http.IncomingMessage = args[0];
    const { remoteAddress = '', localAddress } = request.socket;
    const isThisLaptop = remoteAddress === localAddress || /^(::1|(::ffff:)?127\.)/.test(remoteAddress);
    if (!isThisLaptop) {
      const answer = lock.ask(remoteAddress, request.url ?? '/');
      if (answer !== 'open') {
        refuse(answer, event === 'request' ? args[1] : null, request.socket);
        return true;
      }
      if (event === 'upgrade') {
        connections.set(request.socket, remoteAddress);
        request.socket.once('close', () => connections.delete(request.socket));
      }
    } else if (event === 'request' && request.headers['sec-fetch-dest'] === 'iframe') {
      hideScrollbars(args[1]);
    }
    return emit.apply(this, [event, ...args] as Parameters<typeof emit>);
  } as typeof emit;
}

function refuse(answer: string, response: http.ServerResponse | null, socket: Duplex) {
  if (!response) return void socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
  response.writeHead(401, { 'content-type': 'application/json', connection: 'close' });
  response.end(JSON.stringify({ appbeam: answer }));
}

/** In the preview on the AppBeam page the project scrolls like on a phone, without Windows scrollbars. */
function hideScrollbars(response: http.ServerResponse) {
  const end = response.end;
  response.end = function (this: http.ServerResponse, ...args: any[]) {
    const [page] = args;
    const isPage = !this.headersSent && String(this.getHeader('content-type')).startsWith('text/html');
    if (isPage && (typeof page === 'string' || Buffer.isBuffer(page))) {
      args[0] = page.toString().replace('</head>', '<style>*{scrollbar-width:none}</style></head>');
      this.removeHeader('content-length');
    }
    return end.apply(this, args as Parameters<typeof end>);
  } as typeof end;
}
