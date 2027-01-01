import type { BuildingModel } from '@aeclib/schema';
import { escapeXml, formatFeetInches, round2 } from './format';
import { buildBuildingScene3D } from './mesh';
import {
  renderWorldOverlays,
  type ElevationOverlayContext,
  type FaceStyleResolver,
  type WorldOverlayPrimitive,
} from './overlays';
import type { Vec3 } from './projection';
import { resolveTheme, type VizTheme, type VizThemeMode } from './theme';

export type ElevationDirection = 'south' | 'north' | 'west' | 'east';

export interface ElevationRenderOptions {
  /** Side the viewer stands on looking toward the building (default: 'south', looking +Y). */
  direction?: ElevationDirection;
  width?: number;
  height?: number;
  theme?: VizThemeMode | VizTheme;
  showLevels?: boolean;
  showGrids?: boolean;
  showHeader?: boolean;
  title?: string;
  /** Optional per-face style override. */
  faceStyle?: FaceStyleResolver;
  /** Optional declarative world-space overlay primitives. */
  overlays?: WorldOverlayPrimitive[];
  /** Optional custom SVG markup rendered beneath building faces. */
  renderUnderlay?: (ctx: ElevationOverlayContext) => string;
  /** Optional custom SVG markup rendered above building faces & level markers. */
  renderOverlay?: (ctx: ElevationOverlayContext) => string;
}

function projectToElev(p: Vec3, dir: ElevationDirection): { u: number; v: number; depth: number } {
  if (dir === 'south') return { u: p.x, v: p.z, depth: -p.y };
  if (dir === 'north') return { u: -p.x, v: p.z, depth: p.y };
  if (dir === 'west') return { u: -p.y, v: p.z, depth: -p.x };
  return { u: p.y, v: p.z, depth: p.x };
}

export function renderElevationSvg(model: BuildingModel, options: ElevationRenderOptions = {}): string {
  const dir = options.direction ?? 'south';
  const width = options.width ?? 820;
  const height = options.height ?? 440;
  const theme = resolveTheme(options.theme);
  const showLevels = options.showLevels ?? true;
  const showGrids = options.showGrids ?? true;
  const showHeader = options.showHeader ?? true;

  const scene = buildBuildingScene3D(model);
  const b = scene.bounds;

  // Compute projected horizontal/vertical extents
  const corners: Vec3[] = [
    { x: b.minX, y: b.minY, z: b.minZ },
    { x: b.maxX, y: b.minY, z: b.minZ },
    { x: b.maxX, y: b.maxY, z: b.minZ },
    { x: b.minX, y: b.maxY, z: b.minZ },
    { x: b.minX, y: b.minY, z: b.maxZ },
    { x: b.maxX, y: b.maxY, z: b.maxZ },
  ];
  const projCorners = corners.map((c) => projectToElev(c, dir));
  const minU = Math.min(...projCorners.map((c) => c.u));
  const maxU = Math.max(...projCorners.map((c) => c.u));
  const minV = Math.min(...projCorners.map((c) => c.v));
  const maxV = Math.max(...projCorners.map((c) => c.v));

  const spanU = Math.max(1, maxU - minU);
  const spanV = Math.max(1, maxV - minV);

  const padLeft = 56;
  const padRight = showLevels ? 185 : 44;
  const padTop = showHeader ? 64 : 28;
  const padBottom = 56;
  const availW = Math.max(100, width - padLeft - padRight);
  const availH = Math.max(80, height - padTop - padBottom);
  const scale = Math.min(availW / spanU, availH / spanV);

  const drawW = spanU * scale;
  const drawH = spanV * scale;
  const offsetX = padLeft + (availW - drawW) / 2;
  const groundY = height - padBottom - (availH - drawH) / 2;

  const su = (u: number) => round2(offsetX + (u - minU) * scale);
  const sv = (v: number) => round2(groundY - (v - minV) * scale);

  const projectElev3D = (pt: Vec3) => {
    const p = projectToElev(pt, dir);
    return { x: su(p.u), y: sv(p.v), depth: p.depth };
  };

  const overlayCtx: ElevationOverlayContext = {
    direction: dir,
    bounds: b,
    scene,
    width,
    height,
    scale,
    theme,
    project: projectElev3D,
  };

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif">`,
  );
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${theme.bg}" />`);

  if (options.renderUnderlay) {
    const underlay = options.renderUnderlay(overlayCtx);
    if (underlay) parts.push(`<g class="custom-underlay">${underlay}</g>`);
  }

  if (showHeader) {
    const titleText = options.title ?? model.metadata?.title ?? 'Building Elevation';
    const dirLabel = dir.charAt(0).toUpperCase() + dir.slice(1);
    parts.push(
      `<text x="20" y="24" font-size="14" font-weight="600" fill="${theme.title}">${escapeXml(titleText)}</text>`,
    );
    parts.push(
      `<text x="20" y="40" font-size="11" fill="${theme.subtitle}">${dirLabel} Elevation • Max Height ${formatFeetInches(b.maxZ - b.minZ)}</text>`,
    );
  }

  // 1. Vertical Gridlines
  if (showGrids) {
    const grids = dir === 'south' || dir === 'north' ? model.grids.x : model.grids.y;
    const yTop = round2(sv(maxV) - 14);
    const yBot = round2(sv(minV) + 12);
    parts.push('<g class="grids">');
    for (const g of grids) {
      const uVal = dir === 'south' ? g.pos : dir === 'north' ? -g.pos : dir === 'west' ? -g.pos : g.pos;
      const x = su(uVal);
      parts.push(
        `  <line x1="${x}" y1="${yTop}" x2="${x}" y2="${yBot}" stroke="${theme.gridLine}" stroke-width="0.9" stroke-dasharray="6 4 2 4" opacity="0.7" />`,
      );
      parts.push(
        `  <circle cx="${x}" cy="${round2(yBot + 10)}" r="9" fill="${theme.gridBubbleFill}" stroke="${theme.gridBubbleStroke}" stroke-width="1" />`,
      );
      parts.push(
        `  <text x="${x}" y="${round2(yBot + 13.5)}" text-anchor="middle" font-size="9.5" font-weight="600" fill="${theme.gridBubbleText}">${escapeXml(g.id)}</text>`,
      );
    }
    parts.push('</g>');
  }

  // 2. Depth-sorted faces (back to front)
  const projectedFaces = scene.faces
    .filter((f) => f.kind === 'wall' || f.kind === 'roof' || f.kind === 'parapet')
    .map((face) => {
      const pts = face.vertices.map((v) => projectToElev(v, dir));
      const avgDepth = pts.reduce((acc, p) => acc + p.depth, 0) / Math.max(1, pts.length);
      return { face, pts, avgDepth };
    })
    .sort((a, bFace) => a.avgDepth - bFace.avgDepth);

  parts.push('<g class="faces">');
  for (const item of projectedFaces) {
    const ptsStr = item.pts.map((p) => `${su(p.u)},${sv(p.v)}`).join(' ');
    let fill =
      item.face.kind === 'roof'
        ? theme.roofFaceFill
        : item.face.kind === 'parapet'
          ? theme.parapetFill
          : theme.wallFaceFill;
    let stroke = item.face.kind === 'roof' ? theme.roofFaceStroke : theme.wallFaceStroke;
    let strokeWidth = 1.2;
    let opacityAttr = '';
    const custom = options.faceStyle?.(item.face);
    if (custom) {
      if (custom.fill !== undefined) fill = custom.fill;
      if (custom.stroke !== undefined) stroke = custom.stroke;
      if (custom.strokeWidth !== undefined) strokeWidth = custom.strokeWidth;
      if (custom.fillOpacity !== undefined) opacityAttr = ` fill-opacity="${custom.fillOpacity}"`;
    }
    parts.push(
      `  <polygon data-face-id="${escapeXml(item.face.id)}" points="${ptsStr}" fill="${fill}"${opacityAttr} stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round" />`,
    );
  }
  parts.push('</g>');

  // 3. Columns & Beams
  parts.push('<g class="framing">');
  for (const line of scene.lines) {
    if (line.kind !== 'column' && line.kind !== 'beam') continue;
    const p1 = projectToElev(line.start, dir);
    const p2 = projectToElev(line.end, dir);
    const stroke =
      line.kind === 'column'
        ? theme.columnFill
        : line.role === 'collector'
          ? theme.beamCollector
          : theme.beamGravity;
    parts.push(
      `  <line x1="${su(p1.u)}" y1="${sv(p1.v)}" x2="${su(p2.u)}" y2="${sv(p2.v)}" stroke="${stroke}" stroke-width="${line.kind === 'column' ? 2.6 : 2.2}" />`,
    );
  }
  parts.push('</g>');

  // 4. Ground Line & Level Datum Callouts
  const xLeft = round2(su(minU) - 24);
  const xRight = round2(su(maxU) + 24);
  parts.push(
    `<line x1="${xLeft}" y1="${sv(minV)}" x2="${xRight}" y2="${sv(minV)}" stroke="${theme.title}" stroke-width="1.5" />`,
  );

  if (showLevels) {
    parts.push('<g class="levels">');
    for (const lvl of model.levels) {
      const y = sv(lvl.elevation);
      parts.push(
        `  <line x1="${su(minU) - 10}" y1="${y}" x2="${round2(su(maxU) + 24)}" y2="${y}" stroke="${theme.dimLine}" stroke-width="0.85" stroke-dasharray="4 3" opacity="0.8" />`,
      );
      parts.push(
        `  <text x="${round2(su(maxU) + 30)}" y="${round2(y + 3.5)}" font-size="9.5" fill="${theme.dimText}">${escapeXml(lvl.id)} (${formatFeetInches(lvl.elevation)})</text>`,
      );
    }
    parts.push('</g>');
  }

  if (options.overlays?.length) {
    parts.push(renderWorldOverlays(options.overlays, projectElev3D, theme));
  }

  if (options.renderOverlay) {
    const overlay = options.renderOverlay(overlayCtx);
    if (overlay) parts.push(`<g class="custom-overlay">${overlay}</g>`);
  }

  parts.push('</svg>');
  return parts.join('\n');
}
