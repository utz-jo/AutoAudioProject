import type { Acoustics, SpeakerKind } from '../engine/types';

/** Produto do catálogo. Os campos acústicos alimentam a simulação. */
export interface Product extends Acoustics {
  id: string;
  marca: string;
  modelo: string;
  /** Preço unitário em R$ (por caixa ou por elemento de line array). */
  preco: number;
  unidade: 'caixa' | 'elemento';
}

/** Origem do catálogo. Hoje um arquivo estático; na etapa 2, o banco na nuvem. */
export interface CatalogSource {
  list(): Promise<Product[]>;
}

export const KIND_LABEL: Record<SpeakerKind, string> = {
  teto: 'Som ambiente · teto (linha 100 V)',
  parede: 'Som ambiente · parede (linha 100 V)',
  ps: 'Point source (PA)',
  la: 'Line array (por elemento)',
};

const KINDS = new Set<SpeakerKind>(['teto', 'parede', 'ps', 'la']);

/** Valida e normaliza um item vindo de fora (arquivo, planilha ou banco). */
export function parseProduct(raw: unknown): Product | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const num = (k: string) => (typeof o[k] === 'number' && Number.isFinite(o[k]) ? (o[k] as number) : NaN);
  const kind = o.kind as SpeakerKind;
  const p: Product = {
    id: String(o.id ?? ''), marca: String(o.marca ?? ''), modelo: String(o.modelo ?? ''),
    kind, sens: num('sens'), pmax: num('pmax'), ah: num('ah'), av: num('av'),
    preco: num('preco'), unidade: o.unidade === 'elemento' ? 'elemento' : 'caixa',
  };
  if (kind === 'la') p.eh = Number.isFinite(num('eh')) ? num('eh') : 0.25;
  const ok = p.id && p.modelo && KINDS.has(kind) && [p.sens, p.pmax, p.ah, p.av, p.preco].every(Number.isFinite) && p.pmax > 0;
  return ok ? p : null;
}

export class StaticCatalog implements CatalogSource {
  constructor(private url = `${import.meta.env.BASE_URL}catalog.json`) {}
  async list(): Promise<Product[]> {
    const res = await fetch(this.url);
    if (!res.ok) throw new Error(`Catálogo indisponível (${res.status})`);
    const data = (await res.json()) as { produtos?: unknown[] };
    return (data.produtos ?? []).map(parseProduct).filter((p): p is Product => p !== null);
  }
}
