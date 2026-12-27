import { describe, expect, it } from 'vitest';
import {
  ISO_CORNER_ANGLES,
  autoFitBoundsCamera,
  autoFitIsoCamera,
  computeFaceNormal,
  dot3,
  getCameraBasis,
  projectPoint,
  projectPolygon,
} from '../src/projection';

describe('projection', () => {
  it('returns an orthonormal camera basis for all corner presets', () => {
    for (const preset of Object.values(ISO_CORNER_ANGLES)) {
      const { right, up, viewDir } = getCameraBasis(preset.azimuthDeg, preset.elevationDeg);
      expect(Math.hypot(right.x, right.y, right.z)).toBeCloseTo(1, 6);
      expect(Math.hypot(up.x, up.y, up.z)).toBeCloseTo(1, 6);
      expect(Math.hypot(viewDir.x, viewDir.y, viewDir.z)).toBeCloseTo(1, 6);
      expect(dot3(right, up)).toBeCloseTo(0, 6);
      expect(dot3(right, viewDir)).toBeCloseTo(0, 6);
      expect(dot3(up, viewDir)).toBeCloseTo(0, 6);
    }
  });

  it('computes upward normal for a CCW XY quad', () => {
    const n = computeFaceNormal([
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 0, z: 0 },
      { x: 10, y: 10, z: 0 },
      { x: 0, y: 10, z: 0 },
    ]);
    expect(n.x).toBeCloseTo(0, 6);
    expect(n.y).toBeCloseTo(0, 6);
    expect(n.z).toBeCloseTo(1, 6);
  });

  it('auto-fits both legacy box and arbitrary 3D bounds inside viewport', () => {
    const legacy = autoFitIsoCamera(60, 40, 38, 35, 26, 760, 460);
    expect(legacy.scale).toBeGreaterThan(0);

    const bounds = { minX: 0, maxX: 29, minY: 0, maxY: 37.33, minZ: 0, maxZ: 14 };
    const cam = autoFitBoundsCamera(bounds, 35, 26, 800, 500, 40);
    const pts = [
      { x: 0, y: 0, z: 0 },
      { x: 29, y: 37.33, z: 14 },
    ].map((p) => projectPoint(p, cam));

    for (const pt of pts) {
      expect(pt.x).toBeGreaterThanOrEqual(20);
      expect(pt.x).toBeLessThanOrEqual(780);
      expect(pt.y).toBeGreaterThanOrEqual(20);
      expect(pt.y).toBeLessThanOrEqual(480);
    }

    const poly = projectPolygon(
      [
        { x: 0, y: 0, z: 0 },
        { x: 10, y: 0, z: 0 },
        { x: 10, y: 10, z: 0 },
      ],
      cam,
    );
    expect(poly.pointsStr.split(' ')).toHaveLength(3);
  });
});
