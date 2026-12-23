import { describe, expect, it } from 'vitest';
import { sufixoUnidade } from './unidade';

describe('sufixoUnidade', () => {
  it('usa "un." como padrão e para tipos sem sufixo próprio', () => {
    expect(sufixoUnidade('unidade', 3)).toBe('un.');
    expect(sufixoUnidade('fracionado', 2)).toBe('un.');
    expect(sufixoUnidade(undefined, 1)).toBe('un.');
    expect(sufixoUnidade(null, 1)).toBe('un.');
  });

  it('usa par/pares e kit/kits conforme a quantidade', () => {
    expect(sufixoUnidade('par', 1)).toBe('par');
    expect(sufixoUnidade('par', 2)).toBe('pares');
    expect(sufixoUnidade('kit', 1)).toBe('kit');
    expect(sufixoUnidade('kit', 0)).toBe('kits');
    expect(sufixoUnidade('kit', 5)).toBe('kits');
  });
});
