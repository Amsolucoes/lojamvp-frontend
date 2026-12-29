import { describe, expect, it } from 'vitest';
import { valorNoPasso } from './contagem';

describe('valorNoPasso', () => {
  it('começa em "de" e termina em "para"', () => {
    expect(valorNoPasso(100, 200, 0)).toBe(100);
    expect(valorNoPasso(100, 200, 1)).toBe(200);
  });
  it('anda rápido no começo e devagar no fim (ease-out)', () => {
    const metade = valorNoPasso(0, 100, 0.5);
    expect(metade).toBeGreaterThan(50);
    expect(metade).toBeLessThan(100);
  });
  it('funciona para baixo', () => {
    expect(valorNoPasso(200, 100, 1)).toBe(100);
    expect(valorNoPasso(200, 100, 0.5)).toBeLessThan(150);
  });
  it('limita o progresso entre 0 e 1', () => {
    expect(valorNoPasso(0, 10, -3)).toBe(0);
    expect(valorNoPasso(0, 10, 7)).toBe(10);
  });
});
