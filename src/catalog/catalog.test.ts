import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseProduct } from './catalog';

describe('catálogo', () => {
  it('aceita todos os produtos do catálogo de exemplo', () => {
    const data = JSON.parse(readFileSync(new URL('../../public/catalog.json', import.meta.url), 'utf8'));
    const parsed = data.produtos.map(parseProduct);
    expect(parsed.every(Boolean)).toBe(true);
    expect(new Set(parsed.map((p: { kind: string }) => p.kind))).toEqual(new Set(['teto', 'parede', 'ps', 'la']));
  });

  it('rejeita itens sem dados acústicos', () => {
    expect(parseProduct({ id: 'x', modelo: 'Sem sensibilidade', kind: 'teto', pmax: 30, ah: 90, av: 90, preco: 1 })).toBeNull();
    expect(parseProduct({ id: 'x', modelo: 'Tipo inválido', kind: 'sub', sens: 90, pmax: 30, ah: 90, av: 90, preco: 1 })).toBeNull();
  });
});
