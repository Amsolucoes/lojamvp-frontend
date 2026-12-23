import { describe, expect, it } from 'vitest';
import { barraEstaPresa } from './barraPresa';

describe('barraEstaPresa', () => {
  it('marcador visível: a barra ainda está no lugar de origem', () => {
    expect(barraEstaPresa({ isIntersecting: true, boundingClientRect: { top: 300 }, rootBounds: { top: 0 } })).toBe(false);
  });

  it('marcador saiu pelo topo: a barra está presa', () => {
    expect(barraEstaPresa({ isIntersecting: false, boundingClientRect: { top: -40 }, rootBounds: { top: 0 } })).toBe(true);
  });

  it('marcador ainda abaixo da dobra (tela baixa, nada rolado): não está presa', () => {
    expect(barraEstaPresa({ isIntersecting: false, boundingClientRect: { top: 900 }, rootBounds: { top: 0 } })).toBe(false);
  });

  it('compara com o topo da área visível quando ele não é zero', () => {
    expect(barraEstaPresa({ isIntersecting: false, boundingClientRect: { top: 50 }, rootBounds: { top: 70 } })).toBe(true);
    expect(barraEstaPresa({ isIntersecting: false, boundingClientRect: { top: 80 }, rootBounds: { top: 70 } })).toBe(false);
  });

  it('sem área de referência usa o topo da janela (0)', () => {
    expect(barraEstaPresa({ isIntersecting: false, boundingClientRect: { top: -1 }, rootBounds: null })).toBe(true);
    expect(barraEstaPresa({ isIntersecting: false, boundingClientRect: { top: 5 }, rootBounds: null })).toBe(false);
  });
});
