export const fmt = (n: number, d = 1) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

/** Faixas do mapa: desvio em relação à meta, em dB. */
export const BANDS = [
  { lo: -Infinity, hi: -6, c: '#3d6fb6', t: 'Mais de 6 dB abaixo da meta' },
  { lo: -6, hi: -3, c: '#93b5e0', t: '3 a 6 dB abaixo' },
  { lo: -3, hi: 3, c: '#3aa66a', t: 'Na meta (±3 dB)' },
  { lo: 3, hi: 6, c: '#f0a35c', t: '3 a 6 dB acima' },
  { lo: 6, hi: Infinity, c: '#c8371e', t: 'Mais de 6 dB acima' },
];

export const bandColor = (dev: number) => (BANDS.find((b) => dev >= b.lo && dev < b.hi) ?? BANDS[2]).c;
