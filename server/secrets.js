// Scrambling PINs and recovery codes, and session tokens.
// scrypt is built into Node (no native add-on to install on the factory PC) and is memory-hard,
// so guessing a 6-digit PIN from a stolen backup is slow. Stored as: scrypt$N$r$p$salt$key.
import { scrypt as scryptCb, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);
const N = 2 ** 15, R = 8, P = 1, KEYLEN = 32, MAXMEM = 64 * 1024 * 1024;

export async function hashSecret(secret) {
  const salt = randomBytes(16);
  const key = await scrypt(String(secret), salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifySecret(secret, stored) {
  const parts = String(stored ?? '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, keyB64] = parts;
  const want = Buffer.from(keyB64, 'base64');
  const got = await scrypt(String(secret), Buffer.from(saltB64, 'base64'), want.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: MAXMEM });
  return got.length === want.length && timingSafeEqual(got, want);
}

// A made-up hash checked when an ID does not exist, so a wrong ID takes as long as a wrong PIN.
let dummy;
export async function dummyHash() {
  dummy ??= await hashSecret(randomBytes(8).toString('hex'));
  return dummy;
}

// Session tokens: 32 random bytes in the cookie; only their SHA-256 is stored.
export const newToken = () => randomBytes(32).toString('base64url');
export const tokenHash = (token) => createHash('sha256').update(String(token)).digest('hex');
