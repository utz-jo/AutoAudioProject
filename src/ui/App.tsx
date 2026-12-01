import { useEffect, useMemo, useState } from 'react';
import { KIND_LABEL, StaticCatalog, type Product } from '../catalog/catalog';
import { isPA, simulate, warnings } from '../engine/acoustics';
import { autoLayout } from '../engine/layout';
import type { DesignInput, Overlap, Placement, SpeakerKind } from '../engine/types';
import { PlanCanvas } from './PlanCanvas';
import { BANDS, fmt } from './format';

interface Preset { label: string; target: number; ear: number; product: string; overlap: Overlap; room: [number, number, number] }

const PRESETS: Record<string, Preset> = {
  rest: { label: 'Restaurante / café', target: 72, ear: 1.2, product: 'ex-teto-65', overlap: 1.4142, room: [12, 8, 3] },
  esc: { label: 'Escritório / recepção', target: 65, ear: 1.2, product: 'ex-teto-65', overlap: 2, room: [10, 8, 2.8] },
  loja: { label: 'Loja / varejo', target: 75, ear: 1.6, product: 'ex-teto-65', overlap: 2, room: [15, 10, 3.5] },
  acad: { label: 'Academia', target: 88, ear: 1.6, product: 'ex-teto-8', overlap: 1.4142, room: [20, 15, 4] },
  aud: { label: 'Igreja / auditório (fala)', target: 85, ear: 1.2, product: 'ex-ps-12', overlap: 1.4142, room: [18, 26, 7] },
  evt: { label: 'Show / evento ao vivo', target: 100, ear: 1.6, product: 'ex-la-8', overlap: 1.4142, room: [30, 45, 12] },
};

const MODE_HINT: Record<SpeakerKind, string> = {
  teto: 'Posições automáticas, em grade uniforme pelo critério de cobertura escolhido.',
  parede: 'Posições automáticas nas paredes mais longas, alternadas e apontadas para o centro.',
  ps: 'Principais na frente do palco (parede de cima), miradas para a plateia. Torres de delay a cada 20 m quando a profundidade passa de 30 m.',
  la: 'Arrays suspensos nas laterais do palco (parede de cima). Número de elementos pela profundidade, ou o que você digitar.',
};

const num = (s: string, lo: number, hi: number, fallback: number) => {
  const v = parseFloat(s.replace(',', '.'));
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
};

export function App() {
  const [catalog, setCatalog] = useState<Product[] | null>(null);
  const [error, setError] = useState('');
  const [uso, setUso] = useState('rest');
  const [f, setF] = useState({ W: '12', L: '8', H: '3', ear: '1.2', target: '72', elements: '' });
  const [productId, setProductId] = useState('ex-teto-65');
  const [overlap, setOverlap] = useState<Overlap>(1.4142);
  const [manual, setManual] = useState<Placement[] | null>(null);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    new StaticCatalog().list().then(setCatalog).catch((e: Error) => setError(e.message));
  }, []);

  const product = catalog?.find((p) => p.id === productId) ?? catalog?.[0];

  const design: DesignInput | null = useMemo(() => {
    if (!product) return null;
    return {
      room: { W: num(f.W, 2, 150, 12), L: num(f.L, 2, 150, 8), H: num(f.H, 2.2, 30, 3), ear: +f.ear },
      speaker: product,
      target: num(f.target, 40, 120, 72),
      overlap,
      elements: f.elements ? Math.round(num(f.elements, 2, 24, 8)) : 0,
    };
  }, [product, f, overlap]);

  const list = useMemo(() => manual ?? (design ? autoLayout(design) : []), [manual, design]);
  const sim = useMemo(() => (design && list.length ? simulate(design, list) : null), [design, list]);

  if (error) return <p className="err">Não foi possível carregar o catálogo: {error}</p>;
  if (!catalog || !design || !sim || !product) return <p className="err">Carregando catálogo…</p>;

  const PA = isPA(product.kind);
  const warn = warnings(design, list, sim);
  const reset = () => setManual(null);
  const field = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setF({ ...f, [k]: e.target.value });
    if (k !== 'target') reset();
  };

  const applyPreset = (key: string) => {
    const p = PRESETS[key];
    setUso(key);
    setF({ ...f, target: String(p.target), ear: String(p.ear), elements: '', W: String(p.room[0]), L: String(p.room[1]), H: String(p.room[2]) });
    setProductId(p.product);
    setOverlap(p.overlap);
    reset();
  };

  const moveSpeaker = (i: number, x: number, y: number) => {
    const next = list.map((s) => ({ ...s }));
    const s = next[i];
    const nx = Math.min(design.room.W, Math.max(0, x)), ny = Math.min(design.room.L, Math.max(0, y));
    if (!s.down) { s.tx = (s.tx ?? s.x) + nx - s.x; s.ty = (s.ty ?? s.y) + ny - s.y; }
    s.x = nx; s.y = ny;
    setManual(next);
  };

  const stats: [string, string][] = [
    [String(sim.boxes), product.kind === 'la' ? `elementos em ${list.length} ${list.length > 1 ? 'arrays' : 'array'}` : 'caixas'],
    [`${fmt(sim.mean)} dB`, 'SPL médio na plateia'],
    [`${fmt(sim.min, 0)}–${fmt(sim.max, 0)}`, 'mín–máx (dB)'],
    [`${Math.round(sim.uniformity * 100)}%`, 'área a ±3 dB da média'],
    ...(PA
      ? ([[`${fmt(sim.maxMean, 0)} dB`, 'SPL médio máximo'], [`${sim.headroom >= 0 ? '+' : ''}${fmt(sim.headroom)} dB`, 'folga até a pot. máx']] as [string, string][])
      : ([[`${fmt(sim.tap, sim.tap < 3 ? 2 : 0)} W`, 'tap por caixa (100 V)'], [`${sim.amp} W`, 'amplificador mínimo']] as [string, string][])),
  ];

  const tilt = (s: Placement) => (s.down ? '−90' : fmt((Math.asin(((s.tz ?? 0) - s.z) / Math.hypot((s.tx ?? s.x) - s.x, (s.ty ?? s.y) - s.y, (s.tz ?? 0) - s.z)) * 180) / Math.PI, 0));
  const head = ['Caixa', 'X (m)', 'Y (m)', 'Altura (m)', ...(PA ? [...(product.kind === 'la' ? ['Elem.'] : []), 'Inclin. (°)', 'Atraso (ms)'] : ['Tap (W)'])];
  const rows = list.map((s) => [
    s.nm, fmt(s.x, 2), fmt(s.y, 2), fmt(s.z, 2),
    ...(PA ? [...(product.kind === 'la' ? [String(s.n)] : []), tilt(s), fmt(s.delay ?? 0)] : [fmt(sim.tap, sim.tap < 3 ? 2 : 0)]),
  ]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText([head, ...rows].map((r) => r.join('\t')).join('\n'));
      setCopied('Copiado.');
    } catch {
      setCopied('Não foi possível copiar neste navegador.');
    }
  };

  const kinds = (Object.keys(KIND_LABEL) as SpeakerKind[]).filter((k) => catalog.some((p) => p.kind === k));

  return (
    <div className="band">
      <h1>Projeto de sonorização</h1>
      <p className="sub">Informe o ambiente e o uso. O app calcula quantas caixas usar, onde fixá-las e o nível sonoro (SPL) em cada ponto da área de audição. Arraste uma caixa na planta para ajustar à mão.</p>

      <div className="grid">
        <form className="pan ctl" autoComplete="off" onSubmit={(e) => e.preventDefault()}>
          <section>
            <h2>Ambiente</h2>
            <label>Tipo de uso
              <select id="uso" value={uso} onChange={(e) => applyPreset(e.target.value)}>
                {Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
              </select>
            </label>
            <div className="row3">
              <label>Largura (m)<input id="W" type="number" step="0.1" min="2" max="150" value={f.W} onChange={field('W')} /></label>
              <label>Comprim. (m)<input id="L" type="number" step="0.1" min="2" max="150" value={f.L} onChange={field('L')} /></label>
              <label>Pé-direito (m)<input id="H" type="number" step="0.1" min="2.2" max="30" value={f.H} onChange={field('H')} /></label>
            </div>
            <div className="row2">
              <label>Público
                <select id="ear" value={f.ear} onChange={field('ear')}>
                  <option value="1.2">Sentado (1,2 m)</option>
                  <option value="1.6">Em pé (1,6 m)</option>
                </select>
              </label>
              <label>Meta de SPL (dB)<input id="tgt" type="number" step="1" min="40" max="120" value={f.target} onChange={field('target')} /></label>
            </div>
          </section>
          <section>
            <h2>Caixa acústica</h2>
            <label>Produto do catálogo
              <select id="mod" value={product.id} onChange={(e) => { setProductId(e.target.value); setF({ ...f, elements: '' }); reset(); }}>
                {kinds.map((k) => (
                  <optgroup key={k} label={KIND_LABEL[k]}>
                    {catalog.filter((p) => p.kind === k).map((p) => <option key={p.id} value={p.id}>{p.marca} · {p.modelo}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <p className="spec">
              {product.sens} dB (1 W/1 m) · {product.pmax} W · {product.ah}°{product.kind !== 'teto' && product.kind !== 'parede' ? ` × ${product.av}°` : ''}
              {product.kind === 'la' ? ` · elemento de ${fmt((product.eh ?? 0.25) * 100, 0)} cm` : ''}
            </p>
            {product.kind === 'la' && (
              <label>Elementos por array<input id="nel" type="number" step="1" min="2" max="24" placeholder="auto" value={f.elements} onChange={field('elements')} /></label>
            )}
            {!PA && (
              <label>Critério de cobertura
                <select id="ovl" value={overlap} onChange={(e) => { setOverlap(+e.target.value as Overlap); reset(); }}>
                  <option value={2}>Borda a borda (econômico)</option>
                  <option value={1.4142}>Sobreposição mínima (padrão)</option>
                  <option value={1}>Centro a centro (máxima uniformidade)</option>
                </select>
              </label>
            )}
          </section>
          <div className="acts"><button type="button" onClick={reset}>Refazer projeto automático</button></div>
          <p className="hint">{manual ? 'Posições ajustadas à mão. O cálculo de SPL acompanha. Use o botão para voltar ao automático.' : MODE_HINT[product.kind]}</p>
        </form>

        <div className="out">
          <div className="stats">{stats.map(([v, t]) => <div key={t}><b>{v}</b><span>{t}</span></div>)}</div>
          <div className="pan" style={{ padding: 8 }}>
            <PlanCanvas design={design} list={list} sim={sim} onMove={moveSpeaker} />
          </div>
          <div className="legend">
            {BANDS.map((b) => <span key={b.t}><i style={{ background: b.c }} />{b.t}</span>)}
            <span>{product.kind === 'teto' ? 'Círculo tracejado: cobertura a −6 dB na altura do ouvido' : 'Linhas tracejadas: abertura horizontal de cada caixa'}</span>
          </div>
          {warn.length > 0 && <div className="warn">{warn.map((t) => <p key={t} style={{ margin: '4px 0' }}>{t}</p>)}</div>}
        </div>
      </div>

      <div className="lower">
        <div className="pan">
          <h2 className="h2">Lista de caixas</h2>
          <div className="scroll">
            <table>
              <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <div className="acts"><button type="button" className="sec" onClick={copy}>Copiar lista</button><span className="hint" aria-live="polite">{copied}</span></div>
        </div>
        <div className="pan">
          <h2 className="h2">Suposições desta versão</h2>
          <ul>
            <li>Ambiente retangular. Foto panorâmica e plantas em L ficam para as próximas etapas.</li>
            <li>Cálculo só do campo direto, sem reverberação. Em salas muito reflexivas o nível real fica 2 a 6 dB acima.</li>
            <li>Diretividade simplificada: −6 dB na borda da abertura nominal (horizontal e vertical), cai mais fora dela.</li>
            <li>Point source e line array: palco na parede de cima da planta. Caixas principais a 0,6 m da frente, miradas a 60% da profundidade.</li>
            <li>Line array: campo próximo cilíndrico até a distância de transição em 1 kHz, depois esférico. A curvatura do array é tida como ajustada para cobrir a plateia.</li>
            <li>Som ambiente em linha de 100 V, taps de 0,75 a 100 W, amplificador com 20% de folga.</li>
            <li>Catálogo de exemplo, com valores típicos e preços fictícios. O cadastro real vem na etapa 2.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
