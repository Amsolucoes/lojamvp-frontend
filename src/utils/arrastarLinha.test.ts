import { describe, expect, it } from 'vitest';
import { decidirAberto, ehArrasteHorizontal, LARGURA_ACAO, posicaoDoArraste } from './arrastarLinha';

describe('ehArrasteHorizontal', () => {
  it('só conta quando andou o bastante e mais para o lado do que para cima/baixo', () => {
    expect(ehArrasteHorizontal(-30, 4)).toBe(true);
    expect(ehArrasteHorizontal(30, 4)).toBe(true);
    expect(ehArrasteHorizontal(-5, 0)).toBe(false);   // pouco
    expect(ehArrasteHorizontal(-20, 30)).toBe(false); // rolando a lista
  });
});

describe('posicaoDoArraste', () => {
  it('começa fechada em 0 e acompanha o dedo para a esquerda', () => {
    expect(posicaoDoArraste(-30, false)).toBe(-30);
    expect(posicaoDoArraste(0, false)).toBe(0);
  });
  it('não passa para a direita da posição fechada', () => {
    expect(posicaoDoArraste(40, false)).toBe(0);
  });
  it('não abre muito além do botão (deixa uma folguinha elástica)', () => {
    expect(posicaoDoArraste(-400, false)).toBe(-(LARGURA_ACAO + 16));
  });
  it('já aberta, parte da posição aberta; arrastar para a direita fecha', () => {
    expect(posicaoDoArraste(0, true)).toBe(-LARGURA_ACAO);
    expect(posicaoDoArraste(50, true)).toBe(-LARGURA_ACAO + 50);
    expect(posicaoDoArraste(200, true)).toBe(0);
  });
});

describe('decidirAberto', () => {
  it('abre se passou da metade do botão, senão fecha', () => {
    expect(decidirAberto(-LARGURA_ACAO)).toBe(true);
    expect(decidirAberto(-LARGURA_ACAO / 2 - 1)).toBe(true);
    expect(decidirAberto(-LARGURA_ACAO / 2 + 1)).toBe(false);
    expect(decidirAberto(0)).toBe(false);
  });
});
