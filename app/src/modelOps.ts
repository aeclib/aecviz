import type { Beam, BuildingModel, Column, Level, Plate, Point2D, Wall } from '@aeclib/schema';

const COINCIDENT_TOL = 0.02;

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function shiftCoord(pt: Point2D, axis: 'x' | 'y', oldPos: number, newPos: number): Point2D {
  if (axis === 'x' && Math.abs(pt[0] - oldPos) <= COINCIDENT_TOL) {
    return [round3(newPos), pt[1]];
  }
  if (axis === 'y' && Math.abs(pt[1] - oldPos) <= COINCIDENT_TOL) {
    return [pt[0], round3(newPos)];
  }
  return pt;
}

/**
 * Move a gridline to `newPos`. When `moveLinked` is true, also updates all walls,
 * beams, columns, and plate vertices lying on the gridline's old position.
 */
export function moveGridLine(
  model: BuildingModel,
  axis: 'x' | 'y',
  gridId: string,
  newPos: number,
  moveLinked = true,
): BuildingModel {
  const list = model.grids[axis];
  const target = list.find((g) => g.id === gridId);
  if (!target) return model;

  const oldPos = target.pos;
  const roundedNew = round3(newPos);
  const nextGrids = {
    x: axis === 'x' ? model.grids.x.map((g) => (g.id === gridId ? { ...g, pos: roundedNew } : g)) : model.grids.x,
    y: axis === 'y' ? model.grids.y.map((g) => (g.id === gridId ? { ...g, pos: roundedNew } : g)) : model.grids.y,
  };

  if (!moveLinked || Math.abs(roundedNew - oldPos) < 1e-6) {
    return { ...model, grids: nextGrids };
  }

  return {
    ...model,
    grids: nextGrids,
    plates: model.plates.map((plate) => ({
      ...plate,
      polygon: plate.polygon.map((pt) => shiftCoord(pt, axis, oldPos, roundedNew)),
      ...(plate.openings
        ? { openings: plate.openings.map((op) => op.map((pt) => shiftCoord(pt, axis, oldPos, roundedNew))) }
        : {}),
    })),
    walls: model.walls.map((w) => ({
      ...w,
      start: shiftCoord(w.start, axis, oldPos, roundedNew),
      end: shiftCoord(w.end, axis, oldPos, roundedNew),
    })),
    beams: model.beams.map((b) => ({
      ...b,
      start: shiftCoord(b.start, axis, oldPos, roundedNew),
      end: shiftCoord(b.end, axis, oldPos, roundedNew),
    })),
    columns: model.columns.map((c) => ({
      ...c,
      pos: shiftCoord(c.pos, axis, oldPos, roundedNew),
    })),
  };
}

export function updateWall(model: BuildingModel, wallId: string, patch: Partial<Wall>): BuildingModel {
  return {
    ...model,
    walls: model.walls.map((w) => {
      if (w.id !== wallId) return w;
      const merged: Wall = { ...w, ...patch };
      if (merged.top_elevation === undefined) delete merged.top_elevation;
      if (merged.grid_ref === undefined || merged.grid_ref === '') delete merged.grid_ref;
      return merged;
    }),
  };
}

export function deleteWall(model: BuildingModel, wallId: string): BuildingModel {
  return {
    ...model,
    walls: model.walls.filter((w) => w.id !== wallId),
  };
}

export function updateBeam(model: BuildingModel, beamId: string, patch: Partial<Beam>): BuildingModel {
  return {
    ...model,
    beams: model.beams.map((b) => (b.id === beamId ? { ...b, ...patch } : b)),
  };
}

export function updateColumn(model: BuildingModel, colId: string, patch: Partial<Column>): BuildingModel {
  return {
    ...model,
    columns: model.columns.map((c) => {
      if (c.id !== colId) return c;
      const merged: Column = { ...c, ...patch };
      if (merged.top_elevation === undefined) delete merged.top_elevation;
      return merged;
    }),
  };
}

export function updateLevel(model: BuildingModel, levelId: string, patch: Partial<Level>): BuildingModel {
  return {
    ...model,
    levels: model.levels.map((l) => (l.id === levelId ? { ...l, ...patch } : l)),
  };
}

export function updatePlate(model: BuildingModel, plateId: string, patch: Partial<Plate>): BuildingModel {
  return {
    ...model,
    plates: model.plates.map((p) => (p.id === plateId ? { ...p, ...patch } : p)),
  };
}
