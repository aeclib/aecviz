import type { BuildingModel } from '@aeclib/schema';

export const HASH_PARAM_DEFLATE = 'z';
export const HASH_PARAM_PLAIN = 'json';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const normalized = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function runStream(
  input: Uint8Array,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const writePromise = writer.write(input as BufferSource).then(() => writer.close());

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await writePromise;

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Encode a BuildingModel (or JSON string) into a compact client-side URL hash:
 * `#z=<base64url(deflate-raw(minified-json))>`
 *
 * Compatible with Python stdlib:
 *   co = zlib.compressobj(level=9, wbits=-15)
 *   compressed = co.compress(minified_utf8) + co.flush()
 *   b64 = base64.urlsafe_b64encode(compressed).rstrip(b"=").decode("ascii")
 */
export async function encodeModelToHash(modelOrJson: BuildingModel | string): Promise<string> {
  const minified =
    typeof modelOrJson === 'string'
      ? JSON.stringify(JSON.parse(modelOrJson))
      : JSON.stringify(modelOrJson);
  const rawBytes = new TextEncoder().encode(minified);
  const compressed = await runStream(rawBytes, new CompressionStream('deflate-raw'));
  return `#${HASH_PARAM_DEFLATE}=${bytesToBase64Url(compressed)}`;
}

/**
 * Decode a `#z=<base64url(deflate-raw)>` (or `#json=<uri-encoded>`) URL hash
 * into a pretty-printed JSON string. Returns `null` if no payload parameter is present.
 */
export async function decodeHashToJson(hash: string): Promise<string | null> {
  const trimmed = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!trimmed) return null;

  const params = new URLSearchParams(trimmed);
  const compressedParam = params.get(HASH_PARAM_DEFLATE);
  if (compressedParam) {
    const compressedBytes = base64UrlToBytes(compressedParam.trim());
    const decompressed = await runStream(compressedBytes, new DecompressionStream('deflate-raw'));
    const text = new TextDecoder().decode(decompressed);
    const parsed = JSON.parse(text);
    return JSON.stringify(parsed, null, 2);
  }

  const plainParam = params.get(HASH_PARAM_PLAIN);
  if (plainParam) {
    const parsed = JSON.parse(plainParam);
    return JSON.stringify(parsed, null, 2);
  }

  return null;
}
