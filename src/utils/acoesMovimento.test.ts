import { describe, expect, it } from 'vitest';
import { ehEditavel, erroDaEdicao, formDaEdicao, motivoNaoEditavel, montarEdicao, temSerie, urlDeBaixa, urlDeExclusao } from './acoesMovimento';
import type { Movimento } from './movimentosNovo';

const mov = (o: Partial<Movimento> = {}): Movimento => ({
  id: 'despesa-1', tipo: 'despesa', descricao: 'Luz', observacao: null, categoria: 'Casa', valor: 100, data: '2026-12-10', pago: false, parcela: null,
  origem: 'avulso', idOriginal: '1', modo: 'avulsa', contaBancariaId: 'c1', categoriaId: 'k1', formaPagamento: 'pix', ...o,
});

describe('quem pode ser alterado aqui', () => {
  it('só os lançados à mão', () => {
    expect(ehEditavel(mov())).toBe(true);
    expect(ehEditavel(mov({ origem: 'cartao_fatura' }))).toBe(false);
    expect(ehEditavel(mov({ origem: 'plano' }))).toBe(false);
  });
  it('explica por que não', () => {
    expect(motivoNaoEditavel(mov())).toBeNull();
    expect(motivoNaoEditavel(mov({ origem: 'cartao_item' }))).toMatch(/aba Cartões/);
    expect(motivoNaoEditavel(mov({ origem: 'plano' }))).toMatch(/venda a prazo/);
    expect(motivoNaoEditavel(mov({ origem: 'outra' }))).toMatch(/não pode/);
  });
  it('parcelada e fixa têm série', () => {
    expect(temSerie(mov({ modo: 'parcelada' }))).toBe(true);
    expect(temSerie(mov({ modo: 'fixa' }))).toBe(true);
    expect(temSerie(mov())).toBe(false);
  });
});

describe('edição', () => {
  it('o formulário nasce com os dados do movimento', () => {
    expect(formDaEdicao(mov({ observacao: 'x' }))).toEqual({ descricao: 'Luz', valor: 100, data: '2026-12-10', categoriaId: 'k1', contaBancariaId: 'c1', observacao: 'x' });
    expect(formDaEdicao(mov({ categoriaId: null, contaBancariaId: null }))).toMatchObject({ categoriaId: '', contaBancariaId: '', observacao: '' });
  });
  it('valida o que falta', () => {
    const f = formDaEdicao(mov());
    expect(erroDaEdicao(f, 'despesa')).toBeNull();
    expect(erroDaEdicao({ ...f, valor: 0 }, 'despesa')).toBe('Informe o valor.');
    expect(erroDaEdicao({ ...f, descricao: ' ' }, 'despesa')).toBe('Escreva uma descrição.');
    expect(erroDaEdicao({ ...f, categoriaId: '' }, 'despesa')).toBe('Escolha a categoria.');
    expect(erroDaEdicao({ ...f, categoriaId: '' }, 'receita')).toBeNull();
    expect(erroDaEdicao({ ...f, contaBancariaId: '' }, 'despesa')).toBe('Escolha a conta.');
    expect(erroDaEdicao({ ...f, data: '' }, 'despesa')).toBe('Informe a data.');
  });
  it('monta o envio com o escopo; despesa mantém a forma de pagamento, receita não manda', () => {
    const f = { ...formDaEdicao(mov()), valor: 150, descricao: ' Luz nova ', observacao: ' ' };
    const e = montarEdicao(mov(), f, 'futuras');
    expect(e.url).toBe('/api/financeiro/lancamentos/1?modo=futuras');
    expect(e.corpo).toEqual({ descricao: 'Luz nova', categoriaId: 'k1', contaBancariaId: 'c1', valor: 150, vencimento: '2026-12-10', observacao: null, formaPagamento: 'pix' });
    const r = montarEdicao(mov({ tipo: 'receita' }), formDaEdicao(mov({ tipo: 'receita', categoriaId: null })), 'unica');
    expect(r.corpo).not.toHaveProperty('formaPagamento');
    expect(r.corpo.categoriaId).toBeNull();
  });
  it('endereços de baixa e exclusão', () => {
    expect(urlDeBaixa(mov())).toBe('/api/financeiro/lancamentos/1/pagamento');
    expect(urlDeExclusao(mov(), 'todas')).toBe('/api/financeiro/lancamentos/1?modo=todas');
  });
});
