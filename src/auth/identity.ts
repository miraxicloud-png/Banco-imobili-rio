import type { DeviceIdentity } from '../domain/types';

const ECDSA_PARAMS: EcKeyGenParams = {
  name: 'ECDSA',
  namedCurve: 'P-256',
};

const SIGN_PARAMS: EcdsaParams = {
  name: 'ECDSA',
  hash: 'SHA-256',
};

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeKeyFingerprint(publicKeyJwk: JsonWebKey): Promise<string> {
  const canonical = JSON.stringify({
    crv: publicKeyJwk.crv,
    kty: publicKeyJwk.kty,
    x: publicKeyJwk.x,
    y: publicKeyJwk.y,
  });
  const hex = await sha256Hex(canonical);
  return hex.slice(0, 12).toUpperCase();
}

export async function generateDeviceIdentity(now = Date.now()): Promise<DeviceIdentity> {
  const keyPair = await crypto.subtle.generateKey(ECDSA_PARAMS, true, ['sign', 'verify']);
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const keyFingerprint = await computeKeyFingerprint(publicKeyJwk);
  return {
    deviceId: crypto.randomUUID(),
    publicKeyJwk,
    privateKeyJwk,
    keyFingerprint,
    createdAt: now,
  };
}

export async function signChallenge(
  privateKeyJwk: JsonWebKey,
  payload: string
): Promise<string> {
  const key = await crypto.subtle.importKey('jwk', privateKeyJwk, ECDSA_PARAMS, false, ['sign']);
  const encoded = new TextEncoder().encode(payload);
  const signature = await crypto.subtle.sign(SIGN_PARAMS, key, encoded);
  return toBase64Url(new Uint8Array(signature));
}

export async function verifyChallengeSignature(
  publicKeyJwk: JsonWebKey,
  payload: string,
  signatureBase64Url: string
): Promise<boolean> {
  try {
    if (!publicKeyJwk || publicKeyJwk.kty !== 'EC' || publicKeyJwk.crv !== 'P-256') {
      return false;
    }
    const key = await crypto.subtle.importKey('jwk', publicKeyJwk, ECDSA_PARAMS, false, ['verify']);
    const encoded = new TextEncoder().encode(payload);
    const sigBytes = fromBase64Url(signatureBase64Url);
    const sigCopy = new Uint8Array(sigBytes.length);
    sigCopy.set(sigBytes);
    return await crypto.subtle.verify(SIGN_PARAMS, key, sigCopy.buffer, encoded);
  } catch {
    return false;
  }
}

export function generateRandomSecret(byteLength = 24): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}
