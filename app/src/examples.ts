import type { BuildingModel } from '@aeclib/schema';

export interface ExamplePreset {
  id: string;
  label: string;
  model: BuildingModel;
}

export const EXAMPLE_PRESETS: ExamplePreset[] = [
  {
    id: '2br-907sf',
    label: '2-Bedroom Unit (907 SF)',
    model: {
      schema: 'aeclib.building/v0',
      units: 'ft',
      metadata: {
        title: '2 Bedroom Unit (907 SF)',
        source: 'screenshot',
        notes: '22x40 grid box with discontinuous Grid 2 interior spine and gravity transfer beam across Kitchen/Living.',
      },
      levels: [
        { id: 'L1', label: 'Level 1', elevation: 0 },
        { id: 'ROOF', label: 'Roof Eave', elevation: 9 },
      ],
      grids: {
        x: [
          { id: '3', pos: 0 },
          { id: '2', pos: 11 },
          { id: '1', pos: 22 },
        ],
        y: [
          { id: 'C', pos: 0 },
          { id: 'B', pos: 10 },
          { id: 'A', pos: 40 },
        ],
      },
      plates: [
        {
          id: 'floor_L1',
          level_id: 'L1',
          kind: 'floor',
          polygon: [
            [0, 0],
            [22, 0],
            [22, 40],
            [0, 40],
          ],
          span_dir: 'x',
        },
        {
          id: 'roof_main',
          level_id: 'ROOF',
          kind: 'roof',
          polygon: [
            [0, 0],
            [22, 0],
            [22, 40],
            [0, 40],
          ],
          span_dir: 'x',
          roof: { type: 'gable', pitch_deg: 18.4, ridge_dir: 'y', overhang: 1 },
        },
      ],
      walls: [
        { id: 'W_3_west', level_id: 'L1', start: [0, 0], end: [0, 40], grid_ref: '3', role: 'exterior', structural_role: 'both' },
        { id: 'W_1_east', level_id: 'L1', start: [22, 0], end: [22, 40], grid_ref: '1', role: 'exterior', structural_role: 'both' },
        { id: 'W_C_south', level_id: 'L1', start: [0, 0], end: [22, 0], grid_ref: 'C', role: 'exterior', structural_role: 'shear' },
        { id: 'W_A_north', level_id: 'L1', start: [0, 40], end: [22, 40], grid_ref: 'A', role: 'exterior', structural_role: 'shear' },
        { id: 'W_2_south', level_id: 'L1', start: [11, 0], end: [11, 12.5], grid_ref: '2', role: 'interior', structural_role: 'both' },
        { id: 'W_2_north', level_id: 'L1', start: [11, 27.5], end: [11, 40], grid_ref: '2', role: 'interior', structural_role: 'both' },
        { id: 'W_B_bed_s', level_id: 'L1', start: [11, 10], end: [22, 10], grid_ref: 'B', role: 'interior', structural_role: 'partition' },
        { id: 'W_bed_n', level_id: 'L1', start: [11, 30], end: [22, 30], role: 'interior', structural_role: 'partition' },
        { id: 'W_bath_n', level_id: 'L1', start: [0, 8], end: [6, 8], role: 'interior', structural_role: 'partition' },
      ],
      beams: [
        { id: 'B_2_living', level_id: 'ROOF', start: [11, 12.5], end: [11, 27.5], grid_ref: '2', role: 'gravity' },
      ],
      columns: [
        { id: 'C_2S', level_id: 'L1', pos: [11, 12.5] },
        { id: 'C_2N', level_id: 'L1', pos: [11, 27.5] },
      ],
    },
  },
  {
    id: 'oregon-dadu-2br',
    label: 'Oregon Street DADU (2-BR)',
    model: {
      schema: 'aeclib.building/v0',
      units: 'ft',
      metadata: {
        title: 'Oregon Street DADU — 2 Bedroom Variation',
        source: 'pdf_vector',
        notes: 'Monoslope core roof (10\'-6" to 13\'-10") + flat expansion wing & covered patio (9\'-8").',
      },
      levels: [
        { id: 'L1', label: 'Level 1', elevation: 0 },
        { id: 'ROOF_LOW', label: 'Low Roof / Wing Eave', elevation: 9.67 },
        { id: 'ROOF_CORE', label: 'Core Roof Low Eave', elevation: 10.5 },
      ],
      grids: {
        x: [
          { id: 'A', pos: 0 },
          { id: 'B', pos: 12.75 },
          { id: 'C', pos: 29 },
        ],
        y: [
          { id: '1', pos: 0 },
          { id: '2', pos: 11.92 },
          { id: '3', pos: 34.33 },
          { id: '4', pos: 37.33 },
        ],
      },
      plates: [
        {
          id: 'roof_core',
          level_id: 'ROOF_CORE',
          kind: 'roof',
          polygon: [
            [12.75, 0],
            [29, 0],
            [29, 37.33],
            [12.75, 37.33],
          ],
          span_dir: 'x',
          roof: { type: 'monoslope', pitch_deg: 11.6, ridge_dir: 'y', high_side: '-x', overhang: 1.5 },
        },
        {
          id: 'roof_wing',
          level_id: 'ROOF_LOW',
          kind: 'roof',
          polygon: [
            [0, 11.92],
            [12.75, 11.92],
            [12.75, 34.33],
            [0, 34.33],
          ],
          span_dir: 'x',
          roof: { type: 'flat', pitch_deg: 0, overhang: 1.5 },
        },
        {
          id: 'patio_canopy',
          level_id: 'ROOF_LOW',
          kind: 'canopy',
          polygon: [
            [0, 0],
            [12.75, 0],
            [12.75, 11.92],
            [0, 11.92],
          ],
          span_dir: 'x',
          roof: { type: 'flat', pitch_deg: 0, overhang: 1 },
        },
      ],
      walls: [
        { id: 'W_A_wing', level_id: 'L1', start: [0, 11.92], end: [0, 34.33], grid_ref: 'A', role: 'exterior', structural_role: 'both', top_elevation: 9.67 },
        { id: 'W_B_spine', level_id: 'L1', start: [12.75, 0], end: [12.75, 37.33], grid_ref: 'B', role: 'interior', structural_role: 'both', top_elevation: 13.83 },
        { id: 'W_C_east', level_id: 'L1', start: [29, 0], end: [29, 37.33], grid_ref: 'C', role: 'exterior', structural_role: 'both', top_elevation: 10.5 },
        { id: 'W_1_south', level_id: 'L1', start: [12.75, 0], end: [29, 0], grid_ref: '1', role: 'exterior', structural_role: 'shear' },
        { id: 'W_2_wing_south', level_id: 'L1', start: [0, 11.92], end: [12.75, 11.92], grid_ref: '2', role: 'exterior', structural_role: 'shear', top_elevation: 9.67 },
        { id: 'W_3_wing_north', level_id: 'L1', start: [0, 34.33], end: [12.75, 34.33], grid_ref: '3', role: 'exterior', structural_role: 'shear', top_elevation: 9.67 },
        { id: 'W_4_north', level_id: 'L1', start: [12.75, 37.33], end: [29, 37.33], grid_ref: '4', role: 'exterior', structural_role: 'shear' },
        { id: 'W_core_bath_n', level_id: 'L1', start: [12.75, 27.55], end: [29, 27.55], role: 'interior', structural_role: 'partition' },
      ],
      beams: [
        { id: 'B_patio_west', level_id: 'ROOF_LOW', start: [0, 0], end: [0, 11.92], grid_ref: 'A', role: 'gravity' },
        { id: 'B_drag_grid2', level_id: 'ROOF_LOW', start: [12.75, 11.92], end: [29, 11.92], grid_ref: '2', role: 'collector' },
      ],
      columns: [
        { id: 'C_A1', level_id: 'L1', pos: [0, 0], grid_ref: ['A', '1'], top_elevation: 9.67 },
        { id: 'C_A2', level_id: 'L1', pos: [0, 11.92], grid_ref: ['A', '2'], top_elevation: 9.67 },
      ],
    },
  },
  {
    id: 'box-3s-gable',
    label: '3-Story Multifamily (60×40 Gable)',
    model: {
      schema: 'aeclib.building/v0',
      units: 'ft',
      metadata: {
        title: '3-Story Wood Multifamily (60×40 Gable)',
        source: 'preset',
      },
      levels: [
        { id: 'L1', label: 'Level 1', elevation: 0 },
        { id: 'L2', label: 'Level 2', elevation: 12 },
        { id: 'L3', label: 'Level 3', elevation: 22 },
        { id: 'ROOF', label: 'Roof', elevation: 32 },
      ],
      grids: {
        x: [
          { id: 'A', pos: 0 },
          { id: 'B', pos: 30 },
          { id: 'C', pos: 60 },
        ],
        y: [
          { id: '1', pos: 0 },
          { id: '2', pos: 20 },
          { id: '3', pos: 40 },
        ],
      },
      plates: [
        { id: 'floor_L2', level_id: 'L2', kind: 'floor', polygon: [[0, 0], [60, 0], [60, 40], [0, 40]], span_dir: 'y' },
        { id: 'floor_L3', level_id: 'L3', kind: 'floor', polygon: [[0, 0], [60, 0], [60, 40], [0, 40]], span_dir: 'y' },
        {
          id: 'roof_main',
          level_id: 'ROOF',
          kind: 'roof',
          polygon: [[0, 0], [60, 0], [60, 40], [0, 40]],
          span_dir: 'y',
          roof: { type: 'gable', pitch_deg: 20, ridge_dir: 'x', overhang: 2 },
        },
      ],
      walls: [
        { id: 'W_L1_S', level_id: 'L1', start: [0, 0], end: [60, 0], grid_ref: '1', role: 'exterior', structural_role: 'both' },
        { id: 'W_L1_N', level_id: 'L1', start: [0, 40], end: [60, 40], grid_ref: '3', role: 'exterior', structural_role: 'both' },
        { id: 'W_L1_W', level_id: 'L1', start: [0, 0], end: [0, 40], grid_ref: 'A', role: 'exterior', structural_role: 'shear' },
        { id: 'W_L1_E', level_id: 'L1', start: [60, 0], end: [60, 40], grid_ref: 'C', role: 'exterior', structural_role: 'shear' },
        { id: 'W_L1_C', level_id: 'L1', start: [0, 20], end: [60, 20], grid_ref: '2', role: 'interior', structural_role: 'bearing' },
        { id: 'W_L2_S', level_id: 'L2', start: [0, 0], end: [60, 0], grid_ref: '1', role: 'exterior', structural_role: 'both' },
        { id: 'W_L2_N', level_id: 'L2', start: [0, 40], end: [60, 40], grid_ref: '3', role: 'exterior', structural_role: 'both' },
        { id: 'W_L2_W', level_id: 'L2', start: [0, 0], end: [0, 40], grid_ref: 'A', role: 'exterior', structural_role: 'shear' },
        { id: 'W_L2_E', level_id: 'L2', start: [60, 0], end: [60, 40], grid_ref: 'C', role: 'exterior', structural_role: 'shear' },
        { id: 'W_L2_C', level_id: 'L2', start: [0, 20], end: [60, 20], grid_ref: '2', role: 'interior', structural_role: 'bearing' },
        { id: 'W_L3_S', level_id: 'L3', start: [0, 0], end: [60, 0], grid_ref: '1', role: 'exterior', structural_role: 'both' },
        { id: 'W_L3_N', level_id: 'L3', start: [0, 40], end: [60, 40], grid_ref: '3', role: 'exterior', structural_role: 'both' },
        { id: 'W_L3_W', level_id: 'L3', start: [0, 0], end: [0, 40], grid_ref: 'A', role: 'exterior', structural_role: 'shear' },
        { id: 'W_L3_E', level_id: 'L3', start: [60, 0], end: [60, 40], grid_ref: 'C', role: 'exterior', structural_role: 'shear' },
        { id: 'W_L3_C', level_id: 'L3', start: [0, 20], end: [60, 20], grid_ref: '2', role: 'interior', structural_role: 'bearing' },
      ],
      beams: [],
      columns: [],
    },
  },
];
