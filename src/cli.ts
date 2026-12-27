#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { validateBuildingModel } from '@aeclib/schema';
import { renderElevationSvg, type ElevationDirection } from './renderElevation';
import { renderIsoSvg } from './renderIso';
import { renderPlanSvg } from './renderPlan';
import type { IsoCornerPreset } from './projection';
import type { VizThemeMode } from './theme';

function printUsage(): void {
  console.log(`Usage:
  aeclib-viz render <model.json> [--view plan|elev|iso] [--out <file.svg>] [--theme light|dark] [--corner SW|SE|NE|NW] [--dir south|north|west|east] [--level <id|all>]
`);
}

function parseArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

const args = process.argv.slice(2);
if (args.length < 2 || args[0] !== 'render') {
  printUsage();
  process.exit(args.includes('--help') || args.includes('-h') ? 0 : 1);
}

const inputPath = path.resolve(process.cwd(), args[1]);
const view = (parseArg(args, '--view') ?? 'iso').toLowerCase();
const theme = (parseArg(args, '--theme') ?? 'light') as VizThemeMode;
const corner = (parseArg(args, '--corner') ?? 'SW').toUpperCase() as IsoCornerPreset;
const dir = (parseArg(args, '--dir') ?? 'south').toLowerCase() as ElevationDirection;
const levelId = parseArg(args, '--level') ?? 'all';
const outArg = parseArg(args, '--out');

const raw = JSON.parse(fs.readFileSync(inputPath, 'utf-8'));
const validated = validateBuildingModel(raw);
if (!validated.valid || !validated.model) {
  console.error(`Invalid BuildingModel in ${inputPath}:`);
  for (const issue of validated.issues) {
    console.error(`  [${issue.severity}] ${issue.path}: ${issue.message}`);
  }
  process.exit(1);
}

let svg: string;
if (view === 'plan') {
  svg = renderPlanSvg(validated.model, { levelId, theme });
} else if (view === 'elev' || view === 'elevation') {
  svg = renderElevationSvg(validated.model, { direction: dir, theme });
} else if (view === 'iso' || view === 'isometric') {
  svg = renderIsoSvg(validated.model, { corner, theme });
} else {
  console.error(`Unknown --view "${view}". Expected plan, elev, or iso.`);
  process.exit(1);
}

if (outArg) {
  const outPath = path.resolve(process.cwd(), outArg);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, svg, 'utf-8');
  console.log(`Wrote ${view} SVG (${svg.length} bytes) -> ${outPath}`);
} else {
  process.stdout.write(svg + '\n');
}
