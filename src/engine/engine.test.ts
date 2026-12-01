import { describe, expect, it } from 'vitest';
import { autoLayout, ceilingRadius } from './layout';
import { lineArrayLevel, offAxisDb, simulate } from './acoustics';
import type { Acoustics, DesignInput } from './types';

const ceiling6: Acoustics = { kind: 'teto', sens: 89, pmax: 30, ah: 100, av: 100 };
const ps12: Acoustics = { kind: 'ps', sens: 97, pmax: 400, ah: 90, av: 60 };
const la8: Acoustics = { kind: 'la', sens: 98, pmax: 400, ah: 100, av: 10, eh: 0.25 };

const design = (speaker: Acoustics, W: number, L: number, H: number, target: number, ear = 1.2): DesignInput => ({
  room: { W, L, H, ear }, speaker, target, overlap: 1.4142,
});

describe('diretividade e propagação', () => {
  it('atenua 6 dB na borda da abertura e limita em −30 dB', () => {
    expect(offAxisDb(45, 0, 90, 90)).toBeCloseTo(-6);
    expect(offAxisDb(0, 0, 90, 90)).toBe(0);
    expect(offAxisDb(180, 0, 90, 90)).toBe(-30);
  });

  it('line array cai 3 dB por dobro no campo próximo e 6 dB depois da transição', () => {
    const near = lineArrayLevel(98, 1, 12, 0.25, 2) - lineArrayLevel(98, 1, 12, 0.25, 4);
    const far = lineArrayLevel(98, 1, 12, 0.25, 40) - lineArrayLevel(98, 1, 12, 0.25, 80);
    expect(near).toBeCloseTo(3.01, 1);
    expect(far).toBeCloseTo(6.02, 1);
  });

  it('raio de cobertura do teto segue a geometria', () => {
    expect(ceilingRadius(3, 1.2, 90)).toBeCloseTo(1.8);
  });
});

describe('projeto automático', () => {
  it('restaurante 12×8×3 m com teto 6,5": 12 caixas na meta e boa uniformidade', () => {
    const d = design(ceiling6, 12, 8, 3, 72);
    const list = autoLayout(d);
    const sim = simulate(d, list);
    expect(list).toHaveLength(12);
    expect(sim.mean).toBeCloseTo(72, 5);
    expect(sim.uniformity).toBeGreaterThan(0.9);
  });

  it('point source só cria torres de delay acima de 30 m, com atraso de Haas', () => {
    expect(autoLayout(design(ps12, 18, 26, 7, 85)).some((s) => s.nm.startsWith('D'))).toBe(false);
    const delays = autoLayout(design(ps12, 18, 45, 7, 85)).filter((s) => s.nm.startsWith('D'));
    expect(delays).toHaveLength(2);
    expect(delays[0].delay).toBeCloseTo(((20 - 0.6) / 343) * 1000 + 10, 3);
  });

  it('line array em 30×45×12 m: dois arrays içados acima de 6 m e folga positiva', () => {
    const d = design(la8, 30, 45, 12, 100, 1.6);
    const list = autoLayout(d);
    const sim = simulate(d, list);
    expect(list.map((s) => s.nm)).toEqual(['LA E', 'LA D']);
    expect(list[0].z).toBeGreaterThan(6);
    expect(sim.boxes).toBe(18);
    expect(sim.headroom).toBeGreaterThan(10);
  });
});
