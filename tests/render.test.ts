import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validateBuildingModel } from '@aeclib/schema';
import { formatFeetInches, renderElevationSvg, renderIsoSvg, renderPlanSvg } from '../src/index';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_EXAMPLES = path.resolve(__dirname, '../../schema/examples');

function loadFixture(name: string) {
  const raw = JSON.parse(fs.readFileSync(path.join(SCHEMA_EXAMPLES, name), 'utf-8'));
  const res = validateBuildingModel(raw);
  if (!res.valid || !res.model) throw new Error(`Fixture ${name} invalid`);
  return res.model;
}

describe('SVG renderers', () => {
  it('formats decimal feet into architectural feet-inches', () => {
    expect(formatFeetInches(12.75)).toBe(`12'-9"`);
    expect(formatFeetInches(37.333)).toBe(`37'-4"`);
    expect(formatFeetInches(0)).toBe(`0'-0"`);
  });

  it('renders valid Plan, Elevation, and 3D Iso SVGs for oregon-dadu-2br', () => {
    const model = loadFixture('oregon-dadu-2br.json');

    const planSvg = renderPlanSvg(model);
    expect(planSvg).toContain('<svg ');
    expect(planSvg).toContain('</svg>');
    expect(planSvg).toContain('data-plate-id="roof_core"');
    expect(planSvg).toContain('data-wall-id="W_B_spine"');
    expect(planSvg).toContain('data-column-id="C_A1"');
    expect(planSvg).toContain('data-beam-id="B_patio_west"');
    expect(planSvg).toContain(`29&apos;-0&quot;`);

    const elevSvg = renderElevationSvg(model, { direction: 'south' });
    expect(elevSvg).toContain('<svg ');
    expect(elevSvg).toContain('South Elevation');
    expect(elevSvg).toContain('ROOF_LOW');

    const isoSvg = renderIsoSvg(model, { corner: 'SW', theme: 'dark' });
    expect(isoSvg).toContain('<svg ');
    expect(isoSvg).toContain('data-face-id="roof-roof_core"');
    expect(isoSvg).toContain('data-member-id="col-C_A1"');

    // showHeader: false omits canvas title/subtitle for embedded app use
    const cleanPlan = renderPlanSvg(model, { showHeader: false });
    expect(cleanPlan).not.toContain('Plan View');
    const cleanIso = renderIsoSvg(model, { showHeader: false });
    expect(cleanIso).not.toContain('3D Isometric (');
  });

  it('renders valid Plan, Elevation, and 3D Iso SVGs for box-3s-gable', () => {
    const model = loadFixture('box-3s-gable.json');

    expect(renderPlanSvg(model, { levelId: 'L1' })).toContain('data-wall-id="W_L1_S"');
    expect(renderElevationSvg(model, { direction: 'west' })).toContain('West Elevation');
    expect(renderIsoSvg(model, { corner: 'SE' })).toContain('data-face-id="roof-roof_main-s"');
  });
});
