import { createEffect, createMemo, createSignal, Show, type JSX } from 'solid-js';
import type { BuildingModel } from '@aeclib/schema';
import {
  ISO_CORNER_ANGLES,
  renderElevationSvg,
  renderIsoSvg,
  renderPlanSvg,
  type ElevationDirection,
  type IsoCornerPreset,
  type VizTheme,
  type VizThemeMode,
} from '@aeclib/aecviz';

export type ActiveView = 'iso' | 'plan' | 'elev';

export type SelectionTarget =
  | { kind: 'wall'; id: string }
  | { kind: 'grid'; axis: 'x' | 'y'; id: string }
  | { kind: 'beam'; id: string }
  | { kind: 'column'; id: string }
  | { kind: 'plate'; id: string }
  | { kind: 'level'; id: string }
  | null;

interface CanvasPaneProps {
  model: BuildingModel | null;
  theme: VizThemeMode | VizTheme;
  selection: SelectionTarget;
  onSelect: (sel: SelectionTarget) => void;
  initialView?: ActiveView;
  toolbarRight?: JSX.Element;
  onSvgChange?: (svg: string, view: ActiveView) => void;
}

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 4.0;
const ZOOM_STEP = 0.15;

function clampZoom(z: number): number {
  return Math.round(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z)) * 100) / 100;
}

function toSelectedKey(sel: SelectionTarget): string | null {
  if (!sel) return null;
  if (sel.kind === 'wall') return `wall-${sel.id}`;
  if (sel.kind === 'grid') return `grid-${sel.axis}-${sel.id}`;
  if (sel.kind === 'beam') return `beam-${sel.id}`;
  if (sel.kind === 'column') return `column-${sel.id}`;
  if (sel.kind === 'plate') return `plate-${sel.id}`;
  return null;
}

export function CanvasPane(props: CanvasPaneProps) {
  const [view, setView] = createSignal<ActiveView>(props.initialView ?? 'iso');
  const [azimuth, setAzimuth] = createSignal(ISO_CORNER_ANGLES.SW.azimuthDeg);
  const [elevation, setElevation] = createSignal(ISO_CORNER_ANGLES.SW.elevationDeg);
  const [corner, setCorner] = createSignal<IsoCornerPreset | undefined>('SW');
  const [elevDir, setElevDir] = createSignal<ElevationDirection>('south');
  const [planLevel, setPlanLevel] = createSignal<string>('all');
  const [showInterior, setShowInterior] = createSignal(true);
  const [showGrids, setShowGrids] = createSignal(true);
  const [zoom, setZoom] = createSignal(1.0);
  const [pan, setPan] = createSignal({ x: 0, y: 0 });

  type DragState =
    | { mode: 'orbit'; x: number; y: number; az: number; el: number; moved: boolean }
    | { mode: 'pan'; x: number; y: number; panX: number; panY: number; moved: boolean };

  let dragStart: DragState | null = null;
  let suppressNextClick = false;

  const resetViewport = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  };

  const switchView = (next: ActiveView) => {
    setView(next);
    resetViewport();
  };

  const zoomIn = () => setZoom((z) => clampZoom(z + ZOOM_STEP));
  const zoomOut = () => setZoom((z) => clampZoom(z - ZOOM_STEP));

  const snapCorner = (preset: IsoCornerPreset) => {
    const ang = ISO_CORNER_ANGLES[preset];
    setCorner(preset);
    setAzimuth(ang.azimuthDeg);
    setElevation(ang.elevationDeg);
  };

  const handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.08 : 1 / 1.08;
    setZoom((z) => clampZoom(z * factor));
  };

  const handlePointerDown = (e: PointerEvent & { currentTarget: HTMLDivElement }) => {
    // Don't start drag when clicking HUD controls
    if ((e.target as Element | null)?.closest('.zoom-hud')) return;

    const wantsPan = view() !== 'iso' || e.shiftKey || e.button === 1;
    if (wantsPan) {
      const curPan = pan();
      dragStart = { mode: 'pan', x: e.clientX, y: e.clientY, panX: curPan.x, panY: curPan.y, moved: false };
    } else {
      dragStart = { mode: 'orbit', x: e.clientX, y: e.clientY, az: azimuth(), el: elevation(), moved: false };
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent) => {
    if (!dragStart) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragStart.moved = true;
    }
    if (!dragStart.moved) return;

    if (dragStart.mode === 'pan') {
      setPan({ x: dragStart.panX + dx, y: dragStart.panY + dy });
    } else {
      setCorner(undefined);
      setAzimuth(Math.round((dragStart.az - dx * 0.45) * 10) / 10);
      setElevation(Math.round(Math.max(8, Math.min(70, dragStart.el + dy * 0.35)) * 10) / 10);
    }
  };

  const handlePointerUp = () => {
    if (dragStart) {
      suppressNextClick = dragStart.moved;
      dragStart = null;
    }
  };

  const handleSvgClick = (e: MouseEvent) => {
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }
    const target = e.target as Element | null;
    if (!target) return;

    const wallEl = target.closest('[data-wall-id]');
    if (wallEl) {
      const id = wallEl.getAttribute('data-wall-id');
      if (id) props.onSelect({ kind: 'wall', id });
      return;
    }
    const gridEl = target.closest('[data-grid-id]');
    if (gridEl) {
      const id = gridEl.getAttribute('data-grid-id');
      const axis = gridEl.getAttribute('data-grid-axis') as 'x' | 'y' | null;
      if (id && axis) props.onSelect({ kind: 'grid', axis, id });
      return;
    }
    const beamEl = target.closest('[data-beam-id]');
    if (beamEl) {
      const id = beamEl.getAttribute('data-beam-id');
      if (id) props.onSelect({ kind: 'beam', id });
      return;
    }
    const colEl = target.closest('[data-column-id]');
    if (colEl) {
      const id = colEl.getAttribute('data-column-id');
      if (id) props.onSelect({ kind: 'column', id });
      return;
    }
    const plateEl = target.closest('[data-plate-id]');
    if (plateEl) {
      const id = plateEl.getAttribute('data-plate-id');
      if (id) props.onSelect({ kind: 'plate', id });
    }
  };

  const svgMarkup = createMemo(() => {
    const model = props.model;
    if (!model) return '';
    const selectedId = toSelectedKey(props.selection);

    if (view() === 'plan') {
      return renderPlanSvg(model, {
        levelId: planLevel(),
        theme: props.theme,
        showHeader: false,
        selectedId,
      });
    }
    if (view() === 'elev') {
      return renderElevationSvg(model, {
        direction: elevDir(),
        theme: props.theme,
        showGrids: showGrids(),
        showHeader: false,
      });
    }
    return renderIsoSvg(model, {
      corner: corner(),
      azimuthDeg: azimuth(),
      elevationDeg: elevation(),
      theme: props.theme,
      showGrids: showGrids(),
      showInteriorWalls: showInterior(),
      showHeader: false,
      selectedId,
    });
  });

  createEffect(() => {
    props.onSvgChange?.(svgMarkup(), view());
  });

  return (
    <div class="canvas-pane">
      <div class="canvas-toolbar">
        <div class="pill-group">
          <button class={`btn btn-sm ${view() === 'iso' ? 'btn-active' : ''}`} onClick={() => switchView('iso')}>
            3D Isometric
          </button>
          <button class={`btn btn-sm ${view() === 'plan' ? 'btn-active' : ''}`} onClick={() => switchView('plan')}>
            Plan
          </button>
          <button class={`btn btn-sm ${view() === 'elev' ? 'btn-active' : ''}`} onClick={() => switchView('elev')}>
            Elevation
          </button>
        </div>

        <Show when={view() === 'iso'}>
          <div class="pill-group">
            {(['SW', 'SE', 'NE', 'NW'] as IsoCornerPreset[]).map((c) => (
              <button class={`btn btn-sm ${corner() === c ? 'btn-active' : ''}`} onClick={() => snapCorner(c)}>
                {c}
              </button>
            ))}
            <button
              class={`btn btn-sm ${showInterior() ? 'btn-active' : ''}`}
              onClick={() => setShowInterior((v) => !v)}
              title="Toggle interior wall faces in 3D view"
            >
              Interior
            </button>
            <button
              class={`btn btn-sm ${showGrids() ? 'btn-active' : ''}`}
              onClick={() => setShowGrids((v) => !v)}
            >
              Grids
            </button>
          </div>
        </Show>

        <Show when={view() === 'elev'}>
          <div class="pill-group">
            {(['south', 'north', 'west', 'east'] as ElevationDirection[]).map((d) => (
              <button class={`btn btn-sm ${elevDir() === d ? 'btn-active' : ''}`} onClick={() => setElevDir(d)}>
                {d.charAt(0).toUpperCase() + d.slice(1)}
              </button>
            ))}
          </div>
        </Show>

        <Show when={view() === 'plan' && props.model}>
          <div class="pill-group">
            <select
              class="select-input"
              value={planLevel()}
              onChange={(e) => setPlanLevel(e.currentTarget.value)}
            >
              <option value="all">All Levels</option>
              {props.model!.levels.map((lvl) => (
                <option value={lvl.id}>
                  {lvl.id} ({lvl.elevation} ft)
                </option>
              ))}
            </select>
          </div>
        </Show>

        <Show when={props.toolbarRight}>
          <div class="pill-group">{props.toolbarRight}</div>
        </Show>
      </div>

      <div
        class="canvas-stage orbit-cursor"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <Show
          when={props.model}
          fallback={
            <div style={{ color: 'var(--text-muted)', 'font-size': '13px' }}>
              Fix JSON errors in the sidebar to render preview.
            </div>
          }
        >
          <div
            class="svg-host"
            style={{
              transform: `translate(${pan().x}px, ${pan().y}px) scale(${zoom()})`,
              'transform-origin': 'center center',
            }}
            innerHTML={svgMarkup()}
            onClick={handleSvgClick}
          />

          <div class="zoom-hud" role="group" aria-label="Canvas zoom controls">
            <button class="zoom-btn" onClick={zoomOut} title="Zoom out" aria-label="Zoom out">
              −
            </button>
            <button
              class="zoom-readout"
              onClick={resetViewport}
              title="Reset zoom and pan to 100%"
              aria-label="Reset zoom"
            >
              {Math.round(zoom() * 100)}%
            </button>
            <button class="zoom-btn" onClick={zoomIn} title="Zoom in" aria-label="Zoom in">
              +
            </button>
          </div>

          <Show when={view() === 'iso'}>
            <div class="orbit-hint">Drag to rotate • Shift+drag to pan • Scroll to zoom</div>
          </Show>
          <Show when={view() !== 'iso'}>
            <div class="orbit-hint">Drag to pan • Scroll to zoom • Click elements to edit</div>
          </Show>
        </Show>
      </div>
    </div>
  );
}
