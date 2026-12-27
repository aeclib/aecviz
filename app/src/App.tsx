import { createMemo, createSignal, onCleanup, onMount, Show } from 'solid-js';
import { validateBuildingModel, type BuildingModel } from '@aeclib/schema';
import type { VizThemeMode } from '@aeclib/aecviz';
import { CanvasPane, type SelectionTarget } from './components/CanvasPane';
import { InspectorPane } from './components/InspectorPane';
import { EXAMPLE_PRESETS } from './examples';

const REPO_URL = 'https://github.com/aeclib/aecviz';

function BracesIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1" />
      <path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

export function App() {
  const initialModel = EXAMPLE_PRESETS[0].model;
  const [jsonText, setJsonText] = createSignal(JSON.stringify(initialModel, null, 2));
  const [presetId, setPresetId] = createSignal(EXAMPLE_PRESETS[0].id);
  const [theme, setTheme] = createSignal<VizThemeMode>('light');
  const [sidebarMode, setSidebarMode] = createSignal<'properties' | 'json'>('properties');
  const [selection, setSelection] = createSignal<SelectionTarget>({ kind: 'wall', id: initialModel.walls[2].id });
  const [copied, setCopied] = createSignal(false);
  const [jsonMenuOpen, setJsonMenuOpen] = createSignal(false);

  let jsonMenuRef: HTMLDivElement | undefined;

  onMount(() => {
    const onDocClick = (e: MouseEvent) => {
      if (jsonMenuOpen() && jsonMenuRef && !jsonMenuRef.contains(e.target as Node)) {
        setJsonMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && jsonMenuOpen()) {
        setJsonMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    onCleanup(() => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    });
  });

  const parsedState = createMemo(() => {
    try {
      const raw = JSON.parse(jsonText());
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
    const s = parsedState();
    return s.validation?.valid && s.validation.model ? s.validation.model : null;
  });

  const applyModelUpdate = (next: BuildingModel) => {
    setJsonText(JSON.stringify(next, null, 2));
  };

  const loadPreset = (id: string) => {
    const found = EXAMPLE_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(id);
    setJsonText(JSON.stringify(found.model, null, 2));
    setSelection(found.model.walls[0] ? { kind: 'wall', id: found.model.walls[0].id } : null);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonText());
    } catch {
      const ta = document.createElement('textarea');
      ta.value = jsonText();
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setJsonMenuOpen(false);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadJson = () => {
    const title = activeModel()?.metadata?.title ?? 'building_model';
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'building-model';
    const blob = new Blob([jsonText() + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setJsonMenuOpen(false);
  };

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(jsonText());
      setJsonText(JSON.stringify(parsed, null, 2));
    } catch {
      // Ignore while syntax is incomplete
    }
    setJsonMenuOpen(false);
  };

  return (
    <div class={`app-shell ${theme() === 'dark' ? 'dark' : ''}`}>
      <header class="topbar">
        <div class="topbar-left">
          <span class="brand">aecviz</span>
        </div>

        <div class="topbar-right">
          <a
            class="icon-btn"
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="View aeclib/aecviz on GitHub"
            aria-label="View aeclib/aecviz on GitHub"
          >
            <GitHubIcon />
          </a>
          <button
            class="icon-btn"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            title={theme() === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            aria-label={theme() === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            <Show when={theme() === 'light'} fallback={<SunIcon />}>
              <MoonIcon />
            </Show>
          </button>
        </div>
      </header>

      <main class="workspace">
        {/* Left Sidebar: Project Selector + JSON Actions + Properties/JSON Toggle */}
        <section class="pane">
          <div class="sidebar-controls">
            <select
              class="select-input sidebar-project-select"
              aria-label="Select project preset"
              value={presetId()}
              onChange={(e) => loadPreset(e.currentTarget.value)}
            >
              {EXAMPLE_PRESETS.map((p) => (
                <option value={p.id}>{p.label}</option>
              ))}
            </select>

            <div class="dropdown-wrap" ref={jsonMenuRef}>
              <button
                class={`btn btn-icon-dropdown ${jsonMenuOpen() ? 'btn-active' : ''}`}
                onClick={() => setJsonMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={jsonMenuOpen()}
                title="JSON actions (Copy, Format, Download)"
              >
                <BracesIcon />
                <Show when={copied()}>
                  <span class="copied-pill">Copied</span>
                </Show>
                <ChevronDownIcon />
              </button>

              <Show when={jsonMenuOpen()}>
                <div class="dropdown-menu" role="menu">
                  <button class="dropdown-item" role="menuitem" onClick={handleCopyJson}>
                    Copy JSON
                  </button>
                  <button class="dropdown-item" role="menuitem" onClick={handleFormatJson}>
                    Format JSON
                  </button>
                  <button class="dropdown-item" role="menuitem" onClick={handleDownloadJson}>
                    Download JSON
                  </button>
                </div>
              </Show>
            </div>
          </div>

          <div class="sidebar-tabs" role="tablist">
            <button
              role="tab"
              aria-selected={sidebarMode() === 'properties'}
              class={`sidebar-tab ${sidebarMode() === 'properties' ? 'active' : ''}`}
              onClick={() => setSidebarMode('properties')}
            >
              Properties
            </button>
            <button
              role="tab"
              aria-selected={sidebarMode() === 'json'}
              class={`sidebar-tab ${sidebarMode() === 'json' ? 'active' : ''}`}
              onClick={() => setSidebarMode('json')}
            >
              JSON
              <Show when={!activeModel()}>
                <span class="dot" style={{ background: 'var(--danger)' }} />
              </Show>
            </button>
          </div>

          <Show
            when={sidebarMode() === 'json'}
            fallback={
              <InspectorPane
                model={activeModel()}
                selection={selection()}
                onSelect={setSelection}
                onChangeModel={applyModelUpdate}
              />
            }
          >
            <textarea
              class="json-editor"
              spellcheck={false}
              value={jsonText()}
              onInput={(e) => setJsonText(e.currentTarget.value)}
            />
          </Show>

          <Show
            when={parsedState().parseError}
            fallback={
              <Show
                when={parsedState().validation && !parsedState().validation!.valid}
                fallback={
                  <div class="status-bar ok">
                    Schema valid ({activeModel()?.grids.x.length ?? 0}×{activeModel()?.grids.y.length ?? 0} grids,{' '}
                    {activeModel()?.walls.length ?? 0} walls, {activeModel()?.plates.length ?? 0} plates)
                  </div>
                }
              >
                <div class="status-bar err">
                  {parsedState().validation!.issues.map((i) => (
                    <div>
                      [{i.severity}] {i.path || 'root'}: {i.message}
                    </div>
                  ))}
                </div>
              </Show>
            }
          >
            {(err) => <div class="status-bar err">JSON syntax error: {err()}</div>}
          </Show>
        </section>

        {/* Main Canvas: Interactive 3D Orbit / Plan / Elevation */}
        <CanvasPane
          model={activeModel()}
          theme={theme()}
          selection={selection()}
          onSelect={(sel) => {
            setSelection(sel);
            if (sel && sidebarMode() !== 'properties') {
              setSidebarMode('properties');
            }
          }}
        />
      </main>
    </div>
  );
}
