import { Show, createMemo, createSignal, onCleanup } from 'solid-js';
import { Portal } from 'solid-js/web';
import { validateBuildingModel, type BuildingModel } from '@aeclib/schema';
import { DARK_THEME, LIGHT_THEME, type VizTheme } from '@aeclib/aecviz';
import { CanvasPane, type ActiveView, type SelectionTarget } from '../../app/src/components/CanvasPane';
import { InspectorPane } from '../../app/src/components/InspectorPane';
import type { InspectorTab, StudioHost } from './hostTypes';

interface AecvizPluginSettings {
  autoOpenInspector?: boolean;
  defaultInspectorTab?: InspectorTab;
  defaultView?: ActiveView;
}

const STUDIO_LIGHT_VIZ_THEME: VizTheme = {
  ...LIGHT_THEME,
  bg: '#ffffff',
  title: '#141413',
  subtitle: '#5c5c56',
  mutedText: '#5c5c56',
  gridBubbleFill: '#f8f8f6',
  gridBubbleStroke: '#5c5c56',
  gridBubbleText: '#141413',
  dimText: '#141413',
  wallExterior: '#141413',
  beamGravity: '#0f766e',
  columnFill: '#141413',
};

const STUDIO_DARK_VIZ_THEME: VizTheme = {
  ...DARK_THEME,
  bg: '#1a1a19',
  title: '#f0f0ec',
  subtitle: '#c8c8c0',
  mutedText: '#9a9a92',
  gridLine: '#4a4a45',
  gridBubbleFill: '#242422',
  gridBubbleStroke: '#9a9a92',
  gridBubbleText: '#f0f0ec',
  dimLine: '#9a9a92',
  dimText: '#e4e4de',
  plateFloorFill: 'rgba(64, 64, 58, 0.5)',
  plateRoofFill: 'rgba(20, 184, 166, 0.16)',
  plateCanopyFill: 'rgba(82, 82, 76, 0.34)',
  plateStroke: '#9a9a92',
  openingFill: '#1a1a19',
  wallExterior: '#f0f0ec',
  wallFaceFill: 'rgba(42, 42, 40, 0.9)',
  wallFaceStroke: '#9a9a92',
  roofFaceFill: 'rgba(58, 58, 54, 0.88)',
  roofFaceStroke: '#c8c8c0',
  parapetFill: 'rgba(78, 78, 72, 0.9)',
  beamGravity: '#14b8a6',
  columnFill: '#f0f0ec',
  columnStroke: '#1a1a19',
};

function detectStudioDarkTheme(): boolean {
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

function normalizeDefaultView(raw: unknown): ActiveView {
  if (raw === 'plan' || raw === 'elev' || raw === 'iso') return raw;
  return 'iso';
}

export function BuildingModelViewer(props: { host: StudioHost; filePath: string }) {
  const settings = props.host.getSettings<AecvizPluginSettings>();

  const [jsonText, setJsonText] = createSignal<string>('');
  const [loaded, setLoaded] = createSignal<boolean>(false);
  const [mtime, setMtime] = createSignal<number>(0);
  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal<boolean>(false);
  const [isDark, setIsDark] = createSignal<boolean>(detectStudioDarkTheme());
  const [selection, setSelection] = createSignal<SelectionTarget>(null);

  let currentSvg = '';
  let currentView: ActiveView = normalizeDefaultView(settings.defaultView);
  let saveTimer: number | null = null;
  let lastSavedContent = '';

  const inspector = props.host.inspector;
  if (inspector) {
    inspector.setTitle('Model Properties');
    inspector.setSourcePath(props.filePath);
    inspector.setAvailable(true);
    inspector.setTab(settings.defaultInspectorTab === 'source' ? 'source' : 'properties');
    if (settings.autoOpenInspector === true) {
      inspector.setOpen(true);
    }
  }

  const parsedState = createMemo(() => {
    const rawText = jsonText();
    if (!rawText) {
      return { parseError: null as string | null, validation: null };
    }
    try {
      const raw = JSON.parse(rawText);
      const res = validateBuildingModel(raw);
      return { parseError: null as string | null, validation: res };
    } catch (err) {
      return {
        parseError: err instanceof Error ? err.message : String(err),
        validation: null,
      };
    }
  });

  const activeModel = createMemo<BuildingModel | null>(() => {
    const state = parsedState();
    return state.validation?.valid && state.validation.model ? state.validation.model : null;
  });

  const vizTheme = createMemo<VizTheme>(() => (isDark() ? STUDIO_DARK_VIZ_THEME : STUDIO_LIGHT_VIZ_THEME));

  const loadFile = async () => {
    try {
      const file = await props.host.readFile(props.filePath);
      lastSavedContent = file.content;
      setMtime(file.mtime);
      setJsonText(file.content);
      setLoaded(true);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setLoaded(true);
    }
  };

  void loadFile();

  const unwatch = props.host.watch('**/*.json', (ev) => {
    if (ev.path !== props.filePath || ev.change === 'deleted') return;
    void (async () => {
      try {
        const fresh = await props.host.readFile(props.filePath);
        if (fresh.content !== lastSavedContent) {
          lastSavedContent = fresh.content;
          setMtime(fresh.mtime);
          setJsonText(fresh.content);
          setError(null);
        }
      } catch {
        // Ignore transient read errors during external writes
      }
    })();
  });

  const themeObserver = new MutationObserver(() => {
    setIsDark(detectStudioDarkTheme());
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  onCleanup(() => {
    unwatch();
    themeObserver.disconnect();
    if (saveTimer !== null) window.clearTimeout(saveTimer);
    inspector?.setAvailable(false);
  });

  const handleModelChange = (next: BuildingModel) => {
    const serialized = JSON.stringify(next, null, 2) + '\n';
    setJsonText(serialized);
    if (serialized === lastSavedContent) return;

    if (saveTimer !== null) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      void (async () => {
        setSaving(true);
        try {
          const res = await props.host.writeFile(props.filePath, serialized, mtime() || undefined);
          lastSavedContent = serialized;
          setMtime(res.mtime);
          setError(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        } finally {
          setSaving(false);
        }
      })();
    }, 250);
  };

  const handleExportSvg = () => {
    if (!currentSvg) return;
    const base = (props.filePath.split('/').pop() || 'building-model').replace(/\.json$/i, '');
    const blob = new Blob([currentSvg + '\n'], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${base}-${currentView}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div class="aecviz-plugin">
      <Show when={error()}>
        <div class="conflict-banner">
          <span>aecviz Error: {error()}</span>
          <button class="btn btn-sm" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      </Show>

      <Show
        when={loaded()}
        fallback={
          <div style={{ padding: '16px', color: 'var(--muted)', 'font-family': 'var(--font-mono)' }}>
            Loading building model…
          </div>
        }
      >
        <CanvasPane
          model={activeModel()}
          theme={vizTheme()}
          selection={selection()}
          onSelect={(sel) => {
            setSelection(sel);
            if (sel && inspector?.isOpen() && inspector.activeTab() !== 'properties') {
              inspector.setTab('properties');
            }
          }}
          initialView={normalizeDefaultView(settings.defaultView)}
          onSvgChange={(svg, view) => {
            currentSvg = svg;
            currentView = view;
          }}
          toolbarRight={
            <>
              <Show when={saving()}>
                <span class="tag">Saving…</span>
              </Show>
              <button
                class="btn btn-sm"
                disabled={!activeModel()}
                onClick={handleExportSvg}
                title="Download current view as SVG"
              >
                Export SVG
              </button>
            </>
          }
        />

        <Show
          when={parsedState().parseError}
          fallback={
            <Show
              when={parsedState().validation && !parsedState().validation!.valid}
              fallback={
                <div class="aecviz-status-bar ok">
                  <span>
                    Valid aeclib.building/v0 · {activeModel()?.levels.length ?? 0} levels ·{' '}
                    {activeModel()?.grids.x.length ?? 0}×{activeModel()?.grids.y.length ?? 0} grids ·{' '}
                    {activeModel()?.walls.length ?? 0} walls · {activeModel()?.plates.length ?? 0} plates
                  </span>
                  <Show when={activeModel()?.metadata?.title}>
                    <span>{activeModel()!.metadata!.title}</span>
                  </Show>
                </div>
              }
            >
              <div class="aecviz-status-bar err">
                <span>
                  Schema validation failed:{' '}
                  {parsedState()
                    .validation!.issues.map((i) => `${i.path || 'root'}: ${i.message}`)
                    .join(' · ')}
                </span>
              </div>
            </Show>
          }
        >
          {(err) => <div class="aecviz-status-bar err">JSON syntax error: {err()}</div>}
        </Show>

        {/* Portal <InspectorPane /> into Studio's native Right Inspector Pane */}
        <Show when={inspector}>
          {(ins) => (
            <Portal mount={ins().container}>
              <div class="aecviz-inspector">
                <InspectorPane
                  model={activeModel()}
                  selection={selection()}
                  onSelect={setSelection}
                  onChangeModel={handleModelChange}
                />
              </div>
            </Portal>
          )}
        </Show>
      </Show>
    </div>
  );
}
