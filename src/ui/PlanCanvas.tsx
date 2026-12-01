import { useEffect, useRef, useState } from 'react';
import { frame, isPA } from '../engine/acoustics';
import { ceilingRadius } from '../engine/layout';
import type { DesignInput, Placement, Simulation } from '../engine/types';
import { bandColor, fmt } from './format';

interface Props {
  design: DesignInput;
  list: Placement[];
  sim: Simulation;
  onMove: (index: number, x: number, y: number) => void;
}

interface Geo { ox: number; oy: number; sc: number }

/** Planta baixa com mapa de SPL e caixas arrastáveis. */
export function PlanCanvas({ design, list, sim, onMove }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const geo = useRef<Geo | null>(null);
  const [drag, setDrag] = useState(-1);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = cv.current?.getContext('2d');
    if (!c || !size.w) return;
    const { room: p, speaker: sp, target } = design;
    const dpr = window.devicePixelRatio || 1;
    const Wc = size.w, Hc = size.h;
    cv.current!.width = Wc * dpr;
    cv.current!.height = Hc * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, Wc, Hc);
    const ink = getComputedStyle(document.body).color;
    const PA = isPA(sp.kind);
    const m = { l: 44, r: 16, t: 22, b: 40 };
    const sc = Math.min((Wc - m.l - m.r) / p.W, (Hc - m.t - m.b) / p.L);
    const ox = m.l + (Wc - m.l - m.r - p.W * sc) / 2;
    const oy = m.t + (Hc - m.t - m.b - p.L * sc) / 2;
    geo.current = { ox, oy, sc };
    const X = (x: number) => ox + x * sc, Y = (y: number) => oy + y * sc;

    for (const [x, y, v] of sim.pts) {
      c.fillStyle = bandColor(v - target);
      c.fillRect(X(x - sim.step / 2), Y(y - sim.step / 2), sim.step * sc + 0.6, sim.step * sc + 0.6);
    }
    if (PA && sim.stageDepth > 0) {
      c.fillStyle = 'rgba(20,18,16,.35)';
      c.fillRect(X(0), Y(0), p.W * sc, sim.stageDepth * sc);
    }
    c.strokeStyle = ink;
    c.lineWidth = 3;
    c.strokeRect(X(0), Y(0), p.W * sc, p.L * sc);
    c.font = '13px "Schibsted Grotesk",system-ui';
    c.textAlign = 'center';
    c.fillStyle = ink;
    c.fillText(`${fmt(p.W)} m`, X(p.W / 2), Y(p.L) + 26);
    if (PA) {
      c.fillStyle = '#fff';
      c.fillText('Palco / área técnica', X(p.W / 2), Y(sim.stageDepth / 2) + 4);
      c.fillStyle = ink;
    }
    c.save();
    c.translate(X(0) - 26, Y(p.L / 2));
    c.rotate(-Math.PI / 2);
    c.fillText(`${fmt(p.L)} m`, 0, 0);
    c.restore();

    // Cobertura: círculos (teto) ou cunha da abertura horizontal.
    c.save();
    c.beginPath();
    c.rect(X(0), Y(0), p.W * sc, p.L * sc);
    c.clip();
    c.setLineDash([4, 4]);
    c.lineWidth = 1.2;
    c.strokeStyle = 'rgba(0,0,0,.55)';
    if (sp.kind === 'teto') {
      const r = ceilingRadius(p.H, p.ear, sp.ah) * sc;
      for (const s of list) { c.beginPath(); c.arc(X(s.x), Y(s.y), r, 0, 7); c.stroke(); }
    } else {
      const len = Math.min(Math.max(p.W, p.L) * 0.35, PA ? Math.max(6, p.L * 0.4) : p.L) * sc;
      const h = ((sp.ah / 2) * Math.PI) / 180;
      for (const s of list) {
        const { yaw } = frame(s);
        c.beginPath();
        c.moveTo(X(s.x) + Math.cos(yaw - h) * len, Y(s.y) + Math.sin(yaw - h) * len);
        c.lineTo(X(s.x), Y(s.y));
        c.lineTo(X(s.x) + Math.cos(yaw + h) * len, Y(s.y) + Math.sin(yaw + h) * len);
        c.stroke();
      }
    }
    c.restore();

    list.forEach((s, i) => {
      const x = X(s.x), y = Y(s.y), hot = i === drag ? '#c8371e' : '#141210';
      if (s.down) {
        c.beginPath(); c.arc(x, y, 10, 0, 7); c.fillStyle = '#fff'; c.fill();
        c.lineWidth = 2.5; c.strokeStyle = '#141210'; c.stroke();
        c.beginPath(); c.arc(x, y, 4, 0, 7); c.fillStyle = hot; c.fill();
      } else {
        const { yaw } = frame(s), w = sp.kind === 'la' ? 26 : 18, h = sp.kind === 'la' ? 12 : 14;
        c.save(); c.translate(x, y); c.rotate(yaw - Math.PI / 2);
        c.fillStyle = hot; c.strokeStyle = '#fff'; c.lineWidth = 2;
        c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.fill(); c.stroke();
        c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-4, h / 2 - 3); c.lineTo(4, h / 2 - 3); c.lineTo(0, h / 2 + 5); c.fill();
        c.restore();
      }
      c.font = '600 12px "Schibsted Grotesk",system-ui';
      c.textAlign = 'left'; c.lineWidth = 3; c.strokeStyle = '#fff'; c.fillStyle = '#141210';
      c.strokeText(s.nm, x + 13, y - 9); c.fillText(s.nm, x + 13, y - 9);
    });
  }, [design, list, sim, size, drag]);

  const local = (e: React.PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    return { mx: e.clientX - r.left, my: e.clientY - r.top };
  };

  return (
    <div className="fig" ref={box}>
      <canvas
        ref={cv}
        role="img"
        aria-label="Planta do ambiente com posição das caixas e mapa de nível sonoro"
        onPointerDown={(e) => {
          const g = geo.current;
          if (!g) return;
          const { mx, my } = local(e);
          let best = -1, bd = 22;
          list.forEach((s, i) => {
            const d = Math.hypot(g.ox + s.x * g.sc - mx, g.oy + s.y * g.sc - my);
            if (d < bd) { bd = d; best = i; }
          });
          if (best >= 0) { setDrag(best); e.currentTarget.setPointerCapture(e.pointerId); }
        }}
        onPointerMove={(e) => {
          const g = geo.current;
          if (drag < 0 || !g) return;
          const { mx, my } = local(e);
          onMove(drag, (mx - g.ox) / g.sc, (my - g.oy) / g.sc);
        }}
        onPointerUp={() => setDrag(-1)}
        onPointerCancel={() => setDrag(-1)}
      />
    </div>
  );
}
