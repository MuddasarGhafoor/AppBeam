const MINUTE = 60_000;

export type Answer = 'open' | 'locked' | 'wrong' | 'wait';

/**
 * Decides which phones may talk to the project. A phone that sent the right PIN once is
 * let in by its address, because the requests React Native makes later cannot carry a PIN.
 */
export class Lock {
  private pin: string | null = null;
  private inside = new Set<string>();
  private mistakes: { phone: string; at: number }[] = [];

  /** Phones in `keep` stay in, everyone else needs the PIN. Null opens the project for all. */
  set(pin: string | null, keep: Iterable<string> = []) {
    this.pin = pin;
    this.inside = new Set(keep);
    this.mistakes = [];
  }

  ask(phone: string, url: string, now = Date.now()): Answer {
    const { pathname, searchParams } = new URL(url, 'http://localhost');
    // "/status" only says that something runs here.
    if (this.pin === null || pathname === '/status') return 'open';

    const guess = searchParams.get('pin');
    if (guess === null) return this.inside.has(phone) ? 'open' : 'locked';

    // Four digits are only safe when nobody can try them all.
    this.mistakes = this.mistakes.filter((mistake) => now - mistake.at < MINUTE);
    if (this.mistakes.length >= 20 || this.mistakes.filter((mistake) => mistake.phone === phone).length >= 5) return 'wait';
    if (guess !== this.pin) {
      this.mistakes.push({ phone, at: now });
      return 'wrong';
    }
    this.inside.add(phone);
    return 'open';
  }
}
