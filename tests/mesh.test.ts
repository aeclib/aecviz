import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validateBuildingModel } from '@aeclib/schema';
import { buildBuildingScene3D } from '../src/mesh';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_EXAMPLES = path.resolve(__dirname, '../../schema/examples');

function loadFixture(name: string) {
  const raw = JSON.parse(fs.readFileSync(path.join(SCHEMA_EXAMPLES, name), 'utf-8'));
  const res = validateBuildingModel(raw);
  if (!res.valid || !res.model) throw new Error(`Fixture ${name} invalid`);
  return res.model;
}

describe('buildBuildingScene3D', () => {
  it('builds gable roof, floor plates, walls, and grids for box-3s-gable', () => {
    const model = loadFixture('box-3s-gable.json');
    const scene = buildBuildingScene3D(model);

    expect(scene.bounds.maxX - scene.bounds.minX).toBeCloseTo(60);
    expect(scene.bounds.maxY - scene.bounds.minY).toBeCloseTo(40);
    expect(scene.bounds.maxZ).toBeGreaterThan(39); // 32 ft eave + 20 deg gable rise (~7.28 ft)

    const roofFaces = scene.faces.filter((f) => f.kind === 'roof');
    expect(roofFaces).toHaveLength(2); // south & north gable slopes
    const floorPlates = scene.faces.filter((f) => f.kind === 'plate');
    expect(floorPlates).toHaveLength(2); // L2 & L3
    const wallFaces = scene.faces.filter((f) => f.kind === 'wall');
    expect(wallFaces.length).toBeGreaterThanOrEqual(15); // 15 walls + 2 gable ends
  });

  it('builds multi-zone monoslope + flat roofs, columns, and beams for oregon-dadu-2br', () => {
    const model = loadFixture('oregon-dadu-2br.json');
    const scene = buildBuildingScene3D(model);

    expect(scene.bounds.maxX).toBeCloseTo(29);
    expect(scene.bounds.maxY).toBeCloseTo(37.33);
    expect(scene.bounds.maxZ).toBeCloseTo(13.83, 1);

    const roofFaces = scene.faces.filter((f) => f.kind === 'roof');
    expect(roofFaces).toHaveLength(3); // core monoslope, wing flat, patio canopy

    const columns = scene.lines.filter((l) => l.kind === 'column');
    expect(columns).toHaveLength(2);

    const beams = scene.lines.filter((l) => l.kind === 'beam');
    expect(beams).toHaveLength(2);
  });
});
