import { render } from 'solid-js/web';
import type { StudioHost } from './hostTypes';
import { BuildingModelViewer } from './BuildingModelViewer';
import { ModelsPanel } from './ModelsPanel';
import pluginCss from './plugin.css?inline';

const STYLE_ELEMENT_ID = 'aecviz-studio-plugin-styles';

function ensurePluginStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ELEMENT_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = pluginCss;
  document.head.appendChild(style);
}

export function mount(container: HTMLElement, host: StudioHost): () => void {
  ensurePluginStyles();
  container.innerHTML = '';

  const dispose = render(() => {
    if (host.panelId === 'models') {
      return <ModelsPanel host={host} />;
    }
    if (host.filePath) {
      return <BuildingModelViewer host={host} filePath={host.filePath} />;
    }
    return (
      <div style={{ padding: '16px', color: 'var(--muted)', 'font-family': 'var(--font-mono)' }}>
        Open any aeclib.building/v0 JSON file or switch to the Models left panel.
      </div>
    );
  }, container);

  return () => {
    dispose();
    container.innerHTML = '';
  };
}
