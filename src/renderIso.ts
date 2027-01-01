import type { BuildingModel } from '@aeclib/schema';
import { escapeXml, formatFeetInches, round2 } from './format';
import { buildBuildingScene3D } from './mesh';
import {
  renderWorldOverlays,
  type FaceStyleResolver,
  type IsoOverlayContext,
  type WorldOverlayPrimitive,
} from './overlays';
import {
  ISO_CORNER_ANGLES,
  autoFitBoundsCamera,
  projectPoint,
  projectPolygon,
  type IsoCornerPreset,
} from './projection';
import { resolveTheme, type VizTheme, type VizThemeMode } from './theme';

export interface IsoRenderOptions {
  corner?: IsoCornerPreset;
  azimuthDeg?: number;
  elevationDeg?: number;
  width?: number;
  height?: number;
  theme?: VizThemeMode | VizTheme;
  showGrids?: boolean;
  showInteriorWalls?: boolean;
  showHeader?: boolean;
  selectedId?: string | null;
  title?: string;
  /** Optional per-face style override (e.g. heatmaps, utilization, zones). */
  faceStyle?: FaceStyleResolver;
  /** Optional declarative world-space overlay primitives (projected via active IsoCamera). */
  overlays?: WorldOverlayPrimitive[];
  /** Optional custom SVG markup rendered beneath building faces. */
  renderUnderlay?: (ctx: IsoOverlayContext) => string;
  /** Optional custom SVG markup rendered above building faces & framing. */
  renderOverlay?: (ctx: IsoOverlayContext) => string;
}

export function renderIsoSvg(model: BuildingModel, options: IsoRenderOptions = {}): string {
  const width = options.width ?? 820;
  const height = options.height ?? 540;
  const theme = resolveTheme(options.theme);
  const preset = ISO_CORNER_ANGLES[options.corner ?? 'SW'];
  const azimuthDeg = options.azimuthDeg ?? preset.azimuthDeg;
  const elevationDeg = options.elevationDeg ?? preset.elevationDeg;
  const showGrids = options.showGrids ?? true;
  const showInteriorWalls = options.showInteriorWalls ?? true;
  const showHeader = options.showHeader ?? true;

  const scene = buildBuildingScene3D(model);
  const b = scene.bounds;
  const padXY = Math.max(3, Math.min(8, Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.14));
  const fitBounds = {
    minX: b.minX - padXY,
    maxX: b.maxX + padXY,
    minY: b.minY - padXY,
    maxY: b.maxY + padXY,
    minZ: b.minZ,
    maxZ: b.maxZ + 1,
  };

  const headerOffset = showHeader ? 44 : 0;
  const cam = autoFitBoundsCamera(fitBounds, azimuthDeg, elevationDeg, width, height - headerOffset, 44, 16);
  cam.originY += headerOffset / 2;

  const overlayCtx: IsoOverlayContext = {
    camera: cam,
    bounds: b,
    scene,
    width,
    height,
    theme,
    project: (pt) => projectPoint(pt, cam),
    projectPolygon: (verts) => projectPolygon(verts, cam),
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
    const titleText = options.title ?? model.metadata?.title ?? '3D Isometric Model';
    const subtitle = `3D Isometric (${options.corner ?? 'Custom'} • az ${azimuthDeg}°, el ${elevationDeg}°) • ${formatFeetInches(b.maxX - b.minX)} × ${formatFeetInches(b.maxY - b.minY)} × ${formatFeetInches(b.maxZ - b.minZ)}`;
    parts.push(
      `<text x="20" y="24" font-size="14" font-weight="600" fill="${theme.title}">${escapeXml(titleText)}</text>`,
    );
    parts.push(
      `<text x="20" y="40" font-size="11" fill="${theme.subtitle}">${escapeXml(subtitle)}</text>`,
    );
  }

  // 1. Base-plane gridlines & labels
  if (showGrids) {
    parts.push('<g class="grids-3d">');
    for (const line of scene.lines) {
      if (line.kind !== 'grid_x' && line.kind !== 'grid_y') continue;
      const p1 = projectPoint(line.start, cam);
      const p2 = projectPoint(line.end, cam);
      parts.push(
        `  <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${theme.gridLine}" stroke-width="0.9" stroke-dasharray="6 4 2 4" opacity="0.7" />`,
      );
      if (line.label) {
        const axis = line.kind === 'grid_x' ? 'x' : 'y';
        const isSel = options.selectedId === `grid-${axis}-${line.label}`;
        const lblPt = line.kind === 'grid_x' ? p1 : p2;
        parts.push(
          `  <g data-grid-axis="${axis}" data-grid-id="${escapeXml(line.label)}" style="cursor:pointer">`,
          `    <circle cx="${lblPt.x}" cy="${lblPt.y}" r="8.5" fill="${isSel ? '#2563eb' : theme.gridBubbleFill}" stroke="${isSel ? '#2563eb' : theme.gridBubbleStroke}" stroke-width="${isSel ? 2 : 1}" />`,
          `    <text x="${lblPt.x}" y="${round2(lblPt.y + 3.2)}" text-anchor="middle" font-size="9" font-weight="600" fill="${isSel ? '#ffffff' : theme.gridBubbleText}">${escapeXml(line.label)}</text>`,
          `  </g>`,
        );
      }
    }
    parts.push('</g>');
  }

  // 2. Depth-sorted faces (painter's algorithm: smaller avgDepth drawn first)
  const visibleFaces = scene.faces
    .filter((f) => showInteriorWalls || f.kind !== 'wall' || f.role !== 'interior')
    .map((face) => ({
      face,
      proj: projectPolygon(face.vertices, cam),
    }))
    .sort((a, bFace) => a.proj.avgDepth - bFace.proj.avgDepth);

  parts.push('<g class="faces-3d">');
  for (const { face, proj } of visibleFaces) {
    let fill = theme.wallFaceFill;
    let stroke = theme.wallFaceStroke;
    let opacity = '0.88';
    let strokeWidth = 1.15;
    const isSel = options.selectedId === face.id;

    if (face.kind === 'plate') {
      fill = theme.plateFloorFill;
      stroke = theme.plateStroke;
      opacity = '0.78';
    } else if (face.kind === 'roof') {
      fill = theme.roofFaceFill;
      stroke = theme.roofFaceStroke;
      opacity = '0.86';
    } else if (face.kind === 'parapet') {
      fill = theme.parapetFill;
      stroke = theme.wallFaceStroke;
      opacity = '0.9';
    } else if (face.kind === 'wall') {
      if (face.structuralRole === 'shear') {
        fill = 'rgba(220, 38, 38, 0.22)';
        stroke = theme.wallShear;
      } else if (face.structuralRole === 'bearing') {
        fill = 'rgba(2, 132, 199, 0.18)';
        stroke = theme.wallBearing;
      } else if (face.role === 'interior') {
        opacity = '0.45';
      }
    }

    const customStyle = options.faceStyle?.(face);
    if (customStyle) {
      if (customStyle.fill !== undefined) fill = customStyle.fill;
      if (customStyle.stroke !== undefined) stroke = customStyle.stroke;
      if (customStyle.fillOpacity !== undefined) opacity = String(customStyle.fillOpacity);
      if (customStyle.strokeWidth !== undefined) strokeWidth = customStyle.strokeWidth;
    }

    if (isSel) {
      fill = 'rgba(37, 99, 235, 0.34)';
      stroke = '#2563eb';
      opacity = '0.95';
      strokeWidth = 2.4;
    }

    const wallAttr = face.kind === 'wall' && face.id.startsWith('wall-')
      ? ` data-wall-id="${escapeXml(face.id.slice(5))}" style="cursor:pointer"`
      : '';
    parts.push(
      `  <polygon data-face-id="${escapeXml(face.id)}"${wallAttr} points="${proj.pointsStr}" fill="${fill}" fill-opacity="${opacity}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round" />`,
    );
  }
  parts.push('</g>');

  // 3. Columns & Beams
  const framing = scene.lines.filter((l) => l.kind === 'column' || l.kind === 'beam');
  if (framing.length > 0) {
    parts.push('<g class="framing-3d">');
    for (const line of framing) {
      const p1 = projectPoint(line.start, cam);
      const p2 = projectPoint(line.end, cam);
      const isCol = line.kind === 'column';
      const itemId = isCol ? line.id.replace(/^col-/, '') : line.id.replace(/^beam-/, '');
      const isSel = options.selectedId === (isCol ? `column-${itemId}` : `beam-${itemId}`);
      const color = isSel
        ? '#2563eb'
        : isCol
          ? theme.columnFill
          : line.role === 'collector'
            ? theme.beamCollector
            : theme.beamGravity;
      const dash = !isCol && line.role === 'collector' ? ' stroke-dasharray="6 3"' : '';
      const dataAttr = isCol
        ? ` data-column-id="${escapeXml(itemId)}"`
        : ` data-beam-id="${escapeXml(itemId)}"`;
      parts.push(
        `  <line data-member-id="${escapeXml(line.id)}"${dataAttr} x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${color}" stroke-width="${isSel ? 4.2 : isCol ? 2.8 : 2.3}" stroke-linecap="round"${dash} style="cursor:pointer" />`,
      );
    }
    parts.push('</g>');
  }

  if (options.overlays?.length) {
    parts.push(renderWorldOverlays(options.overlays, (pt) => projectPoint(pt, cam), theme));
  }

  if (options.renderOverlay) {
    const overlay = options.renderOverlay(overlayCtx);
    if (overlay) parts.push(`<g class="custom-overlay">${overlay}</g>`);
  }

  parts.push('</svg>');
  return parts.join('\n');
}
