export type ThemeKey = 'emerald' | 'aurora' | 'rose';

export interface TreeTheme {
  key: ThemeKey;
  name: string;
  accentHex: string;
  accentSecondary: string;
  accentBorder: string;
  skyTop: string;
  skyHorizon: string;
  auroraA: string;
  auroraB: string;
  foliageInner: string;
  foliageOuter: string;
  foliageTip: string;
  ribbonPrimary: string;
  ribbonSecondary: string;
  baublePalette: string[];
  crystalPalette: string[];
  giftPalette: string[];
  giftRibbon: string;
  fairyLights: string[];
  starColor: string;
  starEmissive: string;
  floorGlow: string;
  snowTint: string;
  fireworkPalette: string[];
  keyLight: string;
  rimLight: string;
}

export const THEMES: Record<ThemeKey, TreeTheme> = {
  emerald: {
    key: 'emerald',
    name: '鎏金翡翠',
    accentHex: '#f6d365',
    accentSecondary: '#c99438',
    accentBorder: 'rgba(246, 211, 101, 0.5)',
    skyTop: '#020612',
    skyHorizon: '#0b1c36',
    auroraA: '#18c29c',
    auroraB: '#3b82f6',
    foliageInner: '#063d29',
    foliageOuter: '#148f5c',
    foliageTip: '#f8e08e',
    ribbonPrimary: '#ffd978',
    ribbonSecondary: '#fff4d2',
    baublePalette: ['#f3c969', '#d62839', '#fff1c1', '#1b8a5a', '#e09f3e'],
    crystalPalette: ['#fff4cc', '#ffd166', '#9bf6ff'],
    giftPalette: ['#b91c1c', '#115e3b', '#1d4ed8', '#9a6b24'],
    giftRibbon: '#f8d568',
    fairyLights: ['#ffe396', '#ffbe55', '#ff6b6b', '#fff8e7'],
    starColor: '#fff5cc',
    starEmissive: '#ffca4b',
    floorGlow: '#174e4f',
    snowTint: '#edf6ff',
    fireworkPalette: ['#ffd166', '#ff595e', '#4cc9f0', '#fff3b0', '#72efdd'],
    keyLight: '#ffe0a3',
    rimLight: '#5eead4',
  },
  aurora: {
    key: 'aurora',
    name: '极光冰雪',
    accentHex: '#8be9fd',
    accentSecondary: '#5b8def',
    accentBorder: 'rgba(139, 233, 253, 0.5)',
    skyTop: '#020617',
    skyHorizon: '#0e2248',
    auroraA: '#22d3ee',
    auroraB: '#a855f7',
    foliageInner: '#0c3559',
    foliageOuter: '#2d8bd8',
    foliageTip: '#e6f9ff',
    ribbonPrimary: '#9be7ff',
    ribbonSecondary: '#e5d4ff',
    baublePalette: ['#e2f1ff', '#67e8f9', '#818cf8', '#c084fc', '#f8fafc'],
    crystalPalette: ['#e0f2fe', '#7dd3fc', '#d8b4fe'],
    giftPalette: ['#1e3a8a', '#312e81', '#0e7490', '#4c1d95'],
    giftRibbon: '#bae6fd',
    fairyLights: ['#c4f1ff', '#7dd3fc', '#d8b4fe', '#ffffff'],
    starColor: '#ecfeff',
    starEmissive: '#7dd3fc',
    floorGlow: '#1b3d6d',
    snowTint: '#e0f4ff',
    fireworkPalette: ['#7dd3fc', '#c084fc', '#5eead4', '#f8fafc', '#818cf8'],
    keyLight: '#c7ecff',
    rimLight: '#c084fc',
  },
  rose: {
    key: 'rose',
    name: '玫瑰星梦',
    accentHex: '#f9c5d1',
    accentSecondary: '#e08b9e',
    accentBorder: 'rgba(249, 197, 209, 0.52)',
    skyTop: '#0b0514',
    skyHorizon: '#2a122e',
    auroraA: '#f472b6',
    auroraB: '#fbbf24',
    foliageInner: '#4c1732',
    foliageOuter: '#c45b84',
    foliageTip: '#fff0d6',
    ribbonPrimary: '#ffd6a5',
    ribbonSecondary: '#ffc8dd',
    baublePalette: ['#f7b2c4', '#f6d38b', '#fff1f2', '#d94862', '#e9d5ff'],
    crystalPalette: ['#fff1f2', '#fde68a', '#f9a8d4'],
    giftPalette: ['#9d174d', '#be185d', '#92400e', '#6b21a8'],
    giftRibbon: '#fde68a',
    fairyLights: ['#ffd8e4', '#ffe5a3', '#ffb3c6', '#fffaf5'],
    starColor: '#fff5f7',
    starEmissive: '#f9a8d4',
    floorGlow: '#522042',
    snowTint: '#fff2f7',
    fireworkPalette: ['#f9a8d4', '#fde68a', '#fda4af', '#ddd6fe', '#fff7ed'],
    keyLight: '#ffd9c7',
    rimLight: '#f472b6',
  },
};

export const THEME_ORDER: ThemeKey[] = ['emerald', 'aurora', 'rose'];
