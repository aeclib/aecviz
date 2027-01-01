import { describe, expect, it } from 'vitest';
import type { BuildingModel } from '@aeclib/schema';
import { renderElevationSvg, renderIsoSvg, renderPlanSvg } from '../src';

const SAMPLE_MODEL: BuildingModel = {
  schema: 'aeclib.building/v0',
  units: 'ft',
  levels: [
    { id: 'L1', label: 'Level 1', elevation: 0 },
    { id: 'ROOF', label: 'Roof', elevation: 10 },
  ],
  grids: {
    x: [
      { id: 'A', pos: 0 },
      { id: 'B', pos: 30 },
    ],
    y: [
      { id: '1', pos: 0 },
      { id: '2', pos: 20 },
    ],
  },
  plates: [
    {
      id: 'floor_L1',
      level_id: 'L1',
      kind: 'floor',
      polygon: [
        [0, 0],
        [30, 0],
        [30, 20],
        [0, 20],
      ],
    },
    {
      id: 'roof_main',
      level_id: 'ROOF',
      kind: 'roof',
      polygon: [
        [0, 0],
        [30, 0],
        [30, 20],
        [0, 20],
      ],
      roof: { type: 'flat', pitch_deg: 0 },
    },
  ],
  walls: [
    { id: 'W_S', level_id: 'L1', start: [0, 0], end: [30, 0], role: 'exterior' },
    { id: 'W_N', level_id: 'L1', start: [30, 20], end: [0, 20], role: 'exterior' },
  ],
  beams: [],
  columns: [],
};

describe('domain-agnostic overlay & faceStyle hooks', () => {
  it('supports faceStyle, world overlays, and custom SVG hooks in renderIsoSvg', () => {
    const svg = renderIsoSvg(SAMPLE_MODEL, {
      faceStyle: (face) => (face.kind === 'roof' ? { fill: '#ff00aa', fillOpacity: 0.5 } : undefined),
      overlays: [
        {
          kind: 'arrow',
          id: 'force-1',
          start: { x: -5, y: 10, z: 10 },
          end: { x: 0, y: 10, z: 10 },
          color: '#f59e0b',
          label: '250 plf',
        },
      ],
      renderOverlay: (ctx) => {
        const pt = ctx.project({ x: 15, y: 10, z: 10 });
        return `<circle data-custom-pin="center" cx="${pt.x}" cy="${pt.y}" r="4" />`;
      },
    });

    expect(svg).toContain('fill="#ff00aa"');
    expect(svg).toContain('data-overlay-id="force-1"');
    expect(svg).toContain('250 plf');
    expect(svg).toContain('data-custom-pin="center"');
  });

  it('supports Plan project/unproject round-trip and diaphragm/framing overlays', () => {
    let roundTrip: [number, number] = [0, 0];
    const svg = renderPlanSvg(SAMPLE_MODEL, {
      overlays: [
        {
          kind: 'line',
          id: 'joist-1',
          start: { x: 2, y: 0, z: 0 },
          end: { x: 2, y: 20, z: 0 },
          stroke: '#0f766e',
        },
      ],
      renderUnderlay: (ctx) => {
        const p = ctx.project([12.5, 7.5]);
        roundTrip = ctx.unproject(p.x, p.y);
        return `<rect data-diaphragm="D1" x="${p.x}" y="${p.y}" width="10" height="10" />`;
      },
    });

    expect(roundTrip[0]).toBeCloseTo(12.5, 1);
    expect(roundTrip[1]).toBeCloseTo(7.5, 1);
    expect(svg).toContain('data-overlay-id="joist-1"');
    expect(svg).toContain('data-diaphragm="D1"');
  });

  it('supports faceStyle and renderOverlay in renderElevationSvg', () => {
    const svg = renderElevationSvg(SAMPLE_MODEL, {
      direction: 'south',
      faceStyle: (face) => (face.kind === 'wall' ? { fill: '#fef3c7' } : undefined),
      renderOverlay: (ctx) => {
        const p = ctx.project({ x: 0, y: 0, z: 10 });
        return `<text data-elev-tag="eave" x="${p.x}" y="${p.y}">Eave</text>`;
      },
    });

    expect(svg).toContain('fill="#fef3c7"');
    expect(svg).toContain('data-elev-tag="eave"');
  });
});
