# Projeto de Sonorização

App web (PWA, instalável no celular) que projeta automaticamente a sonorização de um ambiente: quantas caixas usar, onde fixá-las e o nível sonoro (SPL) em cada ponto da plateia.

Suporta caixas de teto e de parede (som ambiente em linha de 100 V), point source e line array.

## Rodar localmente

```bash
npm install
npm run dev      # servidor de desenvolvimento
npm test         # testes do motor de cálculo e do catálogo
npm run build    # gera a versão de produção em dist/
```

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `src/engine/` | Motor de cálculo, sem dependência de interface: posicionamento automático (`layout.ts`) e simulação de SPL, potência e avisos (`acoustics.ts`). |
| `src/catalog/` | Leitura e validação do catálogo de produtos. Hoje lê `public/catalog.json`; na etapa 2 passa a ler o banco na nuvem pela mesma interface `CatalogSource`. |
| `src/ui/` | Interface React: formulário, planta com mapa de SPL e caixas arrastáveis, lista de caixas. |
| `public/catalog.json` | Catálogo de exemplo (valores típicos, preços fictícios). |

## Modelo acústico (suposições atuais)

- Ambiente retangular; só campo direto, sem reverberação.
- Diretividade: −6 dB na borda da abertura nominal (H e V), limitada a −30 dB.
- Line array: campo próximo cilíndrico (−3 dB/dobro) até a distância de transição em 1 kHz, depois esférico (−6 dB/dobro).
- Point source: torres de delay a cada 20 m acima de 30 m de profundidade, atraso = distância ÷ 343 m/s + 10 ms.

## Etapas

1. **Base PWA** com motor de cálculo testado e catálogo (esta etapa).
2. Catálogo na nuvem com painel de cadastro (login só para a equipe), importação de planilha, três opções de projeto (econômica, equilibrada, premium) e orçamento final.
3. Foto panorâmica 360°: o usuário marca os cantos e o app calcula planta e pé-direito.
4. Detecção automática dos cantos por IA, line array por elemento, exportação em PDF.
