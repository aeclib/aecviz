# aecviz (`@aeclib/aecviz`)

Framework-agnostic 2D (`Plan`, `Elevation`) and 3D Isometric SVG visualization engine—plus a lightweight, static GitHub Pages interactive inspector—for [`@aeclib/schema`](https://github.com/aeclib/schema) building models (`aeclib.building/v0`).

**Live App:** https://aeclib.github.io/aecviz/

## Features

- **Pure TypeScript → SVG Library (`src/`):** Zero UI framework dependencies. Works in SolidJS (`lateral-viz`), Node/Python headless workflows (`skill-modules`), and PDF/HTML permit calculation reports.
- **Interactive Static Web App (`app/`):**
  1. Paste, drop, open, or deep-link any `aeclib.building/v0` JSON (`#z=<base64url(deflate-raw(json))>` — client-side only, never sent to a server) or pick a built-in example.
  2. Drag to rotate the 3D isometric camera (`SW / SE / NE / NW` snaps) or switch to `Plan` / `Elevation` with zoom & pan controls.
  3. Click any wall, gridline, beam, column, or plate to edit properties (toggle shear/bearing wall roles, shift gridlines with linked elements) with live two-way JSON sync.
  4. Use the **`{ }`** menu to **Open JSON File…**, **Copy JSON**, **Copy Share Link**, **Format**, or **Download** the updated JSON back to your local workspace.

## Development

```bash
npm install
npm run dev:app    # Start local interactive studio at http://localhost:5173
npm run verify     # typecheck + vitest + library build + static app build (app/dist)
npm run preview:app
```

## Library Usage

```ts
import { validateBuildingModel } from '@aeclib/schema';
import { renderPlanSvg, renderElevationSvg, renderIsoSvg } from '@aeclib/aecviz';

const { model } = validateBuildingModel(jsonData);
if (model) {
  const planSvg = renderPlanSvg(model, { theme: 'light' });
  const elevSvg = renderElevationSvg(model, { direction: 'south' });
  const isoSvg = renderIsoSvg(model, { corner: 'SW', theme: 'dark' });
}
```

## License

Apache-2.0
