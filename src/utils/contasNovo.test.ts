import { describe, expect, it } from 'vitest';
import { diaMes, filtrarMovimentacoes, saldoTotalContas, usoDoChequeEspecial } from './contasNovo';
import type { MovimentacaoConta } from './movimentacoesConta';

const m = (id: string, valor: number): MovimentacaoConta => ({ id, data: '2026-12-10T12:00:00', tipo: valor >= 0 ? 'entrada' : 'saida', valor, descricao: null, transferencia: false });

describe('contasNovo', () => {
  it('soma só as contas ativas', () => {
    expect(saldoTotalContas([{ saldoAtual: 100, ativa: true }, { saldoAtual: -30, ativa: true }, { saldoAtual: 999, ativa: false }])).toBe(70);
    expect(saldoTotalContas([])).toBe(0);
  });
  it('filtra entradas e saídas', () => {
    const l = [m('a', 10), m('b', -5), m('c', 0)];
    expect(filtrarMovimentacoes(l, 'todas')).toHaveLength(3);
    expect(filtrarMovimentacoes(l, 'entradas').map(x => x.id)).toEqual(['a']);
    expect(filtrarMovimentacoes(l, 'saidas').map(x => x.id)).toEqual(['b']);
  });
  it('mostra dia/mês', () => { expect(diaMes('2026-12-09T12:00:00')).toBe('09/12'); });
  it('uso do cheque especial', () => {
    expect(usoDoChequeEspecial(-150, 500)).toBe(150);
    expect(usoDoChequeEspecial(-900, 500)).toBe(500);
    expect(usoDoChequeEspecial(100, 500)).toBe(0);
    expect(usoDoChequeEspecial(-100, 0)).toBe(0);
  });
});
