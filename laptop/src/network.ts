import dgram from 'node:dgram';
import net from 'node:net';

/**
 * The address other devices on the same Wi-Fi can reach this laptop at.
 *
 * Asks Windows which adapter it would use to reach the internet, so virtual
 * adapters (WSL, Hyper-V, VPN leftovers) are never picked by mistake. Connecting
 * a UDP socket only selects a route: nothing is sent.
 */
export function findLanAddress(): Promise<string | null> {
  return new Promise((resolve) => {
    const socket = dgram.createSocket('udp4');
    const finish = (address: string | null) => {
      try {
        socket.close();
      } catch {}
      resolve(address);
    };
    socket.once('error', () => finish(null));
    socket.connect(53, '1.1.1.1', () => {
      const { address } = socket.address();
      finish(address === '0.0.0.0' || address.startsWith('127.') ? null : address);
    });
  });
}

function isFree(port: number, host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.listen({ port, host, exclusive: true }, () => server.close(() => resolve(true)));
  });
}

/** First free port at or after `start`, on every address Metro and the page use. */
export async function findFreePort(start: number, taken: number[] = []): Promise<number> {
  for (let port = start; port < start + 50; port++) {
    if (taken.includes(port)) continue;
    if ((await isFree(port, '0.0.0.0')) && (await isFree(port, '127.0.0.1')) && (await isFree(port, '::'))) {
      return port;
    }
  }
  throw new Error(`No free port found between ${start} and ${start + 49}.`);
}
