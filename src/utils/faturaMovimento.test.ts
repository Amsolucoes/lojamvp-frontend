import { describe, expect, it } from 'vitest';
import { ehFaturaPagavel, referenciaDaFatura, subtituloDoPagamento } from './faturaMovimento';

describe('fatura na lista de Movimentos', () => {
  it('só a fatura do cartão ainda em aberto e com cartão conhecido se paga por ali', () => {
    expect(ehFaturaPagavel({ origem: 'cartao_fatura', pago: false, cartaoId: 'c1' })).toBe(true);
    expect(ehFaturaPagavel({ origem: 'cartao_fatura', pago: true, cartaoId: 'c1' })).toBe(false);
    expect(ehFaturaPagavel({ origem: 'cartao_fatura', pago: false, cartaoId: null })).toBe(false);
    expect(ehFaturaPagavel({ origem: 'cartao_item', pago: false, cartaoId: 'c1' })).toBe(false);
    expect(ehFaturaPagavel({ origem: 'avulso', pago: false, cartaoId: null })).toBe(false);
  });
  it('o mês da fatura é o do vencimento', () => {
    expect(referenciaDaFatura({ data: '2026-12-25' })).toEqual({ ano: 2026, mes: 12 });
    expect(referenciaDaFatura({ data: '2027-01-05' })).toEqual({ ano: 2027, mes: 1 });
  });
  it('frase embaixo do título: cartão, mês e vencimento', () => {
    expect(subtituloDoPagamento('Itaú Azul', '2026-12-17', '2026-12-10')).toBe('Itaú Azul · dez 2026 · vence em 17 dez.');
    expect(subtituloDoPagamento('Nubank', '2026-12-25T12:00:00Z', '2026-12-30')).toBe('Nubank · dez 2026 · venceu em 25 dez.');
    expect(subtituloDoPagamento('Nubank', '2026-12-30', '2026-12-30')).toBe('Nubank · dez 2026 · vence em 30 dez.');
  });
});
