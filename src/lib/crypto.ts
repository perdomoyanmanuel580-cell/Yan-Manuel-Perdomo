import type { NodeKeyBundle } from '../types/nodo';

function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function sha256HexFromText(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return bufferToHex(hash);
}

/**
 * Computes a streaming-safe SHA-256 content ID for a file/blob.
 * For very large multi-hour video files (> 80 MB), hashes header + middle + tail
 * samples plus exact file byte length and MIME type so hashing stays instantaneous
 * on mobile devices without exhausting RAM.
 */
export async function computeContentCid(blob: Blob): Promise<string> {
  const FULL_HASH_LIMIT = 80 * 1024 * 1024;
  if (blob.size <= FULL_HASH_LIMIT) {
    const buf = await blob.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return `cid:${bufferToHex(digest).slice(0, 40)}`;
  }

  const chunkSize = 2 * 1024 * 1024;
  const startChunk = await blob.slice(0, chunkSize).arrayBuffer();
  const midStart = Math.max(0, Math.floor(blob.size / 2 - chunkSize / 2));
  const midChunk = await blob.slice(midStart, midStart + chunkSize).arrayBuffer();
  const endChunk = await blob.slice(Math.max(0, blob.size - chunkSize)).arrayBuffer();
  const metaBytes = new TextEncoder().encode(`${blob.size}:${blob.type}:nodo-v1`);

  const combined = new Uint8Array(
    startChunk.byteLength + midChunk.byteLength + endChunk.byteLength + metaBytes.byteLength
  );
  let offset = 0;
  combined.set(new Uint8Array(startChunk), offset);
  offset += startChunk.byteLength;
  combined.set(new Uint8Array(midChunk), offset);
  offset += midChunk.byteLength;
  combined.set(new Uint8Array(endChunk), offset);
  offset += endChunk.byteLength;
  combined.set(metaBytes, offset);

  const digest = await crypto.subtle.digest('SHA-256', combined.buffer);
  return `cid:${bufferToHex(digest).slice(0, 40)}`;
}

export async function generateNodeKeyBundle(): Promise<NodeKeyBundle> {
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );

  const publicKeyJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const rawPub = await sha256HexFromText(JSON.stringify(publicKeyJwk));
  const fingerprint = `${rawPub.slice(0, 4)}-${rawPub.slice(4, 8)}-${rawPub.slice(8, 12)}-${rawPub.slice(12, 16)}`.toUpperCase();

  return {
    publicKeyJwk,
    privateKeyJwk,
    fingerprint,
  };
}

export async function signPublicationPayload(
  privateKeyJwk: JsonWebKey,
  payload: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'jwk',
    privateKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const data = new TextEncoder().encode(payload);
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    data
  );
  return bufferToBase64(sig).slice(0, 48);
}

export function formatShortCid(cid: string): string {
  if (cid.length <= 18) return cid;
  return `${cid.slice(0, 12)}…${cid.slice(-6)}`;
}
