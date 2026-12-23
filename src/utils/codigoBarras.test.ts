import { describe, expect, it } from 'vitest';
import { TEXTO_GERAR_CODIGO, dicaDoBotaoGerar } from './codigoBarras';

describe('dicaDoBotaoGerar', () => {
  it('sem código: explica o que o Gerar faz', () => {
    expect(dicaDoBotaoGerar(false)).toBe(TEXTO_GERAR_CODIGO);
    expect(dicaDoBotaoGerar(false)).toMatch(/código interno da loja/);
  });
  it('com código: avisa que precisa apagar o atual e mantém a explicação', () => {
    const dica = dicaDoBotaoGerar(true);
    expect(dica).toMatch(/^Apague o código atual para gerar outro\./);
    expect(dica).toContain(TEXTO_GERAR_CODIGO);
  });
});
