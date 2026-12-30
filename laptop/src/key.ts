import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import forge from 'node-forge';
import { homeFolder } from './home.ts';

/** The name the key has inside its file, and the name of the secret on GitHub. */
export const KEY_ALIAS = 'appbeam';
export const KEY_SECRET = 'APPBEAM_KEY';

export const keyFile = (androidPackage: string) => path.join(homeFolder(), 'keys', `${androidPackage}.key`);

/**
 * Makes a key that signs one app. Android only updates an app when the new version has the
 * same signature, so nobody else can publish an "update" of it.
 * The result is one line of text: the password, a dot, and the key file (PKCS#12, base64).
 */
export function makeKey(name: string): string {
  const password = randomBytes(24).toString('hex');
  // Node makes the numbers in a blink. In plain JavaScript that takes many seconds.
  const pair = generateKeyPairSync('rsa', {
    modulusLength: 3072,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
  });
  const privateKey = forge.pki.privateKeyFromPem(pair.privateKey);

  const certificate = forge.pki.createCertificate();
  certificate.publicKey = forge.pki.publicKeyFromPem(pair.publicKey);
  certificate.serialNumber = '01' + randomBytes(15).toString('hex');
  certificate.validity.notBefore = new Date(Date.now() - 24 * 60 * 60 * 1000);
  // Google Play refuses keys that end before October 2033.
  certificate.validity.notAfter = new Date(Date.UTC(new Date().getUTCFullYear() + 40, 0, 1));
  const owner = [{ name: 'commonName', value: name }];
  certificate.setSubject(owner);
  certificate.setIssuer(owner);
  certificate.sign(privateKey, forge.md.sha256.create());

  // Java's oldest supported protection for this kind of file, so every Android tool can read it.
  const file = forge.pkcs12.toPkcs12Asn1(privateKey, [certificate], password, { algorithm: '3des', friendlyName: KEY_ALIAS });
  return `${password}.${forge.util.encode64(forge.asn1.toDer(file).getBytes())}`;
}

/** What Google asks for as "SHA-1" to limit a Maps key or a sign-in to this app. */
export function fingerprint(text: string): string {
  const [password, file] = text.split('.');
  const opened = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.decode64(file)), password);
  const [bag] = opened.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag]!;
  const der = Buffer.from(forge.asn1.toDer(forge.pki.certificateToAsn1(bag.cert!)).getBytes(), 'binary');
  return createHash('sha1').update(der).digest('hex').toUpperCase().match(/../g)!.join(':');
}

/** The app's key on this laptop. Made the first time, and never replaced after that. */
export function getKey(androidPackage: string, name: string): { text: string; file: string; isNew: boolean } {
  const file = keyFile(androidPackage);
  if (fs.existsSync(file)) return { text: fs.readFileSync(file, 'utf8').trim(), file, isNew: false };
  const text = makeKey(name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text + '\n', { mode: 0o600, flag: 'wx' });
  return { text, file, isNew: true };
}
