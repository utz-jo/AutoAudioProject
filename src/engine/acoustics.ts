import { SPEED_OF_SOUND } from './layout';
import type { Acoustics, DesignInput, Placement, Room, Simulation } from './types';

const D2R = Math.PI / 180;
export const TAPS_100V = [0.75, 1.5, 3, 6, 10, 15, 20, 30, 60, 100];

type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export interface Frame { f: V3; r: V3; u: V3; yaw: number; pitch: number }

/** Sistema de eixos local da caixa (frente, direita, cima) a partir do ponto de mira. */
export function frame(s: Placement): Frame {
  const raw: V3 = [(s.tx ?? s.x) - s.x, (s.ty ?? s.y) - s.y, (s.tz ?? s.z - 1) - s.z];
  const len = Math.hypot(...raw) || 1;
  const f = raw.map((v) => v / len) as V3;
  const yaw = Math.atan2(f[1], f[0]);
  const pitch = Math.asin(f[2]);
  return {
    f, yaw, pitch,
    r: [-Math.sin(yaw), Math.cos(yaw), 0],
    u: [-Math.sin(pitch) * Math.cos(yaw), -Math.sin(pitch) * Math.sin(yaw), Math.cos(pitch)],
  };
}

/** Atenuação fora do eixo: −6 dB na borda da abertura nominal, limitada a −30 dB. */
export function offAxisDb(offH: number, offV: number, ah: number, av: number): number {
  return Math.max(-30, -6 * ((offH / (ah / 2)) ** 2 + (offV / (av / 2)) ** 2)) + 0;
}

/**
 * Nível de um line array no eixo: campo próximo cilíndrico (−3 dB/dobro) até a
 * distância de transição em 1 kHz, depois esférico (−6 dB/dobro).
 */
export function lineArrayLevel(sens: number, power: number, n: number, eh: number, r: number): number {
  const length = n * eh;
  const dc = Math.max(1, (length * length * 1000) / (2 * SPEED_OF_SOUND));
  const base = sens + 10 * Math.log10(power) + 20 * Math.log10(n);
  return r < dc ? base - 20 * Math.log10(dc) - 10 * Math.log10(r / dc) : base - 20 * Math.log10(r);
}

/** SPL (dB) num ponto da plateia, com cada caixa recebendo `power` W. */
export function splAt(room: Room, sp: Acoustics, list: Placement[], frames: (Frame | null)[], x: number, y: number, power: number): number {
  let energy = 0;
  list.forEach((s, i) => {
    const d: V3 = [x - s.x, y - s.y, room.ear - s.z];
    const r = Math.max(0.5, Math.hypot(...d));
    let att: number;
    if (s.down) {
      const off = Math.acos(Math.max(-1, Math.min(1, -d[2] / r))) / D2R;
      att = offAxisDb(off, 0, sp.ah, sp.av);
    } else {
      const F = frames[i]!;
      const a = dot(d, F.f);
      const offH = Math.atan2(Math.abs(dot(d, F.r)), a) / D2R;
      // No line array a curvatura é tida como ajustada para cobrir a plateia.
      const offV = sp.kind === 'la' ? 0 : Math.atan2(Math.abs(dot(d, F.u)), a) / D2R;
      att = offAxisDb(offH, offV, sp.ah, sp.av);
    }
    const lv = sp.kind === 'la'
      ? lineArrayLevel(sp.sens, power, s.n ?? 8, sp.eh ?? 0.25, r)
      : sp.sens + 10 * Math.log10(power) - 20 * Math.log10(r);
    energy += 10 ** ((lv + att + (s.gain ?? 0)) / 10);
  });
  return 10 * Math.log10(energy);
}

export const isPA = (k: Acoustics['kind']) => k === 'ps' || k === 'la';

/** Simula o mapa de SPL e dimensiona a potência para atingir a meta. */
export function simulate(d: DesignInput, list: Placement[]): Simulation {
  const { room, speaker: sp } = d;
  const frames = list.map((s) => (s.down ? null : frame(s)));
  const step = Math.max(0.1, Math.max(room.W, room.L) / 120);
  const stageDepth = isPA(sp.kind) ? Math.min(2, room.L / 4) : 0;

  const raw: [number, number, number][] = [];
  for (let y = step / 2; y < room.L; y += step)
    for (let x = step / 2; x < room.W; x += step) raw.push([x, y, splAt(room, sp, list, frames, x, y, 1)]);

  const aud = raw.filter((q) => q[1] >= stageDepth);
  const mean1 = aud.reduce((a, q) => a + q[2], 0) / aud.length;
  const need = 10 ** ((d.target - mean1) / 10);
  const power = Math.min(need, sp.pmax);
  const g = 10 * Math.log10(power);
  const tap = Math.min(TAPS_100V.find((t) => t >= need) ?? TAPS_100V[TAPS_100V.length - 1], sp.pmax);

  let min = Infinity, max = -Infinity, within = 0;
  const mean = mean1 + g;
  for (const q of aud) {
    const v = q[2] + g;
    if (v < min) min = v;
    if (v > max) max = v;
    if (Math.abs(v - mean) <= 3) within++;
  }
  const boxes = sp.kind === 'la' ? list.reduce((a, s) => a + (s.n ?? 0), 0) : list.length;

  return {
    pts: raw.map((q) => [q[0], q[1], q[2] + g]),
    step, stageDepth, mean, min, max,
    uniformity: within / aud.length,
    need, power, tap, boxes,
    amp: Math.ceil((boxes * tap * 1.2) / 10) * 10,
    headroom: 10 * Math.log10(sp.pmax / need),
    maxMean: mean1 + 10 * Math.log10(sp.pmax),
  };
}

/** Avisos de projeto em linguagem simples. */
export function warnings(d: DesignInput, list: Placement[], sim: Simulation): string[] {
  const { room: p, speaker: s } = d;
  const fmt = (n: number, f = 0) => n.toLocaleString('pt-BR', { minimumFractionDigits: f, maximumFractionDigits: f });
  const w: string[] = [];
  const pa = isPA(s.kind);
  if (sim.need > s.pmax)
    w.push(`Para ${d.target} dB cada caixa precisaria de ${fmt(sim.need)} W, acima dos ${s.pmax} W suportados. Use um modelo mais sensível, mais caixas ou reduza a meta.`);
  else if (pa && sim.headroom < 10)
    w.push(`Folga de só ${fmt(sim.headroom, 1)} dB até a potência máxima. Para música ao vivo recomenda-se pelo menos 10 dB para os picos.`);
  if (s.kind === 'teto' && p.H > 6) w.push('Pé-direito acima de 6 m: caixas de teto perdem eficiência. Considere point source ou line array.');
  if (s.kind === 'teto' && p.H - p.ear < 1) w.push('Pouca distância entre teto e ouvintes: a cobertura de cada caixa fica pequena e o número de caixas sobe.');
  if (s.kind === 'la' && p.H < 5) w.push('Pé-direito baixo para line array: o array precisa de altura para alcançar o fundo. Avalie point source.');
  if (s.kind === 'la' && p.L < 15) w.push('Ambiente curto para line array. Com menos de ~15 m de profundidade, point source costuma ser mais simples e barato.');
  if (s.kind === 'la' && p.L > 60) w.push('Plateia com mais de 60 m: considere uma linha de delay. Esta versão ainda não posiciona delays para line array.');
  if (s.kind === 'ps' && list.some((x) => (x.delay ?? 0) > 0)) w.push('Foram incluídas torres de delay. Ajuste o atraso de cada uma no processador conforme a tabela.');
  if (!pa && sim.need < 0.75) w.push(`A meta pede só ${fmt(sim.need, 2)} W por caixa. Use o menor tap e ajuste o volume no amplificador.`);
  if (sim.uniformity < 0.6)
    w.push(s.kind === 'teto' ? 'Uniformidade baixa. Experimente o critério “centro a centro” ou mais caixas.' : 'Uniformidade baixa. Experimente outro modelo, mais caixas ou mova as caixas na planta.');
  return w;
}
