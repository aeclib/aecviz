export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Bounds3D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  /** Depth along camera look axis; larger = closer to viewer (drawn later). */
  depth: number;
}

export interface IsoCamera {
  azimuthDeg: number;
  elevationDeg: number;
  scale: number;
  originX: number;
  originY: number;
}

export type IsoCornerPreset = 'SW' | 'SE' | 'NE' | 'NW';

export const ISO_CORNER_ANGLES: Record<IsoCornerPreset, { azimuthDeg: number; elevationDeg: number }> = {
  SW: { azimuthDeg: 35, elevationDeg: 26 },
  SE: { azimuthDeg: -35, elevationDeg: 26 },
  NE: { azimuthDeg: -145, elevationDeg: 26 },
  NW: { azimuthDeg: 145, elevationDeg: 26 },
};

/**
 * Unit vector pointing from world origin toward the orthographic camera.
 * World convention: +X = East, +Y = North, +Z = Up.
 * Azimuth 0 looks from -Y toward +Y; positive azimuth rotates camera counter-clockwise around +Z.
 */
export function getCameraBasis(azimuthDeg: number, elevationDeg: number): {
  right: Vec3;
  up: Vec3;
  viewDir: Vec3;
} {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;

  const cosAz = Math.cos(az);
  const sinAz = Math.sin(az);
  const cosEl = Math.cos(el);
  const sinEl = Math.sin(el);

  const viewDir: Vec3 = {
    x: -sinAz * cosEl,
    y: -cosAz * cosEl,
    z: sinEl,
  };

  const right: Vec3 = {
    x: cosAz,
    y: -sinAz,
    z: 0,
  };

  const up: Vec3 = {
    x: sinAz * sinEl,
    y: cosAz * sinEl,
    z: cosEl,
  };

  return { right, up, viewDir };
}

export function dot3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function computeFaceNormal(vertices: Vec3[]): Vec3 {
  if (vertices.length < 3) return { x: 0, y: 0, z: 1 };
  const [p0, p1, p2] = vertices;
  const ux = p1.x - p0.x;
  const uy = p1.y - p0.y;
  const uz = p1.z - p0.z;
  const vx = p2.x - p0.x;
  const vy = p2.y - p0.y;
  const vz = p2.z - p0.z;

  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

export function isFaceFrontFacing(normal: Vec3, azimuthDeg: number, elevationDeg: number): boolean {
  const { viewDir } = getCameraBasis(azimuthDeg, elevationDeg);
  return dot3(normal, viewDir) > -0.02;
}

export function projectPoint(p: Vec3, cam: IsoCamera): ProjectedPoint {
  const { right, up, viewDir } = getCameraBasis(cam.azimuthDeg, cam.elevationDeg);
  const sx = cam.originX + dot3(p, right) * cam.scale;
  const sy = cam.originY - dot3(p, up) * cam.scale;
  const depth = dot3(p, viewDir);
  return {
    x: Math.round(sx * 100) / 100,
    y: Math.round(sy * 100) / 100,
    depth,
  };
}

export function projectPolygon(vertices: Vec3[], cam: IsoCamera): {
  pointsStr: string;
  avgDepth: number;
  centroid2D: { x: number; y: number };
} {
  let depthSum = 0;
  let cx = 0;
  let cy = 0;
  const parts: string[] = [];

  for (const v of vertices) {
    const pt = projectPoint(v, cam);
    parts.push(`${pt.x},${pt.y}`);
    depthSum += pt.depth;
    cx += pt.x;
    cy += pt.y;
  }

  const n = Math.max(1, vertices.length);
  return {
    pointsStr: parts.join(' '),
    avgDepth: depthSum / n,
    centroid2D: { x: cx / n, y: cy / n },
  };
}

/**
 * Legacy-compatible box camera fit (matches lateral-viz's autoFitIsoCamera signature).
 */
export function autoFitIsoCamera(
  L: number,
  B: number,
  totalH: number,
  azimuthDeg: number,
  elevationDeg: number,
  viewportW = 760,
  viewportH = 460,
): IsoCamera {
  const padX = Math.max(24, Math.min(40, Math.max(L, B) * 0.42));
  const hx = L / 2 + padX;
  const hy = B / 2 + padX;
  return autoFitBoundsCamera(
    { minX: -hx, maxX: hx, minY: -hy, maxY: hy, minZ: 0, maxZ: totalH + 6 },
    azimuthDeg,
    elevationDeg,
    viewportW,
    viewportH,
    36,
    5.2,
  );
}

/**
 * Compute an orthographic isometric camera that fits any arbitrary 3D Bounds3D
 * neatly inside the given SVG viewport.
 */
export function autoFitBoundsCamera(
  bounds: Bounds3D,
  azimuthDeg: number,
  elevationDeg: number,
  viewportW = 760,
  viewportH = 480,
  paddingPx = 48,
  maxScale = 14,
): IsoCamera {
  const corners: Vec3[] = [
    { x: bounds.minX, y: bounds.minY, z: bounds.minZ },
    { x: bounds.maxX, y: bounds.minY, z: bounds.minZ },
    { x: bounds.maxX, y: bounds.maxY, z: bounds.minZ },
    { x: bounds.minX, y: bounds.maxY, z: bounds.minZ },
    { x: bounds.minX, y: bounds.minY, z: bounds.maxZ },
    { x: bounds.maxX, y: bounds.minY, z: bounds.maxZ },
    { x: bounds.maxX, y: bounds.maxY, z: bounds.maxZ },
    { x: bounds.minX, y: bounds.maxY, z: bounds.maxZ },
  ];

  const unitCam: IsoCamera = { azimuthDeg, elevationDeg, scale: 1, originX: 0, originY: 0 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const c of corners) {
    const p = projectPoint(c, unitCam);
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const usableW = Math.max(40, viewportW - paddingPx * 2);
  const usableH = Math.max(40, viewportH - paddingPx * 2);
  const scale = Math.min(usableW / spanX, usableH / spanY, maxScale);

  const midX = 0.5 * (minX + maxX);
  const midY = 0.5 * (minY + maxY);

  return {
    azimuthDeg,
    elevationDeg,
    scale,
    originX: viewportW / 2 - midX * scale,
    originY: viewportH / 2 - midY * scale,
  };
}
