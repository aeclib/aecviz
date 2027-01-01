import type { BuildingModel, Wall } from '@aeclib/schema';
import { computePlanBounds } from './bounds';
import { escapeXml, formatFeetInches, round2 } from './format';
import {
  renderWorldOverlays,
  type PlanOverlayContext,
  type WorldOverlayPrimitive,
} from './overlays';
import { resolveTheme, type VizTheme, type VizThemeMode } from './theme';

export interface PlanRenderOptions {
  /** Filter elements to a specific level_id, or 'all' (default) to show the composite plan. */
  levelId?: string | 'all';
  width?: number;
  height?: number;
  theme?: VizThemeMode | VizTheme;
  showGridBubbles?: boolean;
  showDimensions?: boolean;
  showLabels?: boolean;
  showSpanArrows?: boolean;
  showLegend?: boolean;
  showHeader?: boolean;
  selectedId?: string | null;
  title?: string;
  /** Optional declarative world-space overlay primitives (projected in 2D Plan X/Y). */
  overlays?: WorldOverlayPrimitive[];
  /** Optional custom SVG markup rendered beneath plates/walls (e.g. diaphragm zones, joist bays). */
  renderUnderlay?: (ctx: PlanOverlayContext) => string;
  /** Optional custom SVG markup rendered above walls/framing/dimensions. */
  renderOverlay?: (ctx: PlanOverlayContext) => string;
}

function wallColor(wall: Wall, theme: VizTheme): { color: string; strokeWidth: number; dash?: string } {
  const sr = wall.structural_role;
  if (sr === 'shear') return { color: theme.wallShear, strokeWidth: 3.4 };
  if (sr === 'both') return { color: theme.wallExterior, strokeWidth: 3.6 };
  if (sr === 'bearing') return { color: theme.wallBearing, strokeWidth: 3.0 };
  if (sr === 'partition') return { color: theme.wallPartition, strokeWidth: 1.8, dash: '5 3' };
  return {
    color: wall.role === 'exterior' ? theme.wallExterior : theme.wallPartition,
    strokeWidth: wall.role === 'exterior' ? 3.2 : 2.0,
  };
}

export function renderPlanSvg(model: BuildingModel, options: PlanRenderOptions = {}): string {
  const width = options.width ?? 820;
  const height = options.height ?? 680;
  const theme = resolveTheme(options.theme);
  const levelId = options.levelId ?? 'all';
  const showGridBubbles = options.showGridBubbles ?? true;
  const showDimensions = options.showDimensions ?? true;
  const showLabels = options.showLabels ?? true;
  const showSpanArrows = options.showSpanArrows ?? true;
  const showLegend = options.showLegend ?? true;
  const showHeader = options.showHeader ?? true;

  const planBounds = computePlanBounds(model);

  const headerH = showHeader ? 44 : 8;
  const legendH = showLegend ? 36 : 0;
  const padLeft = showDimensions ? 98 : 56;
  const padRight = showGridBubbles ? 54 : 36;
  const padTop = headerH + (showGridBubbles ? 44 : 24);
  const padBottom = legendH + (showDimensions ? 82 : 44);

  const availW = Math.max(100, width - padLeft - padRight);
  const availH = Math.max(100, height - padTop - padBottom);
  const scale = Math.min(availW / planBounds.width, availH / planBounds.depth);

  const drawW = planBounds.width * scale;
  const drawH = planBounds.depth * scale;
  const offsetX = padLeft + (availW - drawW) / 2;
  const offsetY = padTop + (availH - drawH) / 2;

  const sx = (xFt: number) => round2(offsetX + (xFt - planBounds.minX) * scale);
  const sy = (yFt: number) => round2(offsetY + (planBounds.maxY - yFt) * scale);

  const overlayCtx: PlanOverlayContext = {
    bounds: planBounds,
    width,
    height,
    scale,
    theme,
    project: ([xFt, yFt]) => ({ x: sx(xFt), y: sy(yFt) }),
    unproject: (px, py) => [
      round2(planBounds.minX + (px - offsetX) / scale),
      round2(planBounds.maxY - (py - offsetY) / scale),
    ],
  };

  const plates = levelId === 'all' ? model.plates : model.plates.filter((p) => p.level_id === levelId);
  const walls = levelId === 'all' ? model.walls : model.walls.filter((w) => w.level_id === levelId);
  const beams = levelId === 'all' ? model.beams : model.beams.filter((b) => b.level_id === levelId);
  const columns = levelId === 'all' ? model.columns : model.columns.filter((c) => c.level_id === levelId);

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif">`,
  );
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${theme.bg}" />`);

  if (options.renderUnderlay) {
    const underlay = options.renderUnderlay(overlayCtx);
    if (underlay) parts.push(`<g class="custom-underlay">${underlay}</g>`);
  }

  // Header
  if (showHeader) {
    const titleText = options.title ?? model.metadata?.title ?? 'Building Plan';
    const subtitle = `Plan View • ${levelId === 'all' ? 'All Levels' : levelId} • ${formatFeetInches(planBounds.width)} × ${formatFeetInches(planBounds.depth)}`;
    parts.push(
      `<text x="20" y="24" font-size="14" font-weight="600" fill="${theme.title}">${escapeXml(titleText)}</text>`,
    );
    parts.push(
      `<text x="20" y="40" font-size="11" fill="${theme.subtitle}">${escapeXml(subtitle)}</text>`,
    );
  }

  // 1. Plates (floors first, then roofs/canopies)
  const orderedPlates = [...plates].sort((a, b) => (a.kind === 'floor' ? -1 : b.kind === 'floor' ? 1 : 0));
  parts.push('<g class="plates">');
  for (const plate of orderedPlates) {
    const pts = plate.polygon.map(([x, y]) => `${sx(x)},${sy(y)}`).join(' ');
    const fill =
      plate.kind === 'floor'
        ? theme.plateFloorFill
        : plate.kind === 'roof'
          ? theme.plateRoofFill
          : theme.plateCanopyFill;
    parts.push(
      `  <polygon data-plate-id="${escapeXml(plate.id)}" points="${pts}" fill="${fill}" stroke="${theme.plateStroke}" stroke-width="1" />`,
    );

    if (plate.openings) {
      for (const op of plate.openings) {
        const optsPts = op.map(([x, y]) => `${sx(x)},${sy(y)}`).join(' ');
        parts.push(
          `  <polygon points="${optsPts}" fill="${theme.openingFill}" stroke="${theme.plateStroke}" stroke-width="1" stroke-dasharray="4 3" />`,
        );
      }
    }

    // Span direction double-arrow & subtle plate ID at centroid
    const xs = plate.polygon.map((p) => p[0]);
    const ys = plate.polygon.map((p) => p[1]);
    const cx = sx(0.5 * (Math.min(...xs) + Math.max(...xs)));
    const cy = sy(0.5 * (Math.min(...ys) + Math.max(...ys)));

    if (showSpanArrows && plate.span_dir) {
      const half = Math.min(26, Math.min(drawW, drawH) * 0.14);
      if (plate.span_dir === 'x') {
        parts.push(
          `  <line x1="${round2(cx - half)}" y1="${cy}" x2="${round2(cx + half)}" y2="${cy}" stroke="${theme.mutedText}" stroke-width="1.1" opacity="0.7" />`,
        );
        parts.push(
          `  <polyline points="${round2(cx - half + 5)},${round2(cy - 3.5)} ${round2(cx - half)},${cy} ${round2(cx - half + 5)},${round2(cy + 3.5)}" fill="none" stroke="${theme.mutedText}" stroke-width="1.1" opacity="0.7" />`,
        );
        parts.push(
          `  <polyline points="${round2(cx + half - 5)},${round2(cy - 3.5)} ${round2(cx + half)},${cy} ${round2(cx + half - 5)},${round2(cy + 3.5)}" fill="none" stroke="${theme.mutedText}" stroke-width="1.1" opacity="0.7" />`,
        );
      } else {
        parts.push(
          `  <line x1="${cx}" y1="${round2(cy - half)}" x2="${cx}" y2="${round2(cy + half)}" stroke="${theme.mutedText}" stroke-width="1.1" opacity="0.7" />`,
        );
        parts.push(
          `  <polyline points="${round2(cx - 3.5)},${round2(cy - half + 5)} ${cx},${round2(cy - half)} ${round2(cx + 3.5)},${round2(cy - half + 5)}" fill="none" stroke="${theme.mutedText}" stroke-width="1.1" opacity="0.7" />`,
        );
        parts.push(
          `  <polyline points="${round2(cx - 3.5)},${round2(cy + half - 5)} ${cx},${round2(cy + half)} ${round2(cx + 3.5)},${round2(cy + half - 5)}" fill="none" stroke="${theme.mutedText}" stroke-width="1.1" opacity="0.7" />`,
        );
      }
    }

    if (showLabels) {
      parts.push(
        `  <text x="${cx}" y="${round2(cy - (plate.span_dir ? 10 : 0))}" text-anchor="middle" font-size="9.5" fill="${theme.mutedText}">${escapeXml(plate.id)}</text>`,
      );
    }
  }
  parts.push('</g>');

  // 2. Gridlines & Bubbles
  const topEdge = sy(planBounds.maxY);
  const botEdge = sy(planBounds.minY);
  const leftEdge = sx(planBounds.minX);
  const rightEdge = sx(planBounds.maxX);
  const ext = 18;
  const bubbleR = 10;

  parts.push('<g class="grids">');
  const sortedX = [...model.grids.x].sort((a, b) => a.pos - b.pos);
  const sortedY = [...model.grids.y].sort((a, b) => a.pos - b.pos);

  for (const gx of sortedX) {
    const x = sx(gx.pos);
    const yTop = round2(topEdge - ext);
    const yBot = round2(botEdge + ext);
    parts.push(
      `  <line x1="${x}" y1="${yTop}" x2="${x}" y2="${yBot}" stroke="${theme.gridLine}" stroke-width="0.9" stroke-dasharray="8 4 2 4" opacity="0.8" />`,
    );
    if (showGridBubbles) {
      const cyTop = round2(yTop - bubbleR);
      const isSel = options.selectedId === `grid-x-${gx.id}`;
      parts.push(
        `  <g data-grid-axis="x" data-grid-id="${escapeXml(gx.id)}" style="cursor:pointer">`,
        `    <circle cx="${x}" cy="${cyTop}" r="${bubbleR}" fill="${isSel ? '#2563eb' : theme.gridBubbleFill}" stroke="${isSel ? '#2563eb' : theme.gridBubbleStroke}" stroke-width="${isSel ? 2 : 1.1}" />`,
        `    <text x="${x}" y="${round2(cyTop + 3.5)}" text-anchor="middle" font-size="10" font-weight="600" fill="${isSel ? '#ffffff' : theme.gridBubbleText}">${escapeXml(gx.id)}</text>`,
        `  </g>`,
      );
    }
  }

  for (const gy of sortedY) {
    const y = sy(gy.pos);
    const xLeft = round2(leftEdge - ext);
    const xRight = round2(rightEdge + ext);
    parts.push(
      `  <line x1="${xLeft}" y1="${y}" x2="${xRight}" y2="${y}" stroke="${theme.gridLine}" stroke-width="0.9" stroke-dasharray="8 4 2 4" opacity="0.8" />`,
    );
    if (showGridBubbles) {
      const cxRight = round2(xRight + bubbleR);
      const isSel = options.selectedId === `grid-y-${gy.id}`;
      parts.push(
        `  <g data-grid-axis="y" data-grid-id="${escapeXml(gy.id)}" style="cursor:pointer">`,
        `    <circle cx="${cxRight}" cy="${y}" r="${bubbleR}" fill="${isSel ? '#2563eb' : theme.gridBubbleFill}" stroke="${isSel ? '#2563eb' : theme.gridBubbleStroke}" stroke-width="${isSel ? 2 : 1.1}" />`,
        `    <text x="${cxRight}" y="${round2(y + 3.5)}" text-anchor="middle" font-size="10" font-weight="600" fill="${isSel ? '#ffffff' : theme.gridBubbleText}">${escapeXml(gy.id)}</text>`,
        `  </g>`,
      );
    }
  }
  parts.push('</g>');

  // 3. Walls
  parts.push('<g class="walls">');
  for (const wall of walls) {
    const style = wallColor(wall, theme);
    const isSel = options.selectedId === `wall-${wall.id}`;
    const x1 = sx(wall.start[0]);
    const y1 = sy(wall.start[1]);
    const x2 = sx(wall.end[0]);
    const y2 = sy(wall.end[1]);
    const dashAttr = style.dash ? ` stroke-dasharray="${style.dash}"` : '';
    if (isSel) {
      parts.push(
        `  <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#2563eb" stroke-width="${style.strokeWidth + 5}" stroke-linecap="round" opacity="0.35" />`,
      );
    }
    parts.push(
      `  <line data-wall-id="${escapeXml(wall.id)}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${isSel ? '#2563eb' : style.color}" stroke-width="${isSel ? style.strokeWidth + 1.2 : style.strokeWidth}" stroke-linecap="square"${dashAttr} style="cursor:pointer" />`,
      `  <line data-wall-id="${escapeXml(wall.id)}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="transparent" stroke-width="12" style="cursor:pointer" />`,
    );
  }
  parts.push('</g>');

  // 4. Beams
  if (beams.length > 0) {
    parts.push('<g class="beams">');
    for (const beam of beams) {
      const isSel = options.selectedId === `beam-${beam.id}`;
      const x1 = sx(beam.start[0]);
      const y1 = sy(beam.start[1]);
      const x2 = sx(beam.end[0]);
      const y2 = sy(beam.end[1]);
      const color = isSel ? '#2563eb' : beam.role === 'collector' ? theme.beamCollector : theme.beamGravity;
      const dash = beam.role === 'collector' ? '6 3' : '8 2';
      parts.push(
        `  <line data-beam-id="${escapeXml(beam.id)}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${isSel ? 3.8 : 2.4}" stroke-dasharray="${dash}" style="cursor:pointer" />`,
        `  <line data-beam-id="${escapeXml(beam.id)}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="transparent" stroke-width="12" style="cursor:pointer" />`,
      );
    }
    parts.push('</g>');
  }

  // 5. Columns
  if (columns.length > 0) {
    parts.push('<g class="columns">');
    for (const col of columns) {
      const isSel = options.selectedId === `column-${col.id}`;
      const cx = sx(col.pos[0]);
      const cy = sy(col.pos[1]);
      const sz = isSel ? 9 : 7;
      parts.push(
        `  <rect data-column-id="${escapeXml(col.id)}" x="${round2(cx - sz / 2)}" y="${round2(cy - sz / 2)}" width="${sz}" height="${sz}" fill="${isSel ? '#2563eb' : theme.columnFill}" stroke="${theme.columnStroke}" stroke-width="1.4" style="cursor:pointer" />`,
      );
      if (showLabels) {
        parts.push(
          `  <text x="${round2(cx + 7)}" y="${round2(cy - 6)}" font-size="9" font-weight="600" fill="${isSel ? '#2563eb' : theme.title}">${escapeXml(col.id)}</text>`,
        );
      }
    }
    parts.push('</g>');
  }

  // 6. Grid Dimension Chains (Bottom for X-grids, Left for Y-grids)
  if (showDimensions) {
    parts.push('<g class="dimensions">');
    const drawDimH = (xA: number, xB: number, yDim: number, label: string) => {
      parts.push(`  <line x1="${xA}" y1="${yDim}" x2="${xB}" y2="${yDim}" stroke="${theme.dimLine}" stroke-width="0.9" />`);
      parts.push(
        `  <line x1="${round2(xA - 3)}" y1="${round2(yDim + 3)}" x2="${round2(xA + 3)}" y2="${round2(yDim - 3)}" stroke="${theme.dimLine}" stroke-width="1.2" />`,
      );
      parts.push(
        `  <line x1="${round2(xB - 3)}" y1="${round2(yDim + 3)}" x2="${round2(xB + 3)}" y2="${round2(yDim - 3)}" stroke="${theme.dimLine}" stroke-width="1.2" />`,
      );
      parts.push(
        `  <text x="${round2((xA + xB) / 2)}" y="${round2(yDim - 4)}" text-anchor="middle" font-size="9.5" fill="${theme.dimText}">${escapeXml(label)}</text>`,
      );
    };

    const drawDimV = (yA: number, yB: number, xDim: number, label: string) => {
      parts.push(`  <line x1="${xDim}" y1="${yA}" x2="${xDim}" y2="${yB}" stroke="${theme.dimLine}" stroke-width="0.9" />`);
      parts.push(
        `  <line x1="${round2(xDim - 3)}" y1="${round2(yA + 3)}" x2="${round2(xDim + 3)}" y2="${round2(yA - 3)}" stroke="${theme.dimLine}" stroke-width="1.2" />`,
      );
      parts.push(
        `  <line x1="${round2(xDim - 3)}" y1="${round2(yB + 3)}" x2="${round2(xDim + 3)}" y2="${round2(yB - 3)}" stroke="${theme.dimLine}" stroke-width="1.2" />`,
      );
      const midY = round2((yA + yB) / 2);
      parts.push(
        `  <text x="${round2(xDim - 5)}" y="${midY}" text-anchor="middle" font-size="9.5" fill="${theme.dimText}" transform="rotate(-90 ${round2(xDim - 5)} ${midY})">${escapeXml(label)}</text>`,
      );
    };

    if (sortedX.length >= 2) {
      const yBay = round2(botEdge + 34);
      for (let i = 0; i < sortedX.length - 1; i++) {
        const span = sortedX[i + 1].pos - sortedX[i].pos;
        drawDimH(sx(sortedX[i].pos), sx(sortedX[i + 1].pos), yBay, formatFeetInches(span));
      }
      if (sortedX.length > 2) {
        const total = sortedX[sortedX.length - 1].pos - sortedX[0].pos;
        drawDimH(sx(sortedX[0].pos), sx(sortedX[sortedX.length - 1].pos), round2(yBay + 22), formatFeetInches(total));
      }
    }

    if (sortedY.length >= 2) {
      const xBay = round2(leftEdge - 36);
      for (let i = 0; i < sortedY.length - 1; i++) {
        const span = sortedY[i + 1].pos - sortedY[i].pos;
        drawDimV(sy(sortedY[i].pos), sy(sortedY[i + 1].pos), xBay, formatFeetInches(span));
      }
      if (sortedY.length > 2) {
        const total = sortedY[sortedY.length - 1].pos - sortedY[0].pos;
        drawDimV(sy(sortedY[0].pos), sy(sortedY[sortedY.length - 1].pos), round2(xBay - 24), formatFeetInches(total));
      }
    }
    parts.push('</g>');
  }

  // 7. Legend
  if (showLegend) {
    const ly = height - 18;
    const items: Array<{ label: string; color: string; dash?: string; square?: boolean }> = [
      { label: 'Exterior / Both', color: theme.wallExterior },
      { label: 'Shear Wall', color: theme.wallShear },
      { label: 'Bearing Wall', color: theme.wallBearing },
      { label: 'Partition', color: theme.wallPartition, dash: '4 2' },
      { label: 'Gravity Beam', color: theme.beamGravity, dash: '6 2' },
      { label: 'Collector', color: theme.beamCollector, dash: '5 3' },
      { label: 'Column', color: theme.columnFill, square: true },
    ];
    parts.push('<g class="legend">');
    let lx = 20;
    for (const item of items) {
      if (item.square) {
        parts.push(
          `  <rect x="${lx}" y="${ly - 7}" width="7" height="7" fill="${item.color}" stroke="${theme.columnStroke}" stroke-width="0.8" />`,
        );
        lx += 12;
      } else {
        const dashAttr = item.dash ? ` stroke-dasharray="${item.dash}"` : '';
        parts.push(
          `  <line x1="${lx}" y1="${ly - 3.5}" x2="${lx + 16}" y2="${ly - 3.5}" stroke="${item.color}" stroke-width="2.6"${dashAttr} />`,
        );
        lx += 21;
      }
      parts.push(`  <text x="${lx}" y="${ly}" font-size="9.5" fill="${theme.subtitle}">${escapeXml(item.label)}</text>`);
      lx += item.label.length * 5.8 + 16;
    }
    parts.push('</g>');
  }

  if (options.overlays?.length) {
    parts.push(renderWorldOverlays(options.overlays, (pt) => ({ x: sx(pt.x), y: sy(pt.y) }), theme));
  }

  if (options.renderOverlay) {
    const overlay = options.renderOverlay(overlayCtx);
    if (overlay) parts.push(`<g class="custom-overlay">${overlay}</g>`);
  }

  parts.push('</svg>');
  return parts.join('\n');
}
