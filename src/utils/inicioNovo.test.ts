import { describe, expect, it } from 'vitest';
import { andamentoDoMes, atrasosDoMes, blocosDoMes, pendenciaPagarVarias, pendenciaPlanejamento, pendenciasDeDespesaEReceita } from './inicioNovo';
import type { ResumoMensal } from './resumoMes';

const t = (o: object = {}) => ({ totalPago: 0, qtdPago: 0, totalPendente: 0, qtdPendente: 0, totalVencido: 0, qtdVencido: 0, ...o });
const R = (pagar: object = {}, receber: object = {}): ResumoMensal => ({ pagar: t(pagar), receber: t(receber) });

describe('andamentoDoMes', () => {
  it('quanto do movimento já aconteceu', () => {
    expect(andamentoDoMes(R({ totalPago: 70 }, { totalPendente: 30 }))).toEqual({ feito: 70, falta: 30 });
    expect(andamentoDoMes(R({ totalPago: 10, totalVencido: 20 }, { totalPago: 10, totalPendente: 60 }))).toEqual({ feito: 20, falta: 80 });
  });
  it('sem movimento é zero; sem resumo também', () => {
    expect(andamentoDoMes(R())).toEqual({ feito: 0, falta: 100 });
    expect(andamentoDoMes(null)).toEqual({ feito: 0, falta: 100 });
  });
});

describe('atrasosDoMes', () => {
  it('soma as quantidades e separa os valores', () => {
    expect(atrasosDoMes(R({ qtdVencido: 3, totalVencido: 300 }, { qtdVencido: 1, totalVencido: 50 }))).toEqual({ qtd: 4, qtdPagar: 3, qtdReceber: 1, pagar: 300, receber: 50 });
    expect(atrasosDoMes(undefined).qtd).toBe(0);
  });
});

describe('blocosDoMes', () => {
  it('mês corrente: o que falta; mês passado: o que aconteceu', () => {
    const r = R({ totalPago: 10, totalPendente: 20, totalVencido: 5 }, { totalPago: 7, totalPendente: 3 });
    expect(blocosDoMes(r, false)).toEqual({ receber: { rotulo: 'A receber', valor: 3 }, pagar: { rotulo: 'A pagar', valor: 25 } });
    expect(blocosDoMes(r, true)).toEqual({ receber: { rotulo: 'Recebido', valor: 7 }, pagar: { rotulo: 'Pago', valor: 10 } });
    expect(blocosDoMes(null, true).pagar.valor).toBe(0);
  });
});

describe('pendenciasDeDespesaEReceita', () => {
  it('mês corrente: pendentes com quantas atrasadas', () => {
    const [d, r] = pendenciasDeDespesaEReceita(R({ totalPendente: 100, qtdPendente: 2, totalVencido: 50, qtdVencido: 1 }, { totalPendente: 10, qtdPendente: 1 }), false, 'dezembro');
    expect(d).toMatchObject({ titulo: 'Despesas pendentes', valor: 150, qtd: 3, sub: '1 atrasada', tom: 'verm' });
    expect(r).toMatchObject({ titulo: 'Receitas pendentes', valor: 10, qtd: 1, sub: 'nada atrasado', tom: 'verde' });
    expect(pendenciasDeDespesaEReceita(R({ qtdVencido: 2, totalVencido: 1 }), false, 'dezembro')[0].sub).toBe('2 atrasadas');
  });
  it('mês passado: o que foi pago e recebido', () => {
    const [d, r] = pendenciasDeDespesaEReceita(R({ totalPago: 90, qtdPago: 4 }, { totalPago: 20, qtdPago: 2 }), true, 'novembro');
    expect(d).toMatchObject({ titulo: 'Despesas pagas', valor: 90, qtd: 4, sub: 'em novembro' });
    expect(r).toMatchObject({ titulo: 'Receitas recebidas', valor: 20, qtd: 2 });
    expect(pendenciasDeDespesaEReceita(null, true, 'x')[0].valor).toBe(0);
  });
});

describe('cartões de pagar várias e planejamento', () => {
  it('pagar várias soma vencidas e as de hoje', () => {
    expect(pendenciaPagarVarias({ total: 100, qtd: 2 }, { total: 20, qtd: 1 })).toMatchObject({ valor: 120, qtd: 3, sub: 'vencidas ou que vencem hoje' });
    expect(pendenciaPagarVarias({ total: 0, qtd: 0 }, { total: 0, qtd: 0 }).sub).toBe('toque para escolher');
  });
  it('planejamento: categorias que passaram', () => {
    expect(pendenciaPlanejamento(80, 0)).toEqual({ titulo: 'Planejamento', valor: '80%', tom: 'verde', sub: 'do planejado, tudo no limite' });
    expect(pendenciaPlanejamento(120, 1)).toMatchObject({ tom: 'verm', sub: '1 categoria passou do limite' });
    expect(pendenciaPlanejamento(120, 3).sub).toBe('3 categorias passaram do limite');
  });
});
