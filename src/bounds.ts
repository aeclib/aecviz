import type { BuildingModel, Plate } from '@aeclib/schema';
import type { Bounds3D } from './projection';

export interface PlanBounds2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  depth: number;
  centerX: number;
  centerY: number;
}

export function getLevelMap(model: BuildingModel): Map<string, number> {
  return new Map(model.levels.map((l) => [l.id, l.elevation]));
}

export function getNextLevelElevation(model: BuildingModel, levelId: string): number {
  const idx = model.levels.findIndex((l) => l.id === levelId);
  if (idx >= 0 && idx + 1 < model.levels.length) {
    return model.levels[idx + 1].elevation;
  }
  const base = idx >= 0 ? model.levels[idx].elevation : 0;
  return base + 10;
}

export function computePlateRoofRise(plate: Plate): number {
  if (!plate.roof || plate.roof.type === 'flat' || plate.roof.pitch_deg <= 0) {
    return 0;
  }
  const xs = plate.polygon.map((p) => p[0]);
  const ys = plate.polygon.map((p) => p[1]);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  const tanP = Math.tan((plate.roof.pitch_deg * Math.PI) / 180);

  if (plate.roof.type === 'monoslope') {
    const hs = plate.roof.high_side;
    const run = hs === '+x' || hs === '-x' ? spanX : hs === '+y' || hs === '-y' ? spanY : spanY;
    return run * tanP;
  }
  // Gable / Hip: slope runs across perpendicular half-span
  const ridgeAlongY = plate.roof.ridge_dir === 'y';
  const run = 0.5 * (ridgeAlongY ? spanX : spanY);
  return run * tanP;
}

export function computePlanBounds(model: BuildingModel): PlanBounds2D {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const touch = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  for (const g of model.grids.x) {
    if (g.pos < minX) minX = g.pos;
    if (g.pos > maxX) maxX = g.pos;
  }
  for (const g of model.grids.y) {
    if (g.pos < minY) minY = g.pos;
    if (g.pos > maxY) maxY = g.pos;
  }
  for (const p of model.plates) {
    for (const [x, y] of p.polygon) touch(x, y);
  }
  for (const w of model.walls) {
    touch(w.start[0], w.start[1]);
    touch(w.end[0], w.end[1]);
  }
  for (const b of model.beams) {
    touch(b.start[0], b.start[1]);
    touch(b.end[0], b.end[1]);
  }
  for (const c of model.columns) {
    touch(c.pos[0], c.pos[1]);
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    maxX = 20;
  }
  if (!Number.isFinite(minY)) {
    minY = 0;
    maxY = 20;
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    width: Math.max(1, maxX - minX),
    depth: Math.max(1, maxY - minY),
    centerX: 0.5 * (minX + maxX),
    centerY: 0.5 * (minY + maxY),
  };
}

export function computeBounds3D(model: BuildingModel): Bounds3D {
  const plan = computePlanBounds(model);
  const levelElev = getLevelMap(model);
  let minZ = Math.min(...model.levels.map((l) => l.elevation));
  let maxZ = Math.max(...model.levels.map((l) => l.elevation));

  for (const p of model.plates) {
    const baseZ = levelElev.get(p.level_id) ?? 0;
    const rise = computePlateRoofRise(p);
    const parapet = p.roof?.parapet ?? 0;
    maxZ = Math.max(maxZ, baseZ + rise + parapet);
    minZ = Math.min(minZ, baseZ);
  }
  for (const w of model.walls) {
    if (w.top_elevation !== undefined) maxZ = Math.max(maxZ, w.top_elevation);
  }
  for (const c of model.columns) {
    if (c.top_elevation !== undefined) maxZ = Math.max(maxZ, c.top_elevation);
  }

  return {
    minX: plan.minX,
    maxX: plan.maxX,
    minY: plan.minY,
    maxY: plan.maxY,
    minZ,
    maxZ: Math.max(minZ + 1, maxZ),
  };
}
