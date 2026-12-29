import { describe, expect, it } from 'vitest';
import { CHAVE_FINANCEIRO_NOVO, flagDaUrl, gravarFlag, lerFlag } from './financeiroNovo';

function armazem(inicial: Record<string, string> = {}) {
  const dados = { ...inicial };
  return {
    dados,
    getItem: (k: string) => (k in dados ? dados[k] : null),
    setItem: (k: string, v: string) => { dados[k] = v; },
    removeItem: (k: string) => { delete dados[k]; },
  };
}

describe('lerFlag', () => {
  it('vem desligado por padrão', () => {
    expect(lerFlag(armazem())).toBe(false);
  });
  it('só liga com "1"', () => {
    expect(lerFlag(armazem({ [CHAVE_FINANCEIRO_NOVO]: '1' }))).toBe(true);
    expect(lerFlag(armazem({ [CHAVE_FINANCEIRO_NOVO]: '0' }))).toBe(false);
    expect(lerFlag(armazem({ [CHAVE_FINANCEIRO_NOVO]: 'true' }))).toBe(false);
  });
  it('se o armazenamento falhar (modo privado), fica desligado', () => {
    const quebrado = { getItem: () => { throw new Error('bloqueado'); } };
    expect(lerFlag(quebrado)).toBe(false);
  });
});

describe('gravarFlag', () => {
  it('grava 1 ao ligar e remove ao desligar', () => {
    const a = armazem();
    gravarFlag(a, true);
    expect(a.dados[CHAVE_FINANCEIRO_NOVO]).toBe('1');
    gravarFlag(a, false);
    expect(CHAVE_FINANCEIRO_NOVO in a.dados).toBe(false);
  });
  it('não quebra se o armazenamento falhar', () => {
    const quebrado = { setItem: () => { throw new Error('cheio'); }, removeItem: () => { throw new Error('cheio'); } };
    expect(() => gravarFlag(quebrado, true)).not.toThrow();
    expect(() => gravarFlag(quebrado, false)).not.toThrow();
  });
});

describe('flagDaUrl', () => {
  it('lê ?financeiro-novo=1 e =0', () => {
    expect(flagDaUrl('?financeiro-novo=1')).toBe(true);
    expect(flagDaUrl('?x=2&financeiro-novo=0')).toBe(false);
  });
  it('sem o parâmetro ou com outro valor, não decide nada', () => {
    expect(flagDaUrl('')).toBeNull();
    expect(flagDaUrl('?outro=1')).toBeNull();
    expect(flagDaUrl('?financeiro-novo=talvez')).toBeNull();
  });
});
