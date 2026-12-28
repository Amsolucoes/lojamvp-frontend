import { describe, expect, it } from 'vitest';
import { estadiaJaTerminou, estrelas, linkDeAvaliacao } from './avaliacaoChacara';

describe('estrelas', () => {
  it('sempre 5 posições', () => {
    expect(estrelas(4)).toBe('★★★★☆');
    expect(estrelas(5)).toBe('★★★★★');
    expect(estrelas(1)).toBe('★☆☆☆☆');
  });
  it('limita fora da faixa e arredonda', () => {
    expect(estrelas(0)).toBe('☆☆☆☆☆');
    expect(estrelas(9)).toBe('★★★★★');
    expect(estrelas(-2)).toBe('☆☆☆☆☆');
    expect(estrelas(3.6)).toBe('★★★★☆');
  });
});

describe('estadiaJaTerminou', () => {
  it('check-out antes de hoje ou hoje já pode ser avaliado', () => {
    expect(estadiaJaTerminou('2026-12-24T00:00:00', '2026-12-25')).toBe(true);
    expect(estadiaJaTerminou('2026-12-25T00:00:00', '2026-12-25')).toBe(true);
  });
  it('check-out no futuro ainda não', () => {
    expect(estadiaJaTerminou('2026-12-26T00:00:00', '2026-12-25')).toBe(false);
  });
});

describe('linkDeAvaliacao', () => {
  it('monta o link público da reserva', () => {
    expect(linkDeAvaliacao('minha-chacara', 42)).toBe('https://app.aldevsoftware.com.br/chacara-site/minha-chacara/avaliar/42');
  });
});
