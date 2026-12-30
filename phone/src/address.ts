function unwrap(text: string): string | null {
  const value = text.trim();
  const wrapped = /^[a-z][a-z0-9+.-]*:\/\/[^?]*\?(?:.*&)?(?:url|__expo_url)=([^&]+)/i.exec(value);
  if (!wrapped) return value;
  try {
    return decodeURIComponent(wrapped[1]);
  } catch {
    return null;
  }
}

/** The PIN inside a scanned code, so nobody has to type it. */
export const readPin = (text: string): string | null => /[?&]pin=(\d{4})(?:&|$)/.exec(unwrap(text) ?? '')?.[1] ?? null;

/**
 * Turns whatever was scanned or typed into the address of a project:
 * an AppBeam code, an Expo code, a web address, or just "192.168.1.20".
 */
export function readAddress(text: string): string | null {
  const value = unwrap(text);
  if (value === null) return null;

  const match = /^(?:(https?|exps?):\/\/)?([a-z0-9.-]+)(?::(\d{1,5}))?(?:[/?#].*)?$/i.exec(value);
  if (!match) return null;
  const [, scheme, name, port] = match;
  const host = name.toLowerCase();
  const isIp = /^\d+(\.\d+){3}$/.test(host);
  if (isIp && host.split('.').some((part) => Number(part) > 255)) return null;
  // A single word such as "hello" is not an address.
  if (!isIp && !scheme && !port) return null;
  if (port && (Number(port) < 1 || Number(port) > 65535)) return null;

  const secure = /^(https|exps)$/i.test(scheme ?? '');
  // Expo runs on 8081 unless told otherwise, so an IP address alone is enough.
  const finalPort = port ?? (isIp && !secure ? '8081' : null);
  return `${secure ? 'https' : 'http'}://${host}${finalPort ? `:${finalPort}` : ''}`;
}

/** The link that makes this app load a project. Handled by Expo's launcher, not by our screens. */
export const openLink = (url: string) => `appbeam://expo-development-client/?url=${encodeURIComponent(url)}`;
