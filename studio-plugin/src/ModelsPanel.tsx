import { For, Show, createSignal, onCleanup } from 'solid-js';
import { validateBuildingModel, type BuildingModel } from '@aeclib/schema';
import { EXAMPLE_PRESETS } from '../../app/src/examples';
import type { StudioHost } from './hostTypes';

interface WorkspaceModelItem {
  path: string;
  schema: string;
  title: string;
  valid: boolean;
  levels: number;
  walls: number;
  plates: number;
  gridsLabel: string;
}

function createBlankBoxModel(title: string): BuildingModel {
  return {
    schema: 'aeclib.building/v0',
    units: 'ft',
    metadata: {
      title,
      source: 'manual',
      notes: 'Starter 30x40 single-story rectangular building model.',
    },
    levels: [
      { id: 'L1', label: 'Level 1', elevation: 0 },
      { id: 'ROOF', label: 'Roof Eave', elevation: 10 },
    ],
    grids: {
      x: [
        { id: 'A', pos: 0 },
        { id: 'B', pos: 15 },
        { id: 'C', pos: 30 },
      ],
      y: [
        { id: '1', pos: 0 },
        { id: '2', pos: 20 },
        { id: '3', pos: 40 },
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
          [30, 40],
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
          [30, 0],
          [30, 40],
          [0, 40],
        ],
        span_dir: 'x',
        roof: { type: 'flat', pitch_deg: 0, overhang: 1 },
      },
    ],
    walls: [
      { id: 'W_A', level_id: 'L1', start: [0, 0], end: [0, 40], grid_ref: 'A', role: 'exterior', structural_role: 'both' },
      { id: 'W_C', level_id: 'L1', start: [30, 0], end: [30, 40], grid_ref: 'C', role: 'exterior', structural_role: 'both' },
      { id: 'W_1', level_id: 'L1', start: [0, 0], end: [30, 0], grid_ref: '1', role: 'exterior', structural_role: 'shear' },
      { id: 'W_3', level_id: 'L1', start: [0, 40], end: [30, 40], grid_ref: '3', role: 'exterior', structural_role: 'shear' },
    ],
    beams: [],
    columns: [],
  };
}

export function ModelsPanel(props: { host: StudioHost }) {
  const [models, setModels] = createSignal<WorkspaceModelItem[]>([]);
  const [loading, setLoading] = createSignal<boolean>(true);
  const [error, setError] = createSignal<string | null>(null);
  const [creating, setCreating] = createSignal<boolean>(false);
  const [newPath, setNewPath] = createSignal<string>('models/building.json');
  const [newTitle, setNewTitle] = createSignal<string>('New Building Model');
  const [presetId, setPresetId] = createSignal<string>(EXAMPLE_PRESETS[0]?.id ?? 'blank');
  const [confirmDeletePath, setConfirmDeletePath] = createSignal<string | null>(null);

  const scanWorkspace = async () => {
    try {
      const files = await props.host.listFiles(false);
      const jsonPaths = files.filter((f) => f.toLowerCase().endsWith('.json'));
      const found: WorkspaceModelItem[] = [];

      await Promise.all(
        jsonPaths.map(async (path) => {
          try {
            const payload = await props.host.readFile(path);
            const trimmed = payload.content.trimStart();
            if (!trimmed.startsWith('{')) return;
            const parsed = JSON.parse(trimmed) as Record<string, unknown>;
            const schema = typeof parsed.schema === 'string' ? parsed.schema : '';
            if (!schema.startsWith('aeclib.building/')) return;

            const validation = validateBuildingModel(parsed);
            const m = validation.model;
            const metaTitle =
              (parsed.metadata && typeof parsed.metadata === 'object' && typeof (parsed.metadata as any).title === 'string'
                ? (parsed.metadata as any).title.trim()
                : '') || path.split('/').pop() || path;

            found.push({
              path,
              schema,
              title: metaTitle,
              valid: validation.valid,
              levels: m?.levels.length ?? (Array.isArray(parsed.levels) ? parsed.levels.length : 0),
              walls: m?.walls.length ?? (Array.isArray(parsed.walls) ? parsed.walls.length : 0),
              plates: m?.plates.length ?? (Array.isArray(parsed.plates) ? parsed.plates.length : 0),
              gridsLabel: m ? `${m.grids.x.length}×${m.grids.y.length}` : '—',
            });
          } catch {
            // Skip unreadable or non-JSON files
          }
        }),
      );

      found.sort((a, b) => a.path.localeCompare(b.path));
      setModels(found);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  void scanWorkspace();

  const unwatch = props.host.watch('**/*.json', () => {
    void scanWorkspace();
  });

  onCleanup(() => {
    unwatch();
  });

  const handleCreate = async (e: SubmitEvent) => {
    e.preventDefault();
    const cleanedPath = newPath().trim().replace(/^\/+/, '');
    if (!cleanedPath) return;
    const finalPath = cleanedPath.endsWith('.json') ? cleanedPath : `${cleanedPath}.json`;
    const title = newTitle().trim() || 'Building Model';

    let model: BuildingModel;
    if (presetId() === 'blank') {
      model = createBlankBoxModel(title);
    } else {
      const preset = EXAMPLE_PRESETS.find((p) => p.id === presetId()) ?? EXAMPLE_PRESETS[0];
      model = structuredClone(preset.model);
      model.metadata = {
        ...model.metadata,
        title,
      };
    }

    try {
      await props.host.writeFile(finalPath, JSON.stringify(model, null, 2) + '\n');
      setCreating(false);
      await scanWorkspace();
      props.host.openFile(finalPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDelete = async (path: string) => {
    try {
      await props.host.deleteFile(path);
      setConfirmDeletePath(null);
      await scanWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div class="aecviz-plugin aecviz-panel">
      <div class="aecviz-panel-header">
        <span class="aecviz-panel-title">Building Models</span>
        <div class="pill-group">
          <button class="btn btn-sm" onClick={() => setCreating((v) => !v)}>
            {creating() ? 'Cancel' : '+ New'}
          </button>
          <button class="btn btn-sm" onClick={() => void scanWorkspace()} title="Refresh models">
            ↻
          </button>
        </div>
      </div>

      <div class="aecviz-panel-body">
        <Show when={error()}>
          <div class="aecviz-card" style={{ 'border-color': 'var(--danger)', color: 'var(--danger)', 'font-size': '11px' }}>
            {error()}
          </div>
        </Show>

        <Show when={creating()}>
          <form class="aecviz-card" onSubmit={(e) => void handleCreate(e)}>
            <div class="aecviz-panel-title" style={{ color: 'var(--muted)' }}>
              Create aeclib.building/v0 Model
            </div>
            <label class="aecviz-form-label">
              File Path
              <input
                class="aecviz-input"
                type="text"
                value={newPath()}
                onInput={(e) => setNewPath(e.currentTarget.value)}
                placeholder="models/building.json"
                required
              />
            </label>
            <label class="aecviz-form-label">
              Model Title
              <input
                class="aecviz-input"
                type="text"
                value={newTitle()}
                onInput={(e) => setNewTitle(e.currentTarget.value)}
                placeholder="Building Model"
              />
            </label>
            <label class="aecviz-form-label">
              Starter Template
              <select
                class="aecviz-input"
                value={presetId()}
                onChange={(e) => setPresetId(e.currentTarget.value)}
              >
                <option value="blank">Blank Rectangular Box (30×40)</option>
                <For each={EXAMPLE_PRESETS}>
                  {(preset) => <option value={preset.id}>{preset.label}</option>}
                </For>
              </select>
            </label>
            <div class="pill-group" style={{ 'justify-content': 'flex-end', 'margin-top': '4px' }}>
              <button class="btn btn-sm btn-active" type="submit">
                Create &amp; Open
              </button>
            </div>
          </form>
        </Show>

        <Show
          when={!loading()}
          fallback={
            <div style={{ color: 'var(--muted)', 'font-family': 'var(--font-mono)', 'font-size': '11px' }}>
              Scanning workspace…
            </div>
          }
        >
          <Show
            when={models().length > 0}
            fallback={
              <div class="aecviz-card">
                <div style={{ 'font-size': '12px', 'font-weight': 600 }}>No building models found</div>
                <div style={{ 'font-size': '11.5px', color: 'var(--muted)', 'line-height': 1.45 }}>
                  Any workspace <code>.json</code> file with <code>"schema": "aeclib.building/v0"</code> opens
                  automatically in the 3D/Plan/Elevation viewer.
                </div>
                <div class="pill-group" style={{ 'margin-top': '4px' }}>
                  <button class="btn btn-sm btn-active" onClick={() => setCreating(true)}>
                    + Create Starter Model
                  </button>
                  <button
                    class="btn btn-sm"
                    onClick={() =>
                      void props.host.sendToChat(
                        'Create an aeclib.building/v0 JSON building model for this project and save it to models/building.json.',
                      )
                    }
                  >
                    Ask Agent
                  </button>
                </div>
              </div>
            }
          >
            <For each={models()}>
              {(item) => (
                <div class="aecviz-model-row" onClick={() => props.host.openFile(item.path)}>
                  <div class="aecviz-model-title">
                    <span>{item.title}</span>
                    <span
                      style={{
                        'font-family': 'var(--font-mono)',
                        'font-size': '10px',
                        color: item.valid ? 'var(--accent)' : 'var(--danger)',
                      }}
                    >
                      {item.valid ? 'VALID' : 'INVALID'}
                    </span>
                  </div>
                  <div class="aecviz-model-path">{item.path}</div>
                  <div class="aecviz-model-meta">
                    <span>
                      {item.levels}L · {item.gridsLabel} grids · {item.walls}W · {item.plates}P
                    </span>
                    <div
                      class="pill-group"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        class="btn btn-sm"
                        title="Ask chat agent to inspect or modify this model"
                        onClick={() =>
                          void props.host.sendToChat(
                            `Inspect the building model at ${item.path} (schema ${item.schema}) and summarize its levels, grids, lateral shear walls, and gravity framing.`,
                          )
                        }
                      >
                        Chat
                      </button>
                      <Show
                        when={confirmDeletePath() === item.path}
                        fallback={
                          <button
                            class="btn btn-sm"
                            title="Delete model file"
                            onClick={() => setConfirmDeletePath(item.path)}
                          >
                            ×
                          </button>
                        }
                      >
                        <button
                          class="btn btn-sm"
                          style={{ color: 'var(--danger)', 'border-color': 'var(--danger)' }}
                          onClick={() => void handleDelete(item.path)}
                        >
                          Confirm
                        </button>
                        <button class="btn btn-sm" onClick={() => setConfirmDeletePath(null)}>
                          No
                        </button>
                      </Show>
                    </div>
                  </div>
                </div>
              )}
            </For>
          </Show>
        </Show>
      </div>
    </div>
  );
}
