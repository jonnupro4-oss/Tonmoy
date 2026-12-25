import type {EncryptedEnvelope, SecurityMeta} from '../types';

const VERIFY_TOKEN = 'SEBA_OFFLINE_PIN_OK_V1';
const PBKDF2_ITERATIONS = 200_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isWebCryptoAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.crypto !== 'undefined' &&
    typeof window.crypto.subtle !== 'undefined'
  );
}

export function generateSalt(length = 16): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(length);
  const bytes = new Uint8Array(buffer);
  crypto.getRandomValues(bytes);
  return bytes;
}

export async function deriveAesKey(
  secret: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations = PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    {name: 'PBKDF2'},
    false,
    ['deriveKey'],
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function createSecurityMeta(pin: string): Promise<{
  meta: SecurityMeta;
  key: CryptoKey;
}> {
  const salt = generateSalt(16);
  const key = await deriveAesKey(pin, salt, PBKDF2_ITERATIONS);
  const iv = generateSalt(12);
  const encoded = new TextEncoder().encode(VERIFY_TOKEN);
  const cipher = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, encoded);

  return {
    meta: {
      salt: bytesToBase64(salt),
      iterations: PBKDF2_ITERATIONS,
      verifyIv: bytesToBase64(iv),
      verifyCt: bytesToBase64(new Uint8Array(cipher)),
      pinLength: pin.length,
      updatedAt: new Date().toISOString(),
    },
    key,
  };
}

export async function verifyPinAndDeriveKey(
  pin: string,
  meta: SecurityMeta,
): Promise<CryptoKey | null> {
  try {
    const salt = base64ToBytes(meta.salt);
    const key = await deriveAesKey(pin, salt, meta.iterations || PBKDF2_ITERATIONS);
    const iv = base64ToBytes(meta.verifyIv);
    const ct = base64ToBytes(meta.verifyCt);
    const decrypted = await crypto.subtle.decrypt({name: 'AES-GCM', iv}, key, ct);
    const text = new TextDecoder().decode(decrypted);
    return text === VERIFY_TOKEN ? key : null;
  } catch {
    return null;
  }
}

export async function encryptRecord<T extends {id: string}>(
  record: T,
  key: CryptoKey,
): Promise<EncryptedEnvelope> {
  const iv = generateSalt(12);
  const payload = new TextEncoder().encode(JSON.stringify(record));
  const ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, payload);
  return {
    id: record.id,
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(ct)),
  };
}

export async function decryptRecord<T>(
  envelope: EncryptedEnvelope,
  key: CryptoKey,
): Promise<T> {
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  const decrypted = await crypto.subtle.decrypt({name: 'AES-GCM', iv}, key, ct);
  return JSON.parse(new TextDecoder().decode(decrypted)) as T;
}

export async function encryptJsonWithPassword(
  data: unknown,
  password: string,
): Promise<{salt: string; iterations: number; iv: string; ct: string}> {
  const salt = generateSalt(16);
  const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS);
  const iv = generateSalt(12);
  const payload = new TextEncoder().encode(JSON.stringify(data));
  const ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, payload);
  return {
    salt: bytesToBase64(salt),
    iterations: PBKDF2_ITERATIONS,
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(ct)),
  };
}

export async function decryptJsonWithPassword<T>(
  encrypted: {salt: string; iterations: number; iv: string; ct: string},
  password: string,
): Promise<T> {
  const salt = base64ToBytes(encrypted.salt);
  const key = await deriveAesKey(password, salt, encrypted.iterations || PBKDF2_ITERATIONS);
  const iv = base64ToBytes(encrypted.iv);
  const ct = base64ToBytes(encrypted.ct);
  const decrypted = await crypto.subtle.decrypt({name: 'AES-GCM', iv}, key, ct);
  return JSON.parse(new TextDecoder().decode(decrypted)) as T;
}
