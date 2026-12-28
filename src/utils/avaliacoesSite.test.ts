import { describe, expect, it } from 'vitest';
import { estrelasDaNota, mesAno, rotuloMedia, rotuloTotal } from './avaliacoesSite';

describe('rotuloMedia', () => {
  it('uma casa decimal com vírgula', () => {
    expect(rotuloMedia(4.8)).toBe('4,8');
    expect(rotuloMedia(5)).toBe('5,0');
    expect(rotuloMedia(3.25)).toMatch(/^3,[23]$/);
  });
});

describe('rotuloTotal', () => {
  it('singular e plural', () => {
    expect(rotuloTotal(1)).toBe('1 avaliação');
    expect(rotuloTotal(12)).toBe('12 avaliações');
  });
});

describe('estrelasDaNota', () => {
  it('arredonda e limita', () => {
    expect(estrelasDaNota(4.6)).toBe('★★★★★');
    expect(estrelasDaNota(4.4)).toBe('★★★★☆');
    expect(estrelasDaNota(0)).toBe('☆☆☆☆☆');
    expect(estrelasDaNota(9)).toBe('★★★★★');
  });
});

describe('mesAno', () => {
  it('mês abreviado sem ponto e ano', () => {
    expect(mesAno('2026-12-15T12:00:00')).toBe('dez/2026');
    expect(mesAno('2026-09-03T12:00:00')).toBe('set/2026');
  });
});
