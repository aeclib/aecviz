import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { validateBuildingModel } from '@aeclib/schema';
import { EXAMPLE_PRESETS } from '../app/src/examples';
import { decodeHashToJson, encodeModelToHash } from '../app/src/urlPayload';

describe('urlPayload #z= encoding & decoding', () => {
  it('round-trips a BuildingModel through #z= compressed URL hash', async () => {
    const model = EXAMPLE_PRESETS[0].model;
    const hash = await encodeModelToHash(model);
    expect(hash.startsWith('#z=')).toBe(true);
    expect(hash.slice(3)).not.toMatch(/[+/=]/);

    const decoded = await decodeHashToJson(hash);
    expect(decoded).not.toBeNull();
    const parsed = JSON.parse(decoded!);
    expect(parsed).toEqual(model);
    expect(validateBuildingModel(parsed).valid).toBe(true);
  });

  it('decodes raw-deflate base64url payloads generated externally (e.g. Python zlib wbits=-15)', async () => {
    const model = EXAMPLE_PRESETS[1].model;
    const minified = JSON.stringify(model);
    const compressed = deflateRawSync(Buffer.from(minified, 'utf-8'), { level: 9 });
    const b64url = compressed
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

    const decoded = await decodeHashToJson(`#z=${b64url}`);
    expect(decoded).not.toBeNull();
    expect(JSON.parse(decoded!)).toEqual(model);
  });

  it('returns null when no payload parameter is present', async () => {
    expect(await decodeHashToJson('')).toBeNull();
    expect(await decodeHashToJson('#')).toBeNull();
    expect(await decodeHashToJson('#theme=dark')).toBeNull();
  });

  it('supports plain #json= fallback parameter', async () => {
    const model = EXAMPLE_PRESETS[0].model;
    const encoded = encodeURIComponent(JSON.stringify(model));
    const decoded = await decodeHashToJson(`#json=${encoded}`);
    expect(decoded).not.toBeNull();
    expect(JSON.parse(decoded!)).toEqual(model);
  });
});
