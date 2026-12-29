import { describe, expect, it } from 'vitest';
import { linhasDaFatura, percentualUsado, podePagarFatura, rotuloStatusFatura, vencimentoCurto, type ReferenciasFatura } from './cartoesNovo';

describe('percentualUsado', () => {
  it('calcula e limita entre 0 e 100', () => {
    expect(percentualUsado(250, 1000)).toBe(25);
    expect(percentualUsado(1500, 1000)).toBe(100);
    expect(percentualUsado(-5, 1000)).toBe(0);
  });
  it('sem limite não quebra', () => { expect(percentualUsado(100, 0)).toBe(0); });
});

describe('rótulo da fatura', () => {
  it('traduz os status e cai em pendente', () => {
    expect(rotuloStatusFatura('pago')).toBe('Paga');
    expect(rotuloStatusFatura('financiada')).toBe('Parcelada');
    expect(rotuloStatusFatura('parcial')).toBe('Parcial');
    expect(rotuloStatusFatura('qualquer')).toBe('Pendente');
  });
});

describe('podePagarFatura', () => {
  const refs: ReferenciasFatura = { aberta: { ano: 2027, mes: 1 }, fechada: { ano: 2026, mes: 12, total: 100, status: 'pendente' } };
  const hoje = { ano: 2026, mes: 12 };
  it('só até a fatura fechada quando o servidor informa', () => {
    expect(podePagarFatura(2026, 12, refs, hoje)).toBe(true);
    expect(podePagarFatura(2026, 11, refs, hoje)).toBe(true);
    expect(podePagarFatura(2027, 1, refs, hoje)).toBe(false);
  });
  it('sem referências, só até o mês de hoje', () => {
    expect(podePagarFatura(2026, 12, null, hoje)).toBe(true);
    expect(podePagarFatura(2027, 1, null, hoje)).toBe(false);
  });
});

describe('linhasDaFatura', () => {
  it('junta compras e parcelas de financiamento, da mais nova para a mais antiga', () => {
    const l = linhasDaFatura({
      itens: [
        { id: 'a', descricao: 'Mercado', valor: 50, dataCompra: '2026-12-01T00:00:00', categoriaNome: 'Casa', observacao: null, numeroParcela: null, totalParcelas: null },
        { id: 'b', descricao: 'TV', valor: 300, dataCompra: '2026-12-10T00:00:00', categoriaNome: null, observacao: 'x', numeroParcela: 2, totalParcelas: 10 },
        { id: 'j', descricao: 'Juros', valor: 5, dataCompra: '2026-12-05T00:00:00', categoriaNome: null, observacao: null, numeroParcela: null, totalParcelas: null, ehJurosRotativo: true },
      ],
      parcelasFinanciamento: [{ id: 'f', descricao: 'Fatura nov', valor: 80, vencimento: '2026-12-07T00:00:00', observacao: null, numeroParcela: 1, totalParcelas: 3 }],
    });
    expect(l.map(x => x.id)).toEqual(['b', 'f', 'j', 'a']);
    expect(l[0].parcela).toBe('2/10');
    expect(l[1].categoria).toBe('Parcelamento da fatura');
    expect(l[2].juros).toBe(true);
    expect(l[3].parcela).toBeNull();
  });
  it('sem financiamento nem itens devolve vazio', () => {
    expect(linhasDaFatura({ itens: [] })).toEqual([]);
  });
});

describe('vencimentoCurto', () => {
  it('mostra dia/mês', () => { expect(vencimentoCurto('2026-12-10T00:00:00')).toBe('10/12'); expect(vencimentoCurto('')).toBe(''); });
});
