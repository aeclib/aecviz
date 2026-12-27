import { describe, expect, it } from 'vitest';
import { validateBuildingModel } from '@aeclib/schema';
import { EXAMPLE_PRESETS } from '../app/src/examples';
import { deleteWall, moveGridLine, updateLevel, updateWall } from '../app/src/modelOps';

describe('app modelOps & example presets', () => {
  it('all built-in app presets pass strict @aeclib/schema validation', () => {
    for (const preset of EXAMPLE_PRESETS) {
      const res = validateBuildingModel(preset.model);
      expect(res.issues, `Preset ${preset.id} had issues`).toEqual([]);
      expect(res.valid).toBe(true);
    }
  });

  it('moveGridLine shifts grid and all coincident walls, beams, columns, and plates', () => {
    const model = EXAMPLE_PRESETS[0].model; // 2-Bedroom 907 SF: Grid 2 is at x=11
    const moved = moveGridLine(model, 'x', '2', 12.5, true);

    expect(moved.grids.x.find((g) => g.id === '2')?.pos).toBe(12.5);
    // Spine walls & beam & columns on x=11 should shift to x=12.5
    expect(moved.walls.find((w) => w.id === 'W_2_south')?.start[0]).toBe(12.5);
    expect(moved.walls.find((w) => w.id === 'W_2_south')?.end[0]).toBe(12.5);
    expect(moved.beams.find((b) => b.id === 'B_2_living')?.start[0]).toBe(12.5);
    expect(moved.columns.find((c) => c.id === 'C_2S')?.pos[0]).toBe(12.5);
    // Unrelated exterior wall on x=0 stays unchanged
    expect(moved.walls.find((w) => w.id === 'W_3_west')?.start[0]).toBe(0);
    expect(validateBuildingModel(moved).valid).toBe(true);
  });

  it('moveGridLine leaves elements untouched when moveLinked is false', () => {
    const model = EXAMPLE_PRESETS[0].model;
    const moved = moveGridLine(model, 'x', '2', 12.5, false);
    expect(moved.grids.x.find((g) => g.id === '2')?.pos).toBe(12.5);
    expect(moved.walls.find((w) => w.id === 'W_2_south')?.start[0]).toBe(11);
  });

  it('updateWall, deleteWall, and updateLevel preserve schema validity', () => {
    const model = EXAMPLE_PRESETS[0].model;
    const toggled = updateWall(model, 'W_B_bed_s', { structural_role: 'shear' });
    expect(toggled.walls.find((w) => w.id === 'W_B_bed_s')?.structural_role).toBe('shear');

    const raised = updateLevel(toggled, 'ROOF', { elevation: 10.0 });
    expect(raised.levels.find((l) => l.id === 'ROOF')?.elevation).toBe(10.0);

    const pruned = deleteWall(raised, 'W_bath_n');
    expect(pruned.walls.length).toBe(model.walls.length - 1);
    expect(validateBuildingModel(pruned).valid).toBe(true);
  });
});
