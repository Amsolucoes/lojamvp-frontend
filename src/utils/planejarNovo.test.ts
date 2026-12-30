import { describe, expect, it } from 'vitest';
import {
  categoriasComLimite, categoriasSemLimite, itensParaSalvar, mesAnoDaMeta, percentual, progressoMeta, receitasComMeta, receitasSemMeta,
  resumoDespesas, resumoReceitas, type LinhaCategoriaPlano, type LinhaReceitaPlano,
} from './planejarNovo';

const cat = (id: string, o: Partial<LinhaCategoriaPlano> = {}): LinhaCategoriaPlano => ({ categoriaId: id, nome: id, icone: '🛒', ativo: true, valor: 100, gastoAvulso: 0, gastoCartao: 0, gasto: 0, ...o });
const rec = (id: string, o: Partial<LinhaReceitaPlano> = {}): LinhaReceitaPlano => ({ categoriaId: id, nome: id, icone: '💰', ativo: true, valor: 100, recebido: 0, aReceber: 0, total: 0, ...o });

describe('percentual', () => {
  it('calcula e aceita passar de 100; sem total é zero', () => {
    expect(percentual(50, 200)).toBe(25);
    expect(percentual(150, 100)).toBe(150);
    expect(percentual(10, 0)).toBe(0);
  });
});

describe('despesas', () => {
  const plano = { categorias: [cat('a', { gasto: 40 }), cat('b', { gasto: 120 }), cat('c', { gasto: 30, ativo: false }), cat('d', { valor: 0, gasto: 5 }), cat('e', { gasto: 40, valor: 100 })] };
  it('com limite: só ativas e com valor, da mais perto de estourar para a mais folgada', () => {
    expect(categoriasComLimite(plano).map(c => c.categoriaId)).toEqual(['b', 'a', 'e']);
  });
  it('sem limite: desligadas ou valor zero, as que mais gastaram primeiro', () => {
    expect(categoriasSemLimite(plano).map(c => c.categoriaId)).toEqual(['c', 'd']);
  });
  it('resumo: planejado, gasto e quanto resta', () => {
    expect(resumoDespesas(plano)).toEqual({ planejado: 300, gasto: 200, resta: 100, percentual: 67 });
    expect(resumoDespesas({ categorias: [] })).toEqual({ planejado: 0, gasto: 0, resta: 0, percentual: 0 });
  });
  it('desempata por gasto e por nome', () => {
    const p = { categorias: [cat('z', { ativo: false, nome: 'Zeta' }), cat('y', { ativo: false, nome: 'Alfa' })] };
    expect(categoriasSemLimite(p).map(c => c.nome)).toEqual(['Alfa', 'Zeta']);
    const q = { categorias: [cat('m', { gasto: 10 }), cat('n', { gasto: 10, valor: 100 })] };
    expect(categoriasComLimite(q)).toHaveLength(2);
  });
});

describe('receitas', () => {
  const plano = { categoriasReceita: [rec('a', { recebido: 100, total: 100 }), rec('b', { recebido: 20, total: 50 }), rec('c', { ativo: false, total: 70 }), rec('d', { ativo: false, total: 70, nome: 'A' })] };
  it('separa com e sem meta', () => {
    expect(receitasComMeta(plano).map(c => c.categoriaId)).toEqual(['a', 'b']);
    expect(receitasSemMeta(plano).map(c => c.categoriaId)).toEqual(['d', 'c']);
  });
  it('resumo: planejado, recebido e o que falta', () => {
    expect(resumoReceitas(plano)).toEqual({ planejado: 200, recebido: 120, falta: 80, percentual: 60 });
    expect(resumoReceitas({ categoriasReceita: [rec('x', { recebido: 300 })] }).falta).toBe(0);
  });
});

describe('itensParaSalvar', () => {
  it('manda tudo e muda só a categoria escolhida do tipo certo', () => {
    const plano = { categorias: [cat('a'), cat('b')], categoriasReceita: [rec('a'), rec('c')] };
    const itens = itensParaSalvar(plano, { tipo: 'pagar', categoriaId: 'a', ativo: false, valor: 55 });
    expect(itens).toHaveLength(4);
    expect(itens.find(i => i.categoriaId === 'a' && i.tipo === 'pagar')).toEqual({ categoriaId: 'a', tipo: 'pagar', ativo: false, valor: 55 });
    expect(itens.find(i => i.categoriaId === 'a' && i.tipo === 'receber')).toMatchObject({ ativo: true, valor: 100 });
    expect(itens.find(i => i.categoriaId === 'b')).toMatchObject({ ativo: true, valor: 100 });
  });
});

describe('metas', () => {
  it('progresso limitado a 100 e quanto falta', () => {
    expect(progressoMeta({ valorAlvo: 1000, valorGuardado: 250 })).toEqual({ percentual: 25, falta: 750, concluida: false });
    expect(progressoMeta({ valorAlvo: 1000, valorGuardado: 1200 })).toEqual({ percentual: 100, falta: 0, concluida: true });
    expect(progressoMeta({ valorAlvo: 0, valorGuardado: 0 }).concluida).toBe(false);
  });
  it('mês e ano da data alvo', () => {
    expect(mesAnoDaMeta('2027-03-01T00:00:00')).toBe('mar/2027');
    expect(mesAnoDaMeta(null)).toBeNull();
    expect(mesAnoDaMeta('2027-13-01')).toBeNull();
  });
});

import { diaEMes, dividirGasto, estadoDoLimite, itemRealizado, medidasDaBarra, ondeDoItem, ordenarItens, type ItemDetalhe } from './planejarNovo';
const it1 = (o: Partial<ItemDetalhe> = {}): ItemDetalhe => ({ origem: 'avulso', descricao: 'Luz', valor: 100, data: '2026-12-10T00:00:00', status: 'pendente', ...o });

describe('detalhe por categoria', () => {
  it('realizado: pago, ou compra do cartão até hoje', () => {
    expect(itemRealizado(it1({ status: 'pago' }), '2026-12-15')).toBe(true);
    expect(itemRealizado(it1(), '2026-12-15')).toBe(false);
    expect(itemRealizado(it1({ status: 'cartao' }), '2026-12-10')).toBe(true);
    expect(itemRealizado(it1({ status: 'cartao', data: '2026-12-20T00:00:00' }), '2026-12-15')).toBe(false);
  });
  it('divide o gasto em realizado e previsto', () => {
    expect(dividirGasto([it1({ status: 'pago', valor: 50 }), it1({ valor: 30 }), it1({ status: 'cartao', valor: 20 })], '2026-12-15')).toEqual({ real: 70, prev: 30, total: 100 });
    expect(dividirGasto([], '2026-12-15')).toEqual({ real: 0, prev: 0, total: 0 });
  });
  it('estado do limite', () => {
    expect(estadoDoLimite(101, 100)).toBe('es');
    expect(estadoDoLimite(80, 100)).toBe('at');
    expect(estadoDoLimite(79, 100)).toBe('ok');
    expect(estadoDoLimite(100, 100)).toBe('at');
  });
  it('medidas da barra, com marca do limite só quando passou', () => {
    expect(medidasDaBarra(25, 25, 100)).toEqual({ real: 25, prev: 25, marca: null });
    expect(medidasDaBarra(100, 50, 100)).toEqual({ real: (100 / 150) * 100, prev: (50 / 150) * 100, marca: (100 / 150) * 100 });
    expect(medidasDaBarra(100, 50, 100, true).marca).toBeNull();
    expect(medidasDaBarra(0, 0, 0)).toEqual({ real: 0, prev: 0, marca: null });
  });
  it('dia e mês do lançamento', () => {
    expect(diaEMes('2026-12-28T00:00:00')).toEqual({ dia: 28, mes: 'dez' });
    expect(diaEMes('2026-13-01')).toEqual({ dia: 1, mes: '' });
  });
  it('ordena do mais novo ao mais antigo', () => {
    expect(ordenarItens([it1({ descricao: 'a', data: '2026-12-01' }), it1({ descricao: 'b', data: '2026-12-09' }), it1({ descricao: 'c', data: '2026-12-09' })]).map(x => x.descricao)).toEqual(['b', 'c', 'a']);
  });
  it('de onde saiu', () => {
    expect(ondeDoItem({ origem: 'avulso', contaNome: 'Santander' })).toBe('Santander');
    expect(ondeDoItem({ origem: 'avulso' })).toBe('Sem conta');
    expect(ondeDoItem({ origem: 'cartao_item', cartaoNome: 'Nubank' })).toBe('💳 Nubank');
    expect(ondeDoItem({ origem: 'cartao_item' })).toBe('💳 Cartão');
  });
});


import { itemAbrivel, mesesDaFaturaDaCompra } from './planejarNovo';
describe('abrir um lançamento da categoria', () => {
  it('só contas avulsas e compras de cartão com id são abríveis', () => {
    expect(itemAbrivel({ origem: 'avulso', id: 'a' })).toBe(true);
    expect(itemAbrivel({ origem: 'cartao_item', id: 'b' })).toBe(true);
    expect(itemAbrivel({ origem: 'cartao_parcela', id: 'c' })).toBe(false);
    expect(itemAbrivel({ origem: 'cartao_fatura', id: 'd' })).toBe(false);
    expect(itemAbrivel({ origem: 'avulso', id: null })).toBe(false);
  });
  it('a compra pode estar na fatura do próprio mês ou na do seguinte (virando o ano)', () => {
    expect(mesesDaFaturaDaCompra('2026-11-28T00:00:00')).toEqual([{ ano: 2026, mes: 11 }, { ano: 2026, mes: 12 }]);
    expect(mesesDaFaturaDaCompra('2026-12-20')).toEqual([{ ano: 2026, mes: 12 }, { ano: 2027, mes: 1 }]);
  });
});
