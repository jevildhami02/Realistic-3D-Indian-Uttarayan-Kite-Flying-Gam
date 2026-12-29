export type GamePhase = 'title' | 'playing' | 'paused' | 'snapped';

export type GraphicsQualitySetting = 'auto' | 'low' | 'medium' | 'high';
export type ResolvedGraphicsQuality = 'low' | 'medium' | 'high';

export type CameraMode = 'terrace' | 'chase' | 'sky';

export type KiteStatus = 'Steady' | 'Climbing' | 'Diving' | 'Banking' | 'Reeling' | 'Releasing' | 'Pulling' | 'Low Lift' | 'High Tension' | 'Snapped';

export interface KiteTheme {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  border: string;
  tail: string;
  pattern: 'chevron' | 'sunburst' | 'diamond' | 'band' | 'half' | 'lotus';
}

export interface HudSnapshot {
  phase: GamePhase;
  windSpeedKmh: number;
  windDirectionDeg: number; // 0 = North (-Z), 90 = East (+X), 180 = South (+Z), 270 = West (-X)
  windGustLabel: 'Calm' | 'Steady' | 'Breezy' | 'Gusting';
  tensionPct: number; // 0..100
  stringLengthM: number;
  maxStringLengthM: number;
  altitudeM: number;
  kiteStatus: KiteStatus;
  score: number;
  cuts: number;
  ringsPassed: number;
  bestScore: number;
  activeRivals: number;
  cameraMode: CameraMode;
  graphicsSetting: GraphicsQualitySetting;
  resolvedQuality: ResolvedGraphicsQuality;
  rendererLabel: string;
  muted: boolean;
  cameraSensitivity: number;
  showTouchControls: boolean;
  lastEventText: string | null;
  lastEventSeq: number;
  snapReason: string | null;
  selectedKiteThemeId: string;
}

export interface ControlInputState {
  moveX: number; // -1 left .. +1 right
  moveY: number; // -1 dive .. +1 climb
  reelIn: boolean;
  releaseOut: boolean;
  tug: boolean; // sharp khech burst
}

export const KITE_THEMES: KiteTheme[] = [
  {
    id: 'uttarayan_saffron',
    name: 'Kesariya Sun',
    primary: '#f97316',
    secondary: '#fef3c7',
    accent: '#be123c',
    border: '#7c2d12',
    tail: '#fb923c',
    pattern: 'sunburst',
  },
  {
    id: 'royal_peacock',
    name: 'Mor Pankh',
    primary: '#0d9488',
    secondary: '#fde047',
    accent: '#1e3a8a',
    border: '#042f2e',
    tail: '#14b8a6',
    pattern: 'diamond',
  },
  {
    id: 'jaipur_crimson',
    name: 'Sindoor Band',
    primary: '#dc2626',
    secondary: '#fff7ed',
    accent: '#f59e0b',
    border: '#450a0a',
    tail: '#f87171',
    pattern: 'band',
  },
  {
    id: 'marigold_magenta',
    name: 'Genda Gulab',
    primary: '#db2777',
    secondary: '#fbbf24',
    accent: '#4c1d95',
    border: '#500724',
    tail: '#f472b6',
    pattern: 'chevron',
  },
  {
    id: 'indigo_lotus',
    name: 'Neel Kamal',
    primary: '#1d4ed8',
    secondary: '#f0f9ff',
    accent: '#f97316',
    border: '#172554',
    tail: '#60a5fa',
    pattern: 'lotus',
  },
  {
    id: 'emerald_kite',
    name: 'Amdavad Green',
    primary: '#15803d',
    secondary: '#fef08a',
    accent: '#dc2626',
    border: '#052e16',
    tail: '#4ade80',
    pattern: 'half',
  },
];

export const DEFAULT_HUD_SNAPSHOT: HudSnapshot = {
  phase: 'title',
  windSpeedKmh: 16,
  windDirectionDeg: 35,
  windGustLabel: 'Steady',
  tensionPct: 24,
  stringLengthM: 28,
  maxStringLengthM: 120,
  altitudeM: 19,
  kiteStatus: 'Steady',
  score: 0,
  cuts: 0,
  ringsPassed: 0,
  bestScore: 0,
  activeRivals: 0,
  cameraMode: 'terrace',
  graphicsSetting: 'auto',
  resolvedQuality: 'medium',
  rendererLabel: 'WebGL 2',
  muted: false,
  cameraSensitivity: 1.0,
  showTouchControls: false,
  lastEventText: null,
  lastEventSeq: 0,
  snapReason: null,
  selectedKiteThemeId: KITE_THEMES[0].id,
};
