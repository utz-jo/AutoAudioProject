import type { DesignInput, Placement } from './types';

export const SPEED_OF_SOUND = 343;
const D2R = Math.PI / 180;

/** Raio de cobertura (−6 dB) de uma caixa de teto na altura do ouvido. */
export function ceilingRadius(H: number, ear: number, ah: number): number {
  return Math.max(0.3, H - ear) * Math.tan((ah / 2) * D2R);
}

/** Elementos por array sugeridos pela profundidade da plateia. */
export function autoElements(L: number): number {
  return Math.min(16, Math.max(4, Math.ceil(L / 8) + 3));
}

/** Posicionamento automático das caixas conforme o tipo de sistema. */
export function autoLayout(d: DesignInput): Placement[] {
  const { room: p, speaker: s } = d;
  const half = (s.ah / 2) * D2R;
  const out: Placement[] = [];

  if (s.kind === 'teto') {
    const spacing = ceilingRadius(p.H, p.ear, s.ah) * d.overlap;
    const nx = Math.max(1, Math.ceil(p.W / spacing));
    const ny = Math.max(1, Math.ceil(p.L / spacing));
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        out.push({ nm: `C${out.length + 1}`, x: ((i + 0.5) * p.W) / nx, y: ((j + 0.5) * p.L) / ny, z: p.H, down: true });
    return out;
  }

  if (s.kind === 'parede') {
    // Caixas nas duas paredes mais longas, alternadas, miradas para o centro.
    const longX = p.W >= p.L;
    const lng = longX ? p.W : p.L;
    const sh = longX ? p.L : p.W;
    const z = Math.min(p.H - 0.3, 2.5);
    const dist = Math.hypot(sh / 2, z - p.ear);
    const spacing = Math.max(1, dist * Math.tan(half) * d.overlap);
    const n = Math.max(1, Math.ceil(lng / spacing));
    const add = (a: number, far: boolean) => {
      const w = far ? sh - 0.05 : 0.05;
      const pos = longX ? { x: a, y: w, tx: a, ty: sh / 2 } : { x: w, y: a, tx: sh / 2, ty: a };
      out.push({ nm: `C${out.length + 1}`, ...pos, z, tz: p.ear });
    };
    for (let i = 0; i < n; i++) add(((i + 0.5) * lng) / n, false);
    if (sh > 5) for (let i = 0; i < n; i++) add(((i + 1) * lng) / (n + 1), true);
    return out;
  }

  const y0 = 0.6;
  const aimY = Math.min(p.L * 0.6, p.L - 1);

  if (s.kind === 'ps') {
    const z = Math.max(p.ear + 0.5, Math.min(p.H - 0.4, 3.2));
    const wcov = 2 * aimY * Math.tan(half);
    const nf = p.W < 6 ? 1 : Math.max(2, Math.ceil(p.W / wcov));
    const xs = Array.from({ length: nf }, (_, i) => ((i + 0.5) * p.W) / nf);
    xs.forEach((x, i) => out.push({ nm: `P${i + 1}`, x, y: y0, z, tx: x + (p.W / 2 - x) * 0.3, ty: aimY, tz: p.ear, delay: 0 }));
    // Torres de delay a cada 20 m quando a profundidade passa de 30 m.
    if (p.L > 30) {
      let row = 0;
      for (let yd = 20; yd < p.L - 8; yd += 20) {
        row++;
        xs.forEach((x, i) =>
          out.push({
            nm: `D${row}.${i + 1}`, x, y: yd, z, tx: x, ty: Math.min(p.L - 1, yd + 15), tz: p.ear,
            gain: -4, delay: ((yd - y0) / SPEED_OF_SOUND) * 1000 + 10,
          }),
        );
      }
    }
    return out;
  }

  // Line array: arrays suspensos nas laterais do palco (ou um central em salas estreitas).
  const n = d.elements || autoElements(p.L);
  const eh = s.eh ?? 0.25;
  const z = Math.max(p.ear + 1, Math.min(p.H - 0.5, 0.12 * p.L + (n * eh) / 2 + 2));
  const xs = p.W < 10 ? [p.W / 2] : [p.W * 0.12, p.W * 0.88];
  const names = xs.length > 1 ? ['LA E', 'LA D'] : ['LA C'];
  xs.forEach((x, i) =>
    out.push({ nm: names[i], x, y: y0, z, tx: x + (p.W / 2 - x) * 0.25, ty: Math.max(aimY, p.L * 0.55), tz: p.ear, n, delay: 0 }),
  );
  return out;
}
