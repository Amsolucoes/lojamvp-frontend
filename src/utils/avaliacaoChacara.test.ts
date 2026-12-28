import { describe, expect, it } from 'vitest';
import { comOcultaNoSite, estadiaJaTerminou, estrelas, linkDeAvaliacao, type AvaliacaoDaEstadia } from './avaliacaoChacara';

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

describe('comOcultaNoSite', () => {
  const av: AvaliacaoDaEstadia = { nota: 5, comentario: 'ótimo', criadoEm: '2026-12-26T10:00:00' };
  const lista: { id: number; avaliacaoChacara: AvaliacaoDaEstadia | null }[] = [{ id: 1, avaliacaoChacara: av }, { id: 2, avaliacaoChacara: av }, { id: 3, avaliacaoChacara: null }];

  it('marca só a reserva pedida e não mexe nas outras nem na lista original', () => {
    const nova = comOcultaNoSite(lista, 2, true);
    expect(nova[1].avaliacaoChacara?.ocultaNoSite).toBe(true);
    expect(nova[0].avaliacaoChacara?.ocultaNoSite).toBeUndefined();
    expect(lista[1].avaliacaoChacara?.ocultaNoSite).toBeUndefined();
  });
  it('volta a mostrar', () => {
    const oculta = comOcultaNoSite(lista, 1, true);
    expect(comOcultaNoSite(oculta, 1, false)[0].avaliacaoChacara?.ocultaNoSite).toBe(false);
  });
  it('reserva sem avaliação ou id inexistente fica igual', () => {
    expect(comOcultaNoSite(lista, 3, true)[2]).toEqual({ id: 3, avaliacaoChacara: null });
    expect(comOcultaNoSite(lista, 99, true)).toEqual(lista);
  });
});
