import { createSignal, For, Show } from 'solid-js';
import type { BeamRole, BuildingModel, RoofType, WallRole, WallStructuralRole } from '@aeclib/schema';
import { formatFeetInches } from '@aeclib/aecviz';
import {
  deleteWall,
  moveGridLine,
  updateBeam,
  updateColumn,
  updateLevel,
  updatePlate,
  updateWall,
} from '../modelOps';
import type { SelectionTarget } from './CanvasPane';

interface InspectorPaneProps {
  model: BuildingModel | null;
  selection: SelectionTarget;
  onSelect: (sel: SelectionTarget) => void;
  onChangeModel: (next: BuildingModel) => void;
}

const WALL_ROLES: { value: WallStructuralRole; label: string; color: string }[] = [
  { value: 'both', label: 'Both (Bearing + Shear)', color: '#1e293b' },
  { value: 'shear', label: 'Shear Wall', color: '#dc2626' },
  { value: 'bearing', label: 'Bearing Wall', color: '#0284c7' },
  { value: 'partition', label: 'Partition', color: '#94a3b8' },
];

function roleDotColor(sr?: WallStructuralRole): string {
  if (sr === 'shear') return '#dc2626';
  if (sr === 'bearing') return '#0284c7';
  if (sr === 'partition') return '#94a3b8';
  return '#1e293b';
}

export function InspectorPane(props: InspectorPaneProps) {
  const [moveLinked, setMoveLinked] = createSignal(true);

  const selectedWall = () => {
    const sel = props.selection;
    if (!props.model || !sel || sel.kind !== 'wall') return null;
    return props.model.walls.find((w) => w.id === sel.id) ?? null;
  };

  const selectedGrid = () => {
    const sel = props.selection;
    if (!props.model || !sel || sel.kind !== 'grid') return null;
    const item = props.model.grids[sel.axis].find((g) => g.id === sel.id);
    return item ? { axis: sel.axis, ...item } : null;
  };

  const selectedBeam = () => {
    const sel = props.selection;
    if (!props.model || !sel || sel.kind !== 'beam') return null;
    return props.model.beams.find((b) => b.id === sel.id) ?? null;
  };

  const selectedColumn = () => {
    const sel = props.selection;
    if (!props.model || !sel || sel.kind !== 'column') return null;
    return props.model.columns.find((c) => c.id === sel.id) ?? null;
  };

  const selectedPlate = () => {
    const sel = props.selection;
    if (!props.model || !sel || sel.kind !== 'plate') return null;
    return props.model.plates.find((p) => p.id === sel.id) ?? null;
  };

  return (
    <div style={{ display: 'flex', 'flex-direction': 'column', flex: '1', 'min-height': '0' }}>
      <Show when={props.selection}>
        <div class="pane-header">
          <span>Selected: {props.selection!.kind}</span>
          <button class="btn btn-sm" onClick={() => props.onSelect(null)}>
            Clear
          </button>
        </div>
      </Show>

      <Show
        when={props.model}
        fallback={
          <div class="inspector-body" style={{ color: 'var(--text-muted)', 'font-size': '12px' }}>
            Load a valid <code>aeclib.building/v0</code> JSON model to inspect and edit elements.
          </div>
        }
      >
        {(model) => (
          <div class="inspector-body">
            {/* Selected Wall Editor */}
            <Show when={selectedWall()}>
              {(wall) => (
                <div class="section-card">
                  <div class="section-title">
                    <span>Wall: {wall().id}</span>
                    <button
                      class="btn btn-sm btn-danger"
                      onClick={() => {
                        props.onChangeModel(deleteWall(model(), wall().id));
                        props.onSelect(null);
                      }}
                    >
                      Delete
                    </button>
                  </div>

                  <div style={{ 'font-size': '11px', color: 'var(--text-muted)' }}>Structural Role</div>
                  <div class="role-grid">
                    <For each={WALL_ROLES}>
                      {(opt) => (
                        <button
                          class={`btn btn-sm ${(wall().structural_role ?? 'both') === opt.value ? 'btn-active' : ''}`}
                          onClick={() => props.onChangeModel(updateWall(model(), wall().id, { structural_role: opt.value }))}
                        >
                          <span class="dot" style={{ background: opt.color, 'margin-right': '5px' }} />
                          {opt.value}
                        </button>
                      )}
                    </For>
                  </div>

                  <div class="field-row">
                    <label>Enclosure</label>
                    <select
                      class="select-input"
                      value={wall().role}
                      onChange={(e) =>
                        props.onChangeModel(updateWall(model(), wall().id, { role: e.currentTarget.value as WallRole }))
                      }
                    >
                      <option value="exterior">exterior</option>
                      <option value="interior">interior</option>
                    </select>
                  </div>

                  <div class="field-row">
                    <label>Start (ft)</label>
                    <div class="coord-pair">
                      <input
                        class="text-input"
                        type="number"
                        step="0.25"
                        value={wall().start[0]}
                        onChange={(e) => {
                          const v = parseFloat(e.currentTarget.value);
                          if (Number.isFinite(v)) {
                            props.onChangeModel(updateWall(model(), wall().id, { start: [v, wall().start[1]] }));
                          }
                        }}
                      />
                      <input
                        class="text-input"
                        type="number"
                        step="0.25"
                        value={wall().start[1]}
                        onChange={(e) => {
                          const v = parseFloat(e.currentTarget.value);
                          if (Number.isFinite(v)) {
                            props.onChangeModel(updateWall(model(), wall().id, { start: [wall().start[0], v] }));
                          }
                        }}
                      />
                    </div>
                  </div>

                  <div class="field-row">
                    <label>End (ft)</label>
                    <div class="coord-pair">
                      <input
                        class="text-input"
                        type="number"
                        step="0.25"
                        value={wall().end[0]}
                        onChange={(e) => {
                          const v = parseFloat(e.currentTarget.value);
                          if (Number.isFinite(v)) {
                            props.onChangeModel(updateWall(model(), wall().id, { end: [v, wall().end[1]] }));
                          }
                        }}
                      />
                      <input
                        class="text-input"
                        type="number"
                        step="0.25"
                        value={wall().end[1]}
                        onChange={(e) => {
                          const v = parseFloat(e.currentTarget.value);
                          if (Number.isFinite(v)) {
                            props.onChangeModel(updateWall(model(), wall().id, { end: [wall().end[0], v] }));
                          }
                        }}
                      />
                    </div>
                  </div>

                  <div class="field-row">
                    <label>Top Elev (ft)</label>
                    <input
                      class="text-input"
                      type="number"
                      step="0.25"
                      placeholder="Auto (next level)"
                      value={wall().top_elevation ?? ''}
                      onChange={(e) => {
                        const raw = e.currentTarget.value.trim();
                        const val = raw === '' ? undefined : parseFloat(raw);
                        if (val === undefined || Number.isFinite(val)) {
                          props.onChangeModel(updateWall(model(), wall().id, { top_elevation: val }));
                        }
                      }}
                    />
                  </div>
                </div>
              )}
            </Show>

            {/* Selected Gridline Editor */}
            <Show when={selectedGrid()}>
              {(grid) => (
                <div class="section-card">
                  <div class="section-title">
                    <span>
                      Grid {grid().axis.toUpperCase()}: {grid().id}
                    </span>
                    <span>{formatFeetInches(grid().pos)}</span>
                  </div>
                  <div class="field-row">
                    <label>Position (ft)</label>
                    <input
                      class="text-input"
                      type="number"
                      step="0.25"
                      value={grid().pos}
                      onChange={(e) => {
                        const v = parseFloat(e.currentTarget.value);
                        if (Number.isFinite(v)) {
                          props.onChangeModel(moveGridLine(model(), grid().axis, grid().id, v, moveLinked()));
                        }
                      }}
                    />
                  </div>
                  <label class="checkbox-row">
                    <input
                      type="checkbox"
                      checked={moveLinked()}
                      onChange={(e) => setMoveLinked(e.currentTarget.checked)}
                    />
                    Move walls, plates, beams &amp; columns on this gridline
                  </label>
                </div>
              )}
            </Show>

            {/* Selected Beam Editor */}
            <Show when={selectedBeam()}>
              {(beam) => (
                <div class="section-card">
                  <div class="section-title">
                    <span>Beam: {beam().id}</span>
                    <span>{beam().level_id}</span>
                  </div>
                  <div class="field-row">
                    <label>Role</label>
                    <select
                      class="select-input"
                      value={beam().role ?? 'gravity'}
                      onChange={(e) =>
                        props.onChangeModel(updateBeam(model(), beam().id, { role: e.currentTarget.value as BeamRole }))
                      }
                    >
                      <option value="gravity">gravity</option>
                      <option value="collector">collector</option>
                      <option value="both">both</option>
                    </select>
                  </div>
                </div>
              )}
            </Show>

            {/* Selected Column Editor */}
            <Show when={selectedColumn()}>
              {(col) => (
                <div class="section-card">
                  <div class="section-title">
                    <span>Column: {col().id}</span>
                    <span>{col().level_id}</span>
                  </div>
                  <div class="field-row">
                    <label>Pos (ft)</label>
                    <div class="coord-pair">
                      <input
                        class="text-input"
                        type="number"
                        step="0.25"
                        value={col().pos[0]}
                        onChange={(e) => {
                          const v = parseFloat(e.currentTarget.value);
                          if (Number.isFinite(v)) {
                            props.onChangeModel(updateColumn(model(), col().id, { pos: [v, col().pos[1]] }));
                          }
                        }}
                      />
                      <input
                        class="text-input"
                        type="number"
                        step="0.25"
                        value={col().pos[1]}
                        onChange={(e) => {
                          const v = parseFloat(e.currentTarget.value);
                          if (Number.isFinite(v)) {
                            props.onChangeModel(updateColumn(model(), col().id, { pos: [col().pos[0], v] }));
                          }
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </Show>

            {/* Selected Plate Editor */}
            <Show when={selectedPlate()}>
              {(plate) => (
                <div class="section-card">
                  <div class="section-title">
                    <span>Plate: {plate().id}</span>
                    <span>{plate().kind}</span>
                  </div>
                  <div class="field-row">
                    <label>Span Dir</label>
                    <select
                      class="select-input"
                      value={plate().span_dir ?? 'x'}
                      onChange={(e) =>
                        props.onChangeModel(
                          updatePlate(model(), plate().id, { span_dir: e.currentTarget.value as 'x' | 'y' }),
                        )
                      }
                    >
                      <option value="x">X (East-West)</option>
                      <option value="y">Y (North-South)</option>
                    </select>
                  </div>
                  <Show when={plate().roof}>
                    {(roof) => (
                      <>
                        <div class="field-row">
                          <label>Roof Type</label>
                          <select
                            class="select-input"
                            value={roof().type}
                            onChange={(e) =>
                              props.onChangeModel(
                                updatePlate(model(), plate().id, {
                                  roof: { ...roof(), type: e.currentTarget.value as RoofType },
                                }),
                              )
                            }
                          >
                            <option value="flat">flat</option>
                            <option value="monoslope">monoslope</option>
                            <option value="gable">gable</option>
                            <option value="hip">hip</option>
                          </select>
                        </div>
                        <div class="field-row">
                          <label>Pitch (deg)</label>
                          <input
                            class="text-input"
                            type="number"
                            step="0.5"
                            min="0"
                            max="60"
                            value={roof().pitch_deg}
                            onChange={(e) => {
                              const v = parseFloat(e.currentTarget.value);
                              if (Number.isFinite(v)) {
                                props.onChangeModel(
                                  updatePlate(model(), plate().id, { roof: { ...roof(), pitch_deg: v } }),
                                );
                              }
                            }}
                          />
                        </div>
                      </>
                    )}
                  </Show>
                </div>
              )}
            </Show>

            {/* Gridlines List */}
            <div class="section-card">
              <div class="section-title">
                <span>Gridlines</span>
                <span>
                  {model().grids.x.length}X × {model().grids.y.length}Y
                </span>
              </div>
              <div class="item-list">
                <For each={model().grids.x}>
                  {(g) => (
                    <div
                      class={`list-row ${props.selection?.kind === 'grid' && props.selection.axis === 'x' && props.selection.id === g.id ? 'selected' : ''}`}
                      onClick={() => props.onSelect({ kind: 'grid', axis: 'x', id: g.id })}
                    >
                      <span>
                        <strong>X · {g.id}</strong>
                      </span>
                      <span>
                        {g.pos} ft ({formatFeetInches(g.pos)})
                      </span>
                    </div>
                  )}
                </For>
                <For each={model().grids.y}>
                  {(g) => (
                    <div
                      class={`list-row ${props.selection?.kind === 'grid' && props.selection.axis === 'y' && props.selection.id === g.id ? 'selected' : ''}`}
                      onClick={() => props.onSelect({ kind: 'grid', axis: 'y', id: g.id })}
                    >
                      <span>
                        <strong>Y · {g.id}</strong>
                      </span>
                      <span>
                        {g.pos} ft ({formatFeetInches(g.pos)})
                      </span>
                    </div>
                  )}
                </For>
              </div>
            </div>

            {/* Levels Quick Editor */}
            <div class="section-card">
              <div class="section-title">
                <span>Levels</span>
                <span>{model().levels.length}</span>
              </div>
              <div class="item-list">
                <For each={model().levels}>
                  {(lvl) => (
                    <div class="field-row">
                      <label title={lvl.label}>
                        <strong>{lvl.id}</strong>
                      </label>
                      <input
                        class="text-input"
                        type="number"
                        step="0.25"
                        value={lvl.elevation}
                        onChange={(e) => {
                          const v = parseFloat(e.currentTarget.value);
                          if (Number.isFinite(v)) {
                            props.onChangeModel(updateLevel(model(), lvl.id, { elevation: v }));
                          }
                        }}
                      />
                    </div>
                  )}
                </For>
              </div>
            </div>

            {/* Walls List */}
            <div class="section-card">
              <div class="section-title">
                <span>Walls</span>
                <span>{model().walls.length}</span>
              </div>
              <div class="item-list">
                <For each={model().walls}>
                  {(w) => (
                    <div
                      class={`list-row ${props.selection?.kind === 'wall' && props.selection.id === w.id ? 'selected' : ''}`}
                      onClick={() => props.onSelect({ kind: 'wall', id: w.id })}
                    >
                      <span style={{ display: 'flex', 'align-items': 'center', gap: '6px' }}>
                        <span class="dot" style={{ background: roleDotColor(w.structural_role) }} />
                        <strong>{w.id}</strong>
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>{w.structural_role ?? w.role}</span>
                    </div>
                  )}
                </For>
              </div>
            </div>

            {/* Beams & Columns List */}
            <Show when={model().beams.length > 0 || model().columns.length > 0}>
              <div class="section-card">
                <div class="section-title">
                  <span>Beams &amp; Columns</span>
                  <span>
                    {model().beams.length}B · {model().columns.length}C
                  </span>
                </div>
                <div class="item-list">
                  <For each={model().beams}>
                    {(b) => (
                      <div
                        class={`list-row ${props.selection?.kind === 'beam' && props.selection.id === b.id ? 'selected' : ''}`}
                        onClick={() => props.onSelect({ kind: 'beam', id: b.id })}
                      >
                        <span>
                          <strong>Beam · {b.id}</strong>
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>{b.role ?? 'gravity'}</span>
                      </div>
                    )}
                  </For>
                  <For each={model().columns}>
                    {(c) => (
                      <div
                        class={`list-row ${props.selection?.kind === 'column' && props.selection.id === c.id ? 'selected' : ''}`}
                        onClick={() => props.onSelect({ kind: 'column', id: c.id })}
                      >
                        <span>
                          <strong>Col · {c.id}</strong>
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>
                          ({c.pos[0]}, {c.pos[1]})
                        </span>
                      </div>
                    )}
                  </For>
                </div>
              </div>
            </Show>
          </div>
        )}
      </Show>
    </div>
  );
}
