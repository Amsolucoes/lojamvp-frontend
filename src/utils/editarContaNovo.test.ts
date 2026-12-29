import { describe, expect, it } from 'vitest';
import {
  erroDaConta, erroDoAjuste, formAjusteVazio, formContaVazio, formDaConta, montarAjuste, montarConta, saldoDepoisDoAjuste, type FormAjuste,
} from './editarContaNovo';

describe('conta', () => {
  it('formulário vazio e a partir de uma conta', () => {
    expect(formContaVazio()).toEqual({ nome: '', saldoInicial: 0, banco: '', limite: 0 });
    expect(formDaConta({ id: 'a', nome: 'Nubank', saldoAtual: 10, ativa: true, banco: 'nubank', limite: 500, saldoInicial: 100 })).toEqual({ nome: 'Nubank', saldoInicial: 100, banco: 'nubank', limite: 500 });
    expect(formDaConta({ id: 'a', nome: 'Caixa', saldoAtual: 10, ativa: true, limite: 0 })).toEqual({ nome: 'Caixa', saldoInicial: 0, banco: '', limite: 0 });
  });
  it('valida', () => {
    expect(erroDaConta({ nome: 'X', saldoInicial: -50, banco: '', limite: 0 })).toBeNull();
    expect(erroDaConta({ nome: ' ', saldoInicial: 0, banco: '', limite: 0 })).toMatch(/nome/);
    expect(erroDaConta({ nome: 'X', saldoInicial: 0, banco: '', limite: -1 })).toMatch(/cheque/);
  });
  it('monta o envio', () => {
    expect(montarConta({ nome: ' Caixa ', saldoInicial: 10, banco: '', limite: 0 })).toEqual({ nome: 'Caixa', saldoInicial: 10, banco: null, limite: 0 });
    expect(montarConta({ nome: 'N', saldoInicial: 0, banco: 'nubank', limite: 300 }).banco).toBe('nubank');
  });
});

describe('ajuste de saldo', () => {
  const f = (o: Partial<FormAjuste> = {}): FormAjuste => ({ ...formAjusteVazio(1000), ...o });
  it('começa como entrada, com o saldo atual no "definir saldo"', () => {
    expect(formAjusteVazio(1000)).toEqual({ tipo: 'entrada', valor: 0, novoSaldo: 1000, observacao: '' });
  });
  it('mostra como o saldo fica', () => {
    expect(saldoDepoisDoAjuste(f({ valor: 50 }), 1000)).toBe(1050);
    expect(saldoDepoisDoAjuste(f({ tipo: 'saida', valor: 50.1 }), 1000)).toBe(949.9);
    expect(saldoDepoisDoAjuste(f({ tipo: 'ajuste', novoSaldo: -20 }), 1000)).toBe(-20);
  });
  it('valida', () => {
    expect(erroDoAjuste(f(), 1000)).toBe('Informe o valor.');
    expect(erroDoAjuste(f({ valor: 10 }), 1000)).toBeNull();
    expect(erroDoAjuste(f({ tipo: 'saida' }), 1000)).toBe('Informe o valor.');
    expect(erroDoAjuste(f({ tipo: 'ajuste' }), 1000)).toMatch(/igual/);
    expect(erroDoAjuste(f({ tipo: 'ajuste', novoSaldo: 900 }), 1000)).toBeNull();
  });
  it('monta o envio: entrada/saída mandam o valor, "definir saldo" manda só o novo saldo', () => {
    expect(montarAjuste(f({ valor: 25, observacao: ' conferi ' }))).toEqual({ tipo: 'entrada', valor: 25, novoSaldo: 1000, observacao: 'conferi' });
    expect(montarAjuste(f({ tipo: 'ajuste', novoSaldo: 900 }))).toEqual({ tipo: 'ajuste', valor: null, novoSaldo: 900, observacao: null });
  });
});
