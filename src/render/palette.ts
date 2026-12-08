// The whole app uses only these colors (mirrored as CSS variables in styles.css).
export const P = {
  ink: '#151a22',
  night: '#1f2836',
  slate900: '#2a3646',
  slate700: '#41536a',
  slate500: '#6a8199',
  slate300: '#9fb2c3',
  fog: '#c9d5de',
  snow: '#e9eff3',
  white: '#f8fafb',
  deep: '#1d3a52',
  water: '#2b5675',
  shallow: '#3f7395',
  pine900: '#183528',
  pine700: '#24503a',
  pine500: '#3a6b4c',
  moss: '#5e7f5c',
  sage: '#8d9c7a',
  steppe: '#b3a888',
  rock: '#6d6a66',
  asphalt: '#3a3c42',
  road: '#d8d0b4',
  amber: '#f0b44c',
  /** The single warning accent. */
  accent: '#e2683c',
} as const;

export type ColorKey = keyof typeof P;

export function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
