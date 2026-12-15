import { describe, expect, it } from 'vitest';
import { mesDeHoje, mesInicialDaFatura, resolverFaturaInicial, type ReferenciasDaFatura } from './faturaInicial';

const hoje = { ano: 2026, mes: 12 };
const refs = (status: string, aberta = { ano: 2027, mes: 1 }): ReferenciasDaFatura => ({
  aberta, fechada: { ano: 2026, mes: 12, total: 500, status },
});

describe('mesInicialDaFatura', () => {
  it('fatura fechada já paga: abre na fatura em aberto (o que vem para o próximo mês)', () => {
    expect(mesInicialDaFatura(refs('pago'), hoje)).toEqual({ ano: 2027, mes: 1 });
  });

  it('fatura fechada ainda a pagar, parcial ou financiada: continua no mês de hoje', () => {
    for (const status of ['pendente', 'parcial', 'financiada']) {
      expect(mesInicialDaFatura(refs(status), hoje)).toEqual(hoje);
    }
  });

  it('sem as referências (ainda não chegaram ou deu erro): mês de hoje', () => {
    expect(mesInicialDaFatura(null, hoje)).toEqual(hoje);
    expect(mesInicialDaFatura(undefined, hoje)).toEqual(hoje);
  });

  it('a aberta no mesmo mês de hoje continua valendo', () => {
    expect(mesInicialDaFatura(refs('pago', { ano: 2026, mes: 12 }), hoje)).toEqual({ ano: 2026, mes: 12 });
  });
});

describe('resolverFaturaInicial', () => {
  it('devolve as referências e o mês alvo (aberta quando a fechada está paga)', async () => {
    const r = refs('pago');
    const res = await resolverFaturaInicial(async () => r, hoje);
    expect(res.referencias).toBe(r);
    expect(res.alvo).toEqual({ ano: 2027, mes: 1 });
  });

  it('se a busca falhar, abre no mês de hoje sem referências', async () => {
    const res = await resolverFaturaInicial(async () => { throw new Error('rede'); }, hoje);
    expect(res).toEqual({ referencias: null, alvo: hoje });
  });
});

describe('mesDeHoje', () => {
  it('converte a data para ano e mês de 1 a 12', () => {
    expect(mesDeHoje(new Date(2026, 11, 15))).toEqual({ ano: 2026, mes: 12 });
    expect(mesDeHoje(new Date(2027, 0, 1))).toEqual({ ano: 2027, mes: 1 });
  });
});
