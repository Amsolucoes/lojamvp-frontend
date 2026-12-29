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
