import fs from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import type { Check } from './checks.ts';

export type State = {
  name: string;
  folder: string;
  sdk: number | null;
  status: 'starting' | 'running' | 'stopped';
  /** What the phone opens, typed or scanned. */
  url: string;
  link: string;
  webUrl: string;
  /** Phones need this to open the project. Null when nobody is asked. */
  pin: string | null;
  /** Whether the project has what the browser preview needs. */
  web: 'ready' | 'missing' | 'installing';
  phones: string[];
  checks: Check[];
};

export type Actions = {
  reload: () => Promise<void>;
  menu: () => Promise<void>;
  addWeb: () => Promise<void>;
  pin: (change: 'on' | 'off' | 'new') => void;
};

const page = fileURLToPath(new URL('./dashboard.html', import.meta.url));

export class Dashboard {
  state: State;
  private actions: Actions;
  private lines: string[] = [];
  private listeners = new Set<http.ServerResponse>();
  private server: http.Server;

  constructor(state: State, actions: Actions) {
    this.state = state;
    this.actions = actions;
    this.server = http.createServer((req, res) => {
      this.handle(req, res).catch((error) => {
        if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
        res.end(String(error?.message ?? error));
      });
    });
  }

  /** Only this laptop can open the page. The phone talks to Expo, never to this server. */
  listen(port: number): Promise<void> {
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, '127.0.0.1', resolve);
    });
  }

  close() {
    for (const res of this.listeners) res.end();
    this.server.close();
  }

  update(change: Partial<State>) {
    const before = JSON.stringify(this.state);
    this.state = { ...this.state, ...change };
    if (JSON.stringify(this.state) !== before) this.send('state', this.state);
  }

  log(line: string) {
    this.lines.push(line);
    if (this.lines.length > 500) this.lines.shift();
    this.send('log', line);
  }

  private send(event: string, data: unknown) {
    const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of this.listeners) res.write(message);
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse) {
    const { port } = this.server.address() as { port: number };
    const allowed = [`localhost:${port}`, `127.0.0.1:${port}`];
    const { host = '', origin } = req.headers;
    // Keeps other websites open in the browser from reading or controlling this page.
    if (!allowed.includes(host) || (origin && !allowed.includes(origin.replace('http://', '')))) {
      res.writeHead(403).end();
      return;
    }

    const route = `${req.method} ${new URL(req.url ?? '/', 'http://localhost').pathname}`;
    switch (route) {
      case 'GET /':
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(fs.readFileSync(page));
        return;
      case 'GET /qr.svg':
        res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' });
        res.end(await QRCode.toString(this.state.link, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }));
        return;
      case 'GET /events':
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
        res.write(`event: state\ndata: ${JSON.stringify(this.state)}\n\n`);
        for (const line of this.lines) res.write(`event: log\ndata: ${JSON.stringify(line)}\n\n`);
        this.listeners.add(res);
        req.on('close', () => this.listeners.delete(res));
        return;
      case 'POST /reload':
        await this.actions.reload();
        res.writeHead(204).end();
        return;
      case 'POST /menu':
        await this.actions.menu();
        res.writeHead(204).end();
        return;
      case 'POST /pin/on':
      case 'POST /pin/off':
      case 'POST /pin/new':
        this.actions.pin(route.slice('POST /pin/'.length) as 'on' | 'off' | 'new');
        res.writeHead(204).end();
        return;
      case 'POST /web':
        await this.actions.addWeb();
        res.writeHead(204).end();
        return;
      default:
        res.writeHead(404).end();
    }
  }
}
