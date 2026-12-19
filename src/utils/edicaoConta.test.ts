import { describe, expect, it } from 'vitest';
import { contaPaga, corpoDaEdicao, formaNaEdicao } from './edicaoConta';

const form = { contaBancariaId: 'b1', categoriaId: 'c1', categoriaTexto: 'Aluguel', descricao: '  Luz  ', valor: '150.5', vencimento: '2026-12-10', observacao: '', formaPagamento: 'pix' };

describe('contaPaga', () => {
  it('paga por status ou por data de pagamento', () => {
    expect(contaPaga({ status: 'pago', pagoEm: null })).toBe(true);
    expect(contaPaga({ status: 'pendente', pagoEm: '2026-12-01T12:00:00Z' })).toBe(true);
    expect(contaPaga({ status: 'pendente', pagoEm: null })).toBe(false);
  });
});

describe('formaNaEdicao', () => {
  it('traz a forma já gravada na conta paga', () => {
    expect(formaNaEdicao({ status: 'pago', pagoEm: null, formaPagamento: 'boleto' })).toBe('boleto');
  });
  it('conta paga sem forma, ou pendente: vazio', () => {
    expect(formaNaEdicao({ status: 'pago', pagoEm: null, formaPagamento: null })).toBe('');
    expect(formaNaEdicao({ status: 'pendente', pagoEm: null, formaPagamento: 'pix' })).toBe('');
  });
});

describe('corpoDaEdicao', () => {
  it('monta o corpo comum e manda a forma só quando a conta está paga', () => {
    const paga = corpoDaEdicao(form, { status: 'pago', pagoEm: null });
    expect(paga).toEqual({ descricao: 'Luz', categoriaId: 'c1', contaBancariaId: 'b1', valor: 150.5, vencimento: '2026-12-10', observacao: null, formaPagamento: 'pix' });
    const pendente = corpoDaEdicao(form, { status: 'pendente', pagoEm: null });
    expect('formaPagamento' in pendente).toBe(false);
  });
  it('forma vazia vai como texto vazio (limpar), e categoria vazia vira null', () => {
    const c = corpoDaEdicao({ ...form, formaPagamento: '', categoriaId: '' }, { status: 'pago', pagoEm: null });
    expect(c.formaPagamento).toBe('');
    expect(c.categoriaId).toBeNull();
  });
});
