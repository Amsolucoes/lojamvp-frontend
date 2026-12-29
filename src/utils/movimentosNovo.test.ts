import { describe, expect, it } from 'vitest';
import {
  agruparPorDia, deLinhaPagar, deLinhaReceber, diasDeAtraso, filtrarMovimentos, rotuloDia, situacaoDe, totaisMovimentos,
  valorComSinal, type Movimento,
} from './movimentosNovo';

const linha = (o: Record<string, unknown> = {}) => ({
  id: '1', descricao: 'Luz', categoriaNome: 'Casa', valor: 100, vencimento: '2026-12-10T00:00:00', status: 'pendente',
  pagoEm: null, numeroParcela: null, totalParcelas: null, origem: 'avulso', ...o,
}) as Parameters<typeof deLinhaPagar>[0];

const mov = (o: Partial<Movimento> = {}): Movimento => ({
  id: 'x', tipo: 'despesa', descricao: 'Luz', observacao: null, categoria: 'Casa', valor: 100, data: '2026-12-10',
  pago: false, parcela: null, origem: 'avulso', idOriginal: 'x', modo: 'avulsa', contaBancariaId: null, categoriaId: null, formaPagamento: null, ...o,
});
const HOJE = '2026-12-15';

describe('conversão das linhas da API', () => {
  it('despesa pendente usa o vencimento; receita paga usa o dia do pagamento', () => {
    expect(deLinhaPagar(linha())).toMatchObject({ tipo: 'despesa', data: '2026-12-10', pago: false, parcela: null, observacao: null });
    const r = deLinhaReceber(linha({ status: 'pago', pagoEm: '2026-12-12T09:00:00', numeroParcela: 2, totalParcelas: 6, observacao: 'pix' }));
    expect(r).toMatchObject({ tipo: 'receita', data: '2026-12-12', pago: true, parcela: '2/6', observacao: 'pix' });
  });
  it('guarda o id do servidor, o modo, a conta e a categoria para editar e dar baixa', () => {
    const m = deLinhaPagar(linha({ id: 'abc', modo: 'parcelada', contaBancariaId: 'c1', categoriaId: 'k1', formaPagamento: 'pix' }));
    expect(m).toMatchObject({ id: 'despesa-abc', idOriginal: 'abc', modo: 'parcelada', contaBancariaId: 'c1', categoriaId: 'k1', formaPagamento: 'pix' });
    expect(deLinhaReceber(linha())).toMatchObject({ modo: 'avulsa', contaBancariaId: null, categoriaId: null, formaPagamento: null });
  });
  it('pago sem data de pagamento cai no vencimento', () => {
    expect(deLinhaPagar(linha({ status: 'pago' })).data).toBe('2026-12-10');
  });
});

describe('situação e sinal', () => {
  it('classifica pago, atrasado, hoje e a vencer', () => {
    expect(situacaoDe(mov({ pago: true }), HOJE)).toBe('pago');
    expect(situacaoDe(mov({ data: '2026-12-14' }), HOJE)).toBe('atrasado');
    expect(situacaoDe(mov({ data: HOJE }), HOJE)).toBe('hoje');
    expect(situacaoDe(mov({ data: '2026-12-20' }), HOJE)).toBe('a_vencer');
  });
  it('receita é positiva e despesa negativa', () => {
    expect(valorComSinal(mov({ tipo: 'receita' }))).toBe(100);
    expect(valorComSinal(mov())).toBe(-100);
  });
  it('conta os dias de atraso', () => {
    expect(diasDeAtraso(mov({ data: '2026-12-10' }), HOJE)).toBe(5);
    expect(diasDeAtraso(mov({ data: '2026-12-20' }), HOJE)).toBe(0);
  });
});

describe('filtros', () => {
  const lista = [
    mov({ id: 'a', data: '2026-12-01', pago: true, descricao: 'Mercado' }),
    mov({ id: 'b', data: '2026-12-10', descricao: 'Internet', observacao: 'plano fibra' }),
    mov({ id: 'c', data: HOJE, tipo: 'receita', descricao: 'Venda', categoria: null }),
    mov({ id: 'd', data: '2026-12-25', descricao: 'Aluguel' }),
  ];
  const ids = (f: Partial<Parameters<typeof filtrarMovimentos>[1]>) =>
    filtrarMovimentos(lista, { tipo: 'todas', situacao: 'tudo', busca: '', ...f }, HOJE).map(m => m.id).join('');
  it('por tipo', () => {
    expect(ids({})).toBe('abcd');
    expect(ids({ tipo: 'despesas' })).toBe('abd');
    expect(ids({ tipo: 'receitas' })).toBe('c');
  });
  it('por situação', () => {
    expect(ids({ situacao: 'pendentes' })).toBe('bcd');
    expect(ids({ situacao: 'realizadas' })).toBe('a');
    expect(ids({ situacao: 'a_vencer' })).toBe('cd');
    expect(ids({ situacao: 'atrasadas' })).toBe('b');
  });
  it('busca em descrição, observação e categoria, sem diferenciar maiúsculas', () => {
    expect(ids({ busca: ' MERCADO ' })).toBe('a');
    expect(ids({ busca: 'fibra' })).toBe('b');
    expect(ids({ busca: 'casa' })).toBe('abd');
  });
});

describe('totais e agrupamento', () => {
  it('soma entradas, saídas e saldo', () => {
    expect(totaisMovimentos([mov(), mov({ valor: 40 }), mov({ tipo: 'receita', valor: 300 })])).toEqual({ entradas: 300, saidas: 140, saldo: 160 });
    expect(totaisMovimentos([])).toEqual({ entradas: 0, saidas: 0, saldo: 0 });
  });
  it('agrupa por dia, do mais novo para o mais antigo, com o saldo de cada dia', () => {
    const g = agruparPorDia([mov({ id: '1', data: '2026-12-01' }), mov({ id: '2', data: '2026-12-05', tipo: 'receita', valor: 30 }), mov({ id: '3', data: '2026-12-05', valor: 10 })]);
    expect(g.map(x => x.data)).toEqual(['2026-12-05', '2026-12-01']);
    expect(g[0].saldo).toBe(20);
    expect(g[0].itens).toHaveLength(2);
  });
  it('escreve o dia por extenso', () => {
    expect(rotuloDia('2026-12-29')).toBe('terça-feira, 29 de dez');
  });
});
