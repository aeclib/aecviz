export type VizThemeMode = 'light' | 'dark';

export interface VizTheme {
  bg: string;
  title: string;
  subtitle: string;
  mutedText: string;
  gridLine: string;
  gridBubbleFill: string;
  gridBubbleStroke: string;
  gridBubbleText: string;
  dimLine: string;
  dimText: string;
  plateFloorFill: string;
  plateRoofFill: string;
  plateCanopyFill: string;
  plateStroke: string;
  openingFill: string;
  wallExterior: string;
  wallShear: string;
  wallBearing: string;
  wallPartition: string;
  wallFaceFill: string;
  wallFaceStroke: string;
  roofFaceFill: string;
  roofFaceStroke: string;
  parapetFill: string;
  beamGravity: string;
  beamCollector: string;
  columnFill: string;
  columnStroke: string;
}

export const LIGHT_THEME: VizTheme = {
  bg: '#ffffff',
  title: '#0f172a',
  subtitle: '#475569',
  mutedText: '#64748b',
  gridLine: '#94a3b8',
  gridBubbleFill: '#f8fafc',
  gridBubbleStroke: '#475569',
  gridBubbleText: '#0f172a',
  dimLine: '#475569',
  dimText: '#0f172a',
  plateFloorFill: 'rgba(226, 232, 240, 0.42)',
  plateRoofFill: 'rgba(199, 210, 254, 0.28)',
  plateCanopyFill: 'rgba(203, 213, 225, 0.22)',
  plateStroke: '#64748b',
  openingFill: '#ffffff',
  wallExterior: '#1e293b',
  wallShear: '#dc2626',
  wallBearing: '#0284c7',
  wallPartition: '#94a3b8',
  wallFaceFill: 'rgba(241, 245, 249, 0.88)',
  wallFaceStroke: '#475569',
  roofFaceFill: 'rgba(203, 213, 225, 0.82)',
  roofFaceStroke: '#334155',
  parapetFill: 'rgba(148, 163, 184, 0.85)',
  beamGravity: '#0f766e',
  beamCollector: '#d97706',
  columnFill: '#0f172a',
  columnStroke: '#ffffff',
};

export const DARK_THEME: VizTheme = {
  bg: '#0f172a',
  title: '#f8fafc',
  subtitle: '#cbd5e1',
  mutedText: '#94a3b8',
  gridLine: '#475569',
  gridBubbleFill: '#1e293b',
  gridBubbleStroke: '#94a3b8',
  gridBubbleText: '#f8fafc',
  dimLine: '#94a3b8',
  dimText: '#e2e8f0',
  plateFloorFill: 'rgba(51, 65, 85, 0.48)',
  plateRoofFill: 'rgba(99, 102, 241, 0.22)',
  plateCanopyFill: 'rgba(71, 85, 105, 0.28)',
  plateStroke: '#94a3b8',
  openingFill: '#0f172a',
  wallExterior: '#f8fafc',
  wallShear: '#f87171',
  wallBearing: '#38bdf8',
  wallPartition: '#64748b',
  wallFaceFill: 'rgba(30, 41, 59, 0.86)',
  wallFaceStroke: '#94a3b8',
  roofFaceFill: 'rgba(51, 65, 85, 0.85)',
  roofFaceStroke: '#cbd5e1',
  parapetFill: 'rgba(71, 85, 105, 0.9)',
  beamGravity: '#2dd4bf',
  beamCollector: '#fbbf24',
  columnFill: '#f8fafc',
  columnStroke: '#0f172a',
};

export function resolveTheme(theme?: VizThemeMode | VizTheme): VizTheme {
  if (!theme || theme === 'light') return LIGHT_THEME;
  if (theme === 'dark') return DARK_THEME;
  return theme;
}
