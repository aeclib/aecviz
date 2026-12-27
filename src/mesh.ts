import type { BuildingModel, Plate } from '@aeclib/schema';
import { computeBounds3D, computePlateRoofRise, getLevelMap, getNextLevelElevation } from './bounds';
import { computeFaceNormal, dot3, type Bounds3D, type Vec3 } from './projection';

export type SceneFaceKind = 'wall' | 'roof' | 'plate' | 'parapet';

export interface SceneFace {
  id: string;
  label: string;
  kind: SceneFaceKind;
  levelId: string;
  vertices: Vec3[];
  normal: Vec3;
  role?: string;
  structuralRole?: string;
}

export interface SceneLine3D {
  id: string;
  label?: string;
  kind: 'grid_x' | 'grid_y' | 'beam' | 'column' | 'plate_edge';
  levelId?: string;
  role?: string;
  start: Vec3;
  end: Vec3;
}

export interface BuildingScene3D {
  bounds: Bounds3D;
  faces: SceneFace[];
  lines: SceneLine3D[];
}

function makeFace(
  id: string,
  label: string,
  kind: SceneFaceKind,
  levelId: string,
  vertices: Vec3[],
  expectedOutward?: Vec3,
  extra?: { role?: string; structuralRole?: string },
): SceneFace {
  let verts = vertices;
  let normal = computeFaceNormal(verts);
  if (expectedOutward && dot3(normal, expectedOutward) < 0) {
    verts = [...verts].reverse();
    normal = computeFaceNormal(verts);
  }
  return {
    id,
    label,
    kind,
    levelId,
    vertices: verts,
    normal,
    role: extra?.role,
    structuralRole: extra?.structuralRole,
  };
}

function roofElevationAt(plate: Plate, baseZ: number, x: number, y: number): number {
  const roof = plate.roof;
  if (!roof || roof.type === 'flat' || roof.pitch_deg <= 0) return baseZ;

  const xs = plate.polygon.map((p) => p[0]);
  const ys = plate.polygon.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const rise = computePlateRoofRise(plate);

  if (roof.type === 'monoslope') {
    const hs = roof.high_side ?? '+y';
    if (hs === '+x') return baseZ + rise * ((x - minX) / Math.max(1e-6, maxX - minX));
    if (hs === '-x') return baseZ + rise * ((maxX - x) / Math.max(1e-6, maxX - minX));
    if (hs === '+y') return baseZ + rise * ((y - minY) / Math.max(1e-6, maxY - minY));
    return baseZ + rise * ((maxY - y) / Math.max(1e-6, maxY - minY));
  }

  return baseZ;
}

function buildRoofFacesForPlate(plate: Plate, baseZ: number): SceneFace[] {
  const roof = plate.roof;
  const xs = plate.polygon.map((p) => p[0]);
  const ys = plate.polygon.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const midX = 0.5 * (minX + maxX);
  const midY = 0.5 * (minY + maxY);
  const rise = computePlateRoofRise(plate);
  const out: SceneFace[] = [];

  if (!roof || roof.type === 'flat' || rise <= 0.05) {
    out.push(
      makeFace(
        `roof-${plate.id}`,
        plate.id,
        'roof',
        plate.level_id,
        plate.polygon.map(([x, y]) => ({ x, y, z: baseZ })),
        { x: 0, y: 0, z: 1 },
        { role: plate.kind },
      ),
    );
    const parapet = roof?.parapet ?? 0;
    if (parapet > 0) {
      const zp = baseZ + parapet;
      const n = plate.polygon.length;
      for (let i = 0; i < n; i++) {
        const [x1, y1] = plate.polygon[i];
        const [x2, y2] = plate.polygon[(i + 1) % n];
        const dx = x2 - x1;
        const dy = y2 - y1;
        out.push(
          makeFace(
            `parapet-${plate.id}-${i}`,
            `${plate.id} parapet`,
            'parapet',
            plate.level_id,
            [
              { x: x1, y: y1, z: baseZ },
              { x: x2, y: y2, z: baseZ },
              { x: x2, y: y2, z: zp },
              { x: x1, y: y1, z: zp },
            ],
            { x: dy, y: -dx, z: 0 },
          ),
        );
      }
    }
    return out;
  }

  if (roof.type === 'monoslope') {
    const roofVerts: Vec3[] = plate.polygon.map(([x, y]) => ({
      x,
      y,
      z: roofElevationAt(plate, baseZ, x, y),
    }));
    out.push(
      makeFace(`roof-${plate.id}`, `${plate.id} (monoslope)`, 'roof', plate.level_id, roofVerts, {
        x: 0,
        y: 0,
        z: 1,
      }),
    );

    // Clerestory / sloped side infill walls between baseZ and sloped roof edges
    const n = plate.polygon.length;
    for (let i = 0; i < n; i++) {
      const a = roofVerts[i];
      const b = roofVerts[(i + 1) % n];
      if (a.z - baseZ <= 0.05 && b.z - baseZ <= 0.05) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const quad: Vec3[] = [
        { x: a.x, y: a.y, z: baseZ },
        { x: b.x, y: b.y, z: baseZ },
        ...(b.z - baseZ > 0.05 ? [b] : []),
        ...(a.z - baseZ > 0.05 ? [a] : []),
      ];
      if (quad.length >= 3) {
        out.push(
          makeFace(`roof-side-${plate.id}-${i}`, `${plate.id} clerestory`, 'wall', plate.level_id, quad, {
            x: dy,
            y: -dx,
            z: 0,
          }),
        );
      }
    }
    return out;
  }

  const ridgeZ = baseZ + rise;
  const ridgeAlongY = roof.ridge_dir === 'y';

  if (roof.type === 'gable') {
    if (!ridgeAlongY) {
      // Ridge runs along X at y = midY
      out.push(
        makeFace(
          `roof-${plate.id}-s`,
          `${plate.id} south slope`,
          'roof',
          plate.level_id,
          [
            { x: minX, y: minY, z: baseZ },
            { x: maxX, y: minY, z: baseZ },
            { x: maxX, y: midY, z: ridgeZ },
            { x: minX, y: midY, z: ridgeZ },
          ],
          { x: 0, y: -rise, z: maxY - midY },
        ),
        makeFace(
          `roof-${plate.id}-n`,
          `${plate.id} north slope`,
          'roof',
          plate.level_id,
          [
            { x: maxX, y: maxY, z: baseZ },
            { x: minX, y: maxY, z: baseZ },
            { x: minX, y: midY, z: ridgeZ },
            { x: maxX, y: midY, z: ridgeZ },
          ],
          { x: 0, y: rise, z: maxY - midY },
        ),
        makeFace(
          `gable-${plate.id}-w`,
          `${plate.id} west gable`,
          'wall',
          plate.level_id,
          [
            { x: minX, y: maxY, z: baseZ },
            { x: minX, y: minY, z: baseZ },
            { x: minX, y: midY, z: ridgeZ },
          ],
          { x: -1, y: 0, z: 0 },
        ),
        makeFace(
          `gable-${plate.id}-e`,
          `${plate.id} east gable`,
          'wall',
          plate.level_id,
          [
            { x: maxX, y: minY, z: baseZ },
            { x: maxX, y: maxY, z: baseZ },
            { x: maxX, y: midY, z: ridgeZ },
          ],
          { x: 1, y: 0, z: 0 },
        ),
      );
    } else {
      // Ridge runs along Y at x = midX
      out.push(
        makeFace(
          `roof-${plate.id}-w`,
          `${plate.id} west slope`,
          'roof',
          plate.level_id,
          [
            { x: minX, y: maxY, z: baseZ },
            { x: minX, y: minY, z: baseZ },
            { x: midX, y: minY, z: ridgeZ },
            { x: midX, y: maxY, z: ridgeZ },
          ],
          { x: -rise, y: 0, z: maxX - midX },
        ),
        makeFace(
          `roof-${plate.id}-e`,
          `${plate.id} east slope`,
          'roof',
          plate.level_id,
          [
            { x: maxX, y: minY, z: baseZ },
            { x: maxX, y: maxY, z: baseZ },
            { x: midX, y: maxY, z: ridgeZ },
            { x: midX, y: minY, z: ridgeZ },
          ],
          { x: rise, y: 0, z: maxX - midX },
        ),
        makeFace(
          `gable-${plate.id}-s`,
          `${plate.id} south gable`,
          'wall',
          plate.level_id,
          [
            { x: minX, y: minY, z: baseZ },
            { x: maxX, y: minY, z: baseZ },
            { x: midX, y: minY, z: ridgeZ },
          ],
          { x: 0, y: -1, z: 0 },
        ),
        makeFace(
          `gable-${plate.id}-n`,
          `${plate.id} north gable`,
          'wall',
          plate.level_id,
          [
            { x: maxX, y: maxY, z: baseZ },
            { x: minX, y: maxY, z: baseZ },
            { x: midX, y: maxY, z: ridgeZ },
          ],
          { x: 0, y: 1, z: 0 },
        ),
      );
    }
    return out;
  }

  // Hip roof
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const inset = Math.min(spanX, spanY) * 0.45;
  const rx1 = ridgeAlongY ? midX : minX + inset;
  const rx2 = ridgeAlongY ? midX : maxX - inset;
  const ry1 = ridgeAlongY ? minY + inset : midY;
  const ry2 = ridgeAlongY ? maxY - inset : midY;

  out.push(
    makeFace(
      `hip-${plate.id}-s`,
      `${plate.id} south hip`,
      'roof',
      plate.level_id,
      [
        { x: minX, y: minY, z: baseZ },
        { x: maxX, y: minY, z: baseZ },
        { x: rx2, y: ry1, z: ridgeZ },
        ...(rx1 !== rx2 ? [{ x: rx1, y: ry1, z: ridgeZ }] : []),
      ],
      { x: 0, y: -1, z: 1 },
    ),
    makeFace(
      `hip-${plate.id}-n`,
      `${plate.id} north hip`,
      'roof',
      plate.level_id,
      [
        { x: maxX, y: maxY, z: baseZ },
        { x: minX, y: maxY, z: baseZ },
        { x: rx1, y: ry2, z: ridgeZ },
        ...(rx1 !== rx2 ? [{ x: rx2, y: ry2, z: ridgeZ }] : []),
      ],
      { x: 0, y: 1, z: 1 },
    ),
    makeFace(
      `hip-${plate.id}-w`,
      `${plate.id} west hip`,
      'roof',
      plate.level_id,
      [
        { x: minX, y: maxY, z: baseZ },
        { x: minX, y: minY, z: baseZ },
        { x: rx1, y: ry1, z: ridgeZ },
        ...(ry1 !== ry2 ? [{ x: rx1, y: ry2, z: ridgeZ }] : []),
      ],
      { x: -1, y: 0, z: 1 },
    ),
    makeFace(
      `hip-${plate.id}-e`,
      `${plate.id} east hip`,
      'roof',
      plate.level_id,
      [
        { x: maxX, y: minY, z: baseZ },
        { x: maxX, y: maxY, z: baseZ },
        { x: rx2, y: ry2, z: ridgeZ },
        ...(ry1 !== ry2 ? [{ x: rx2, y: ry1, z: ridgeZ }] : []),
      ],
      { x: 1, y: 0, z: 1 },
    ),
  );
  return out;
}

/**
 * Convert an aeclib.building/v0 BuildingModel into a framework-agnostic 3D scene
 * of faces (floors, walls, sloped roofs, parapets) and wireframe lines (grids, beams, columns).
 */
export function buildBuildingScene3D(model: BuildingModel): BuildingScene3D {
  const bounds = computeBounds3D(model);
  const levelElev = getLevelMap(model);
  const faces: SceneFace[] = [];
  const lines: SceneLine3D[] = [];

  // 1. Gridlines drawn on base elevation plane (z = bounds.minZ)
  const gridPad = Math.max(3, Math.min(8, Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) * 0.12));
  for (const gx of model.grids.x) {
    lines.push({
      id: `grid-x-${gx.id}`,
      label: gx.id,
      kind: 'grid_x',
      start: { x: gx.pos, y: bounds.minY - gridPad, z: bounds.minZ },
      end: { x: gx.pos, y: bounds.maxY + gridPad, z: bounds.minZ },
    });
  }
  for (const gy of model.grids.y) {
    lines.push({
      id: `grid-y-${gy.id}`,
      label: gy.id,
      kind: 'grid_y',
      start: { x: bounds.minX - gridPad, y: gy.pos, z: bounds.minZ },
      end: { x: bounds.maxX + gridPad, y: gy.pos, z: bounds.minZ },
    });
  }

  // 2. Plates (floors + roofs)
  for (const plate of model.plates) {
    const z = levelElev.get(plate.level_id) ?? 0;
    if (plate.kind === 'floor') {
      faces.push(
        makeFace(
          `plate-${plate.id}`,
          plate.id,
          'plate',
          plate.level_id,
          plate.polygon.map(([x, y]) => ({ x, y, z })),
          { x: 0, y: 0, z: 1 },
          { role: plate.kind },
        ),
      );
    } else {
      faces.push(...buildRoofFacesForPlate(plate, z));
    }

    // Plate perimeter edges at baseZ
    const n = plate.polygon.length;
    for (let i = 0; i < n; i++) {
      const [x1, y1] = plate.polygon[i];
      const [x2, y2] = plate.polygon[(i + 1) % n];
      lines.push({
        id: `plate-edge-${plate.id}-${i}`,
        kind: 'plate_edge',
        levelId: plate.level_id,
        start: { x: x1, y: y1, z },
        end: { x: x2, y: y2, z },
      });
    }
  }

  // 3. Walls (extruded from level elevation to top_elevation or next level)
  for (const wall of model.walls) {
    const zBot = levelElev.get(wall.level_id) ?? 0;
    const zTop = wall.top_elevation ?? getNextLevelElevation(model, wall.level_id);
    const [x1, y1] = wall.start;
    const [x2, y2] = wall.end;
    const dx = x2 - x1;
    const dy = y2 - y1;
    faces.push(
      makeFace(
        `wall-${wall.id}`,
        wall.id,
        'wall',
        wall.level_id,
        [
          { x: x1, y: y1, z: zBot },
          { x: x2, y: y2, z: zBot },
          { x: x2, y: y2, z: zTop },
          { x: x1, y: y1, z: zTop },
        ],
        { x: dy, y: -dx, z: 0 },
        { role: wall.role, structuralRole: wall.structural_role },
      ),
    );
  }

  // 4. Beams
  for (const beam of model.beams) {
    const z = levelElev.get(beam.level_id) ?? 0;
    lines.push({
      id: `beam-${beam.id}`,
      label: beam.id,
      kind: 'beam',
      levelId: beam.level_id,
      role: beam.role ?? 'gravity',
      start: { x: beam.start[0], y: beam.start[1], z },
      end: { x: beam.end[0], y: beam.end[1], z },
    });
  }

  // 5. Columns
  for (const col of model.columns) {
    const zBot = levelElev.get(col.level_id) ?? 0;
    const zTop = col.top_elevation ?? getNextLevelElevation(model, col.level_id);
    lines.push({
      id: `col-${col.id}`,
      label: col.id,
      kind: 'column',
      levelId: col.level_id,
      start: { x: col.pos[0], y: col.pos[1], z: zBot },
      end: { x: col.pos[0], y: col.pos[1], z: zTop },
    });
  }

  return { bounds, faces, lines };
}
