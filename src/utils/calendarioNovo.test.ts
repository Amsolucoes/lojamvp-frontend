import { describe, expect, it } from 'vitest';
import { diaInicialDoCalendario, movimentosDoDia, pontosDoDia, saldoDoDia, semanasDoMes } from './calendarioNovo';
import type { Movimento } from './movimentosNovo';

const mov = (o: Partial<Movimento> = {}): Movimento => ({
  id: 'x', tipo: 'despesa', descricao: 'Luz', observacao: null, categoria: null, valor: 100, data: '2026-12-10', pago: false, parcela: null,
  origem: 'avulso', idOriginal: '1', modo: 'avulsa', contaBancariaId: null, categoriaId: null, formaPagamento: null, ...o,
});

describe('semanasDoMes', () => {
  it('dezembro de 2026 começa numa terça e tem 5 semanas', () => {
    const s = semanasDoMes(2026, 11);
    expect(s).toHaveLength(5);
    expect(s.every(w => w.length === 7)).toBe(true);
    expect(s[0].slice(0, 2)).toEqual([null, null]);
    expect(s[0][2]).toEqual({ dia: 1, iso: '2026-12-01' });
    expect(s[4][4]).toEqual({ dia: 31, iso: '2026-12-31' });
    expect(s[4].slice(5)).toEqual([null, null]);
  });
  it('fevereiro de 2026 (começa no domingo, 28 dias) tem 4 semanas cheias', () => {
    const s = semanasDoMes(2026, 1);
    expect(s).toHaveLength(4);
    expect(s[0][0]).toEqual({ dia: 1, iso: '2026-02-01' });
    expect(s[3][6]).toEqual({ dia: 28, iso: '2026-02-28' });
  });
});

describe('dia a dia', () => {
  const lista = [mov({ id: 'a' }), mov({ id: 'b', tipo: 'receita', pago: true }), mov({ id: 'c' }), mov({ id: 'd' }), mov({ id: 'e', data: '2026-12-11' })];
  it('até 3 pontinhos, verde entra e vermelho sai', () => {
    expect(pontosDoDia(lista, '2026-12-10')).toEqual([{ tipo: 'saida', realizado: false }, { tipo: 'entrada', realizado: true }, { tipo: 'saida', realizado: false }]);
    expect(pontosDoDia(lista, '2026-12-20')).toEqual([]);
  });
  it('lista e saldo do dia', () => {
    expect(movimentosDoDia(lista, '2026-12-11').map(m => m.id)).toEqual(['e']);
    expect(saldoDoDia([mov({ valor: 30 }), mov({ tipo: 'receita', valor: 50.1 })])).toBe(20.1);
    expect(saldoDoDia([])).toBe(0);
  });
  it('abre em hoje se for o mês mostrado; senão no dia 1', () => {
    expect(diaInicialDoCalendario(2026, 11, '2026-12-29')).toBe('2026-12-29');
    expect(diaInicialDoCalendario(2027, 0, '2026-12-29')).toBe('2027-01-01');
  });
});
