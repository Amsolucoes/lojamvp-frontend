import { describe, expect, it } from 'vitest';
import { mesPadraoDaPrimeiraParcela, resumoDoParcelamento } from './parcelarSaldo';

describe('mesPadraoDaPrimeiraParcela', () => {
  it('sugere o mês seguinte ao da fatura aberta, com zero à esquerda', () => {
    expect(mesPadraoDaPrimeiraParcela(2032, 2)).toBe('2032-03');
    expect(mesPadraoDaPrimeiraParcela(2032, 8)).toBe('2032-09');
    expect(mesPadraoDaPrimeiraParcela(2032, 9)).toBe('2032-10');
  });

  it('vira o ano em dezembro', () => {
    expect(mesPadraoDaPrimeiraParcela(2032, 12)).toBe('2033-01');
  });
});

describe('resumoDoParcelamento', () => {
  it('multiplica a parcela do banco e mostra os juros sobre o saldo', () => {
    expect(resumoDoParcelamento(1359.06, 12, 158.33)).toEqual({ pronto: true, total: 1899.96, diferenca: 540.9 });
  });

  it('arredonda em centavos (sem ruído de ponto flutuante)', () => {
    expect(resumoDoParcelamento(100, 3, 0.1).total).toBe(0.3);
    expect(resumoDoParcelamento(0, 3, 33.33).total).toBe(99.99);
  });

  it('parcela menor que o saldo dá diferença negativa (desconto)', () => {
    expect(resumoDoParcelamento(1359.06, 12, 100).diferenca).toBe(-159.06);
  });

  it.each([[1, false], [2, true], [24, true], [25, false], [0, false], [NaN, false]])('com %s parcela(s) pronto = %s', (n, pronto) => {
    expect(resumoDoParcelamento(500, n, 50).pronto).toBe(pronto);
  });

  it('só fica pronto com valor de parcela maior que zero', () => {
    expect(resumoDoParcelamento(500, 12, 0).pronto).toBe(false);
    expect(resumoDoParcelamento(500, 12, -5).pronto).toBe(false);
    expect(resumoDoParcelamento(500, 12, 0.01).pronto).toBe(true);
  });
});
