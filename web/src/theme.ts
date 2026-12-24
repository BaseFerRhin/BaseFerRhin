/**
 * BaseFerRhin — archaeological dark theme + domain color palettes.
 * Aligned with src/ui/archaeo_palettes.py and docs/UI.md.
 */

export const THEME = {
  bg: '#0f0f1a',
  surface: '#16182d',
  border: '#2a2d50',
  accent: '#C47D3B', // bronze
  text: '#e8e8f0',
  textMuted: '#9aa0b5',
  hallstatt: '#D95F02',
  latene: '#1B9E77',
} as const;

/** Site type palette (TypeSite). */
export const TYPE_COLORS: Record<string, string> = {
  oppidum: '#E31A1C',
  habitat: '#1F78B4',
  nécropole: '#6A3D9A',
  dépôt: '#FF7F00',
  sanctuaire: '#33A02C',
  atelier: '#B15928',
  tumulus: '#FB9A99',
  voie: '#A6CEE3',
  indéterminé: '#B2DF8A',
};

/** Period palette (Periode). */
export const PERIODE_COLORS: Record<string, string> = {
  Hallstatt: '#D95F02',
  'La Tène': '#1B9E77',
  'Hallstatt/La Tène': '#7570B3',
  indéterminé: '#999999',
};

/** Fallback color for unknown values. */
export const FALLBACK_COLOR = '#888888';

export function colorForType(type: string | null | undefined): string {
  if (!type) return FALLBACK_COLOR;
  return TYPE_COLORS[type] ?? FALLBACK_COLOR;
}

export function colorForPeriode(periode: string | null | undefined): string {
  if (!periode) return FALLBACK_COLOR;
  return PERIODE_COLORS[periode] ?? FALLBACK_COLOR;
}

/** Chronology sub-periods (order + approximate start/end years, BCE). */
export interface SubPeriod {
  code: string;
  label: string;
  start: number; // negative = BCE
  end: number;
  culture: 'Hallstatt' | 'La Tène';
}

export const SUB_PERIODS: SubPeriod[] = [
  {code: 'Ha C', label: 'Ha C', start: -600, end: -500, culture: 'Hallstatt'},
  {code: 'Ha D', label: 'Ha D', start: -500, end: -450, culture: 'Hallstatt'},
  {code: 'LT A', label: 'LT A', start: -450, end: -350, culture: 'La Tène'},
  {code: 'LT B', label: 'LT B', start: -350, end: -250, culture: 'La Tène'},
  {code: 'LT C', label: 'LT C', start: -250, end: -150, culture: 'La Tène'},
  {code: 'LT D', label: 'LT D', start: -150, end: -25, culture: 'La Tène'},
];

export const CULTURE_COLORS: Record<string, string> = {
  Hallstatt: PERIODE_COLORS.Hallstatt,
  'La Tène': PERIODE_COLORS['La Tène'],
};