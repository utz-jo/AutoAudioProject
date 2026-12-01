/** Tipo de montagem/sistema da caixa. */
export type SpeakerKind = 'teto' | 'parede' | 'ps' | 'la';

/** Dados acústicos de um produto, usados pela simulação. */
export interface Acoustics {
  kind: SpeakerKind;
  /** Sensibilidade em dB SPL a 1 W / 1 m (por elemento, no line array). */
  sens: number;
  /** Potência máxima suportada em W (por caixa ou elemento). */
  pmax: number;
  /** Abertura horizontal nominal em graus (−6 dB). */
  ah: number;
  /** Abertura vertical nominal em graus (−6 dB). */
  av: number;
  /** Altura de um elemento de line array, em metros. */
  eh?: number;
}

export interface Room {
  /** Largura (eixo X), m. */
  W: number;
  /** Comprimento/profundidade (eixo Y), m. Em PA o palco fica em y = 0. */
  L: number;
  /** Pé-direito, m. */
  H: number;
  /** Altura do ouvido do público, m. */
  ear: number;
}

/** Critério de cobertura para teto/parede: fator sobre o raio de cobertura. */
export type Overlap = 2 | 1.4142 | 1;

export interface DesignInput {
  room: Room;
  speaker: Acoustics;
  /** Meta de SPL médio na plateia, dB. */
  target: number;
  overlap: Overlap;
  /** Elementos por array (0 = automático). */
  elements?: number;
}

export interface Placement {
  nm: string;
  x: number;
  y: number;
  z: number;
  /** Caixa de teto: aponta direto para baixo. */
  down?: boolean;
  /** Ponto para onde a caixa está mirada. */
  tx?: number;
  ty?: number;
  tz?: number;
  /** Elementos (line array). */
  n?: number;
  /** Ganho relativo em dB (ex.: delays mais baixos que as principais). */
  gain?: number;
  /** Atraso em ms (torres de delay). */
  delay?: number;
}

export interface Simulation {
  /** Pontos da grade: x, y, SPL em dB já com a potência aplicada. */
  pts: [number, number, number][];
  step: number;
  /** Faixa a partir da frente excluída das estatísticas (palco/área técnica). */
  stageDepth: number;
  mean: number;
  min: number;
  max: number;
  /** Fração da área da plateia a ±3 dB da média. */
  uniformity: number;
  /** Potência por caixa necessária para a meta, W. */
  need: number;
  /** Potência usada no mapa (limitada a pmax), W. */
  power: number;
  /** Tap da linha de 100 V escolhido (som ambiente). */
  tap: number;
  /** Quantidade de caixas (elementos, no line array). */
  boxes: number;
  /** Amplificador mínimo para linha de 100 V, W. */
  amp: number;
  /** Folga até a potência máxima, dB. */
  headroom: number;
  /** SPL médio com todas as caixas na potência máxima, dB. */
  maxMean: number;
}
