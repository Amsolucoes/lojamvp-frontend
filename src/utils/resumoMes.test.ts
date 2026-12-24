import { describe, expect, it } from 'vitest';
import { navegarMes, saldoDoMes, totalEmAberto, type ResumoMensal, type TotaisTipo } from './resumoMes';

const tipo = (o: Partial<TotaisTipo> = {}): TotaisTipo => ({ totalPago: 0, qtdPago: 0, totalPendente: 0, qtdPendente: 0, totalVencido: 0, qtdVencido: 0, ...o });

describe('navegarMes', () => {
  it('avança e volta dentro do ano', () => {
    expect(navegarMes(5, 2026, 1)).toEqual({ mes: 6, ano: 2026 });
    expect(navegarMes(5, 2026, -1)).toEqual({ mes: 4, ano: 2026 });
  });
  it('vira o ano em dezembro e janeiro', () => {
    expect(navegarMes(11, 2026, 1)).toEqual({ mes: 0, ano: 2027 });
    expect(navegarMes(0, 2026, -1)).toEqual({ mes: 11, ano: 2025 });
  });
  it('anda vários meses de uma vez', () => {
    expect(navegarMes(10, 2026, 5)).toEqual({ mes: 3, ano: 2027 });
  });
});

describe('totalEmAberto', () => {
  it('soma pendente e vencido', () => {
    expect(totalEmAberto(tipo({ totalPendente: 100, totalVencido: 50 }))).toBe(150);
  });
  it('sem dados vale zero', () => {
    expect(totalEmAberto(null)).toBe(0);
    expect(totalEmAberto(undefined)).toBe(0);
  });
});

describe('saldoDoMes', () => {
  it('usa a previsão do servidor quando existe (inclusive negativa ou zero)', () => {
    const r: ResumoMensal = { pagar: tipo(), receber: tipo(), previsao: { saldoPrevisto: -30 } };
    expect(saldoDoMes(r)).toBe(-30);
    expect(saldoDoMes({ ...r, previsao: { saldoPrevisto: 0 } })).toBe(0);
  });
  it('sem previsão calcula receber - pagar do mês inteiro', () => {
    const r: ResumoMensal = {
      pagar: tipo({ totalPago: 300, totalPendente: 1200, totalVencido: 150 }),
      receber: tipo({ totalPago: 2500, totalPendente: 800 }),
    };
    expect(saldoDoMes(r)).toBe(3300 - 1650);
  });
  it('sem resumo vale zero', () => {
    expect(saldoDoMes(null)).toBe(0);
  });
});
