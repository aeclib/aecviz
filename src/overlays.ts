import type { PlanBounds2D } from './bounds';
import { escapeXml, round2 } from './format';
import type { BuildingScene3D, SceneFace } from './mesh';
import type { Bounds3D, IsoCamera, ProjectedPoint, Vec3 } from './projection';
import type { ElevationDirection } from './renderElevation';
import type { VizTheme } from './theme';

export interface FaceStyleOverride {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  fillOpacity?: number;
}

export type WorldOverlayPrimitive =
  | {
      kind: 'polygon';
      id?: string;
      points: Vec3[];
      fill?: string;
      fillOpacity?: number;
      stroke?: string;
      strokeWidth?: number;
      strokeDasharray?: string;
    }
  | {
      kind: 'line';
      id?: string;
      start: Vec3;
      end: Vec3;
      stroke?: string;
      strokeWidth?: number;
      strokeDasharray?: string;
      opacity?: number;
    }
  | {
      kind: 'arrow';
      id?: string;
      start: Vec3;
      end: Vec3;
      color?: string;
      strokeWidth?: number;
      headSize?: number;
      label?: string;
    }
  | {
      kind: 'label';
      id?: string;
      position: Vec3;
      text: string;
      color?: string;
      fontSize?: number;
      anchor?: 'start' | 'middle' | 'end';
    };

export interface IsoOverlayContext {
  camera: IsoCamera;
  bounds: Bounds3D;
  scene: BuildingScene3D;
  width: number;
  height: number;
  theme: VizTheme;
  project: (pt: Vec3) => ProjectedPoint;
  projectPolygon: (vertices: Vec3[]) => {
    pointsStr: string;
    avgDepth: number;
    centroid2D: { x: number; y: number };
  };
}

export interface PlanOverlayContext {
  bounds: PlanBounds2D;
  width: number;
  height: number;
  scale: number;
  theme: VizTheme;
  project: (pt: [number, number]) => { x: number; y: number };
  unproject: (px: number, py: number) => [number, number];
}

export interface ElevationOverlayContext {
  direction: ElevationDirection;
  bounds: Bounds3D;
  scene: BuildingScene3D;
  width: number;
  height: number;
  scale: number;
  theme: VizTheme;
  project: (pt: Vec3) => { x: number; y: number; depth: number };
}

function renderArrowSvg(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  strokeWidth: number,
  headSize: number,
  idAttr: string,
  label?: string,
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const parts: string[] = [];
  parts.push(`<g${idAttr}>`);
  parts.push(
    `  <line x1="${round2(x1)}" y1="${round2(y1)}" x2="${round2(x2)}" y2="${round2(y2)}" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" />`,
  );
  if (len > 1e-3) {
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    const bx = x2 - ux * headSize;
    const by = y2 - uy * headSize;
    const halfW = headSize * 0.48;
    const p1 = `${round2(x2)},${round2(y2)}`;
    const p2 = `${round2(bx + px * halfW)},${round2(by + py * halfW)}`;
    const p3 = `${round2(bx - px * halfW)},${round2(by - py * halfW)}`;
    parts.push(`  <polygon points="${p1} ${p2} ${p3}" fill="${color}" />`);
  }
  if (label) {
    const mx = round2((x1 + x2) / 2);
    const my = round2((y1 + y2) / 2 - 5);
    parts.push(
      `  <text x="${mx}" y="${my}" text-anchor="middle" font-size="10" font-weight="600" fill="${color}">${escapeXml(label)}</text>`,
    );
  }
  parts.push('</g>');
  return parts.join('\n');
}

/**
 * Render declarative world-space overlay primitives through any 3D->2D projection function.
 * Shared across Plan, Elevation, and 3D Isometric renderers.
 */
export function renderWorldOverlays(
  primitives: WorldOverlayPrimitive[],
  project3D: (pt: Vec3) => { x: number; y: number },
  theme: VizTheme,
): string {
  if (!primitives.length) return '';
  const parts: string[] = ['<g class="aecviz-world-overlays">'];

  for (const prim of primitives) {
    const idAttr = prim.id ? ` data-overlay-id="${escapeXml(prim.id)}"` : '';
    if (prim.kind === 'polygon') {
      const pts = prim.points
        .map((pt) => {
          const p = project3D(pt);
          return `${round2(p.x)},${round2(p.y)}`;
        })
        .join(' ');
      const fill = prim.fill ?? 'none';
      const fillOpacity = prim.fillOpacity !== undefined ? ` fill-opacity="${prim.fillOpacity}"` : '';
      const stroke = prim.stroke ?? theme.beamGravity;
      const strokeWidth = prim.strokeWidth ?? 1.5;
      const dash = prim.strokeDasharray ? ` stroke-dasharray="${escapeXml(prim.strokeDasharray)}"` : '';
      parts.push(
        `  <polygon${idAttr} points="${pts}" fill="${fill}"${fillOpacity} stroke="${stroke}" stroke-width="${strokeWidth}"${dash} />`,
      );
    } else if (prim.kind === 'line') {
      const p1 = project3D(prim.start);
      const p2 = project3D(prim.end);
      const stroke = prim.stroke ?? theme.beamGravity;
      const strokeWidth = prim.strokeWidth ?? 1.5;
      const dash = prim.strokeDasharray ? ` stroke-dasharray="${escapeXml(prim.strokeDasharray)}"` : '';
      const opacity = prim.opacity !== undefined ? ` opacity="${prim.opacity}"` : '';
      parts.push(
        `  <line${idAttr} x1="${round2(p1.x)}" y1="${round2(p1.y)}" x2="${round2(p2.x)}" y2="${round2(p2.y)}" stroke="${stroke}" stroke-width="${strokeWidth}"${dash}${opacity} />`,
      );
    } else if (prim.kind === 'arrow') {
      const p1 = project3D(prim.start);
      const p2 = project3D(prim.end);
      parts.push(
        renderArrowSvg(
          p1.x,
          p1.y,
          p2.x,
          p2.y,
          prim.color ?? theme.beamGravity,
          prim.strokeWidth ?? 1.8,
          prim.headSize ?? 7,
          idAttr,
          prim.label,
        ),
      );
    } else if (prim.kind === 'label') {
      const p = project3D(prim.position);
      const color = prim.color ?? theme.title;
      const fontSize = prim.fontSize ?? 10.5;
      const anchor = prim.anchor ?? 'middle';
      parts.push(
        `  <text${idAttr} x="${round2(p.x)}" y="${round2(p.y)}" text-anchor="${anchor}" font-size="${fontSize}" font-weight="600" fill="${color}">${escapeXml(prim.text)}</text>`,
      );
    }
  }

  parts.push('</g>');
  return parts.join('\n');
}

export type FaceStyleResolver = (face: SceneFace) => FaceStyleOverride | undefined;
