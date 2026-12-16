import { describe, expect, it } from 'vitest';
import { AJUSTES_ZERADOS, descontoNaForma, formaDoLancamento, montarPedidoPagarLote, paraItemDoLote, textoDosAjustes, totalAPagar, totalDosAcrescimos, validarAjustes } from './pagarLote';

const ajustes = { desconto: 10, juros: 3, multa: 2, taxa: 15 };

describe('totalDosAcrescimos', () => {
  it('soma juros, multa e taxa', () => expect(totalDosAcrescimos(ajustes)).toBe(20));
  it('arredonda em centavos (sem 0,1 + 0,2 = 0,30000000000000004)', () =>
    expect(totalDosAcrescimos({ ...AJUSTES_ZERADOS, juros: 0.1, multa: 0.2 })).toBe(0.3));
});

describe('descontoNaForma', () => {
  it('vale pagando pela conta', () => expect(descontoNaForma(ajustes, 'conta')).toBe(10));
  it('é ignorado no cartão', () => expect(descontoNaForma(ajustes, 'cartao')).toBe(0));
});

describe('totalAPagar', () => {
  it('é soma das contas − desconto + juros + multa + taxa', () => expect(totalAPagar(130, ajustes, 'conta')).toBe(140));
  it('no cartão não tira o desconto', () => expect(totalAPagar(130, ajustes, 'cartao')).toBe(150));
  it('sem ajustes é o total das contas', () => expect(totalAPagar(99.9, AJUSTES_ZERADOS, 'conta')).toBe(99.9));
  it('arredonda em 2 casas', () => expect(totalAPagar(10.1, { ...AJUSTES_ZERADOS, juros: 0.2 }, 'conta')).toBe(10.3));
});

describe('validarAjustes', () => {
  it('aceita tudo zerado e desconto igual ao total', () => {
    expect(validarAjustes(100, AJUSTES_ZERADOS, 'conta')).toBeNull();
    expect(validarAjustes(100, { ...AJUSTES_ZERADOS, desconto: 100 }, 'conta')).toBeNull();
  });
  it('recusa desconto maior que o valor das contas, com o valor na mensagem', () =>
    expect(validarAjustes(100, { ...AJUSTES_ZERADOS, desconto: 100.01 }, 'conta')).toBe('O desconto não pode ser maior que o valor das contas (R$ 100,00).'));
  it('no cartão não valida o desconto (ele é ignorado)', () =>
    expect(validarAjustes(100, { ...AJUSTES_ZERADOS, desconto: 500 }, 'cartao')).toBeNull());
  it('recusa valor negativo ou inválido em cada campo', () => {
    expect(validarAjustes(100, { ...AJUSTES_ZERADOS, juros: -1 }, 'conta')).toBe('O juros não pode ser negativo.');
    expect(validarAjustes(100, { ...AJUSTES_ZERADOS, multa: -1 }, 'conta')).toBe('A multa não pode ser negativa.');
    expect(validarAjustes(100, { ...AJUSTES_ZERADOS, taxa: -1 }, 'conta')).toBe('A taxa não pode ser negativa.');
    expect(validarAjustes(100, { ...AJUSTES_ZERADOS, desconto: -1 }, 'conta')).toBe('O desconto não pode ser negativo.');
    expect(validarAjustes(100, { ...AJUSTES_ZERADOS, taxa: Number.NaN }, 'conta')).toBe('A taxa não pode ser negativa.');
  });
});

const base = { ids: ['a', 'b'], contaId: 'c1', cartaoId: 'k1', parcelas: 1, data: '2032-05-20', formaPagamento: '', ajustes: AJUSTES_ZERADOS };

describe('montarPedidoPagarLote', () => {
  it('conta: manda só os campos maiores que zero, com a conta e a forma de pagamento', () => {
    const p = montarPedidoPagarLote({ ...base, forma: 'conta', formaPagamento: 'pix', ajustes: { desconto: 10, juros: 3, multa: 0, taxa: 15 } });
    expect(p).toEqual({ ids: ['a', 'b'], forma: 'conta', contaBancariaId: 'c1', cartaoId: null, parcelas: 1, data: '2032-05-20', desconto: 10, juros: 3, taxa: 15, formaPagamento: 'pix' });
    expect(p).not.toHaveProperty('multa');
  });
  it('sem ajustes não manda nenhum dos campos novos nem o antigo acrescimo', () => {
    const p = montarPedidoPagarLote({ ...base, forma: 'conta' });
    for (const k of ['desconto', 'juros', 'multa', 'taxa', 'acrescimo', 'formaPagamento', 'divisoes']) expect(p).not.toHaveProperty(k);
  });
  it('cartão: não manda desconto nem forma de pagamento, manda cartão e parcelas', () => {
    const p = montarPedidoPagarLote({ ...base, forma: 'cartao', parcelas: 3, formaPagamento: 'pix', ajustes });
    expect(p).toMatchObject({ forma: 'cartao', contaBancariaId: null, cartaoId: 'k1', parcelas: 3, juros: 3, multa: 2, taxa: 15 });
    expect(p).not.toHaveProperty('desconto');
    expect(p).not.toHaveProperty('formaPagamento');
  });
  it('dividido: manda as divisões (vírgula vira ponto) e conta nula', () => {
    const p = montarPedidoPagarLote({ ...base, forma: 'conta', partes: [{ contaId: 'c1', valor: '60,50' }, { contaId: 'c2', valor: '39.5' }] });
    expect(p.contaBancariaId).toBeNull();
    expect(p.divisoes).toEqual([{ contaBancariaId: 'c1', valor: 60.5 }, { contaBancariaId: 'c2', valor: 39.5 }]);
  });
});

describe('textoDosAjustes', () => {
  it('lista só o que foi informado', () =>
    expect(textoDosAjustes({ desconto: 10, juros: 3, multa: 0, taxa: 15 }, 'conta')).toBe(' (desconto de R$ 10,00 + R$ 3,00 de juros + R$ 15,00 de taxa)'));
  it('fica vazio sem ajustes', () => expect(textoDosAjustes(AJUSTES_ZERADOS, 'conta')).toBe(''));
  it('no cartão ignora o desconto', () =>
    expect(textoDosAjustes({ ...AJUSTES_ZERADOS, desconto: 10, multa: 2 }, 'cartao')).toBe(' (R$ 2,00 de multa)'));
});

import { montarEdicaoDeValor } from './pagarLote';

describe('montarEdicaoDeValor', () => {
  const item = { id: 'c1', descricao: 'Aluguel', categoriaId: 'k1', contaBancariaId: 'b1', vencimento: '2026-12-05T12:00:00Z', observacao: 'obs' };

  it('troca só o valor e mantém o resto da conta', () => {
    expect(montarEdicaoDeValor(item, 1234.5, 'b9')).toEqual({
      corpo: { descricao: 'Aluguel', categoriaId: 'k1', contaBancariaId: 'b1', valor: 1234.5, vencimento: '2026-12-05', observacao: 'obs' },
    });
  });

  it('arredonda em centavos e normaliza campos vazios para null', () => {
    const r = montarEdicaoDeValor({ id: 'c2', descricao: 'X', categoriaId: '', contaBancariaId: null, vencimento: '2026-01-02', observacao: '' }, 10.005, 'b9') as { corpo: Record<string, unknown> };
    expect(r.corpo.valor).toBe(10.01);
    expect(r.corpo.categoriaId).toBeNull();
    expect(r.corpo.observacao).toBeNull();
    expect(r.corpo.contaBancariaId).toBe('b9');   // sem conta no lançamento, usa a conta escolhida no pagamento
  });

  it('recusa valor zero, negativo ou vazio', () => {
    for (const v of [0, -5, NaN]) expect(montarEdicaoDeValor(item, v, 'b1')).toEqual({ erro: 'Informe um valor maior que zero.' });
  });

  it('sem conta no lançamento e sem conta escolhida, pede a conta', () => {
    expect(montarEdicaoDeValor({ ...item, contaBancariaId: null }, 50, '')).toEqual({ erro: 'Escolha a conta bancária antes de editar o valor.' });
  });
});

describe('paraItemDoLote', () => {
  it('copia só os campos que o modal usa', () => {
    const l = { id: 'a', descricao: 'Luz', valor: 10, categoriaNome: 'Casa', vencimento: '2026-12-10', contaBancariaId: 'c1', categoriaId: 'k1', observacao: 'x', extra: 1 };
    expect(paraItemDoLote(l)).toEqual({ id: 'a', descricao: 'Luz', valor: 10, categoriaNome: 'Casa', vencimento: '2026-12-10', contaBancariaId: 'c1', categoriaId: 'k1', observacao: 'x' });
  });
});

describe('formaDoLancamento', () => {
  it('só envia a forma quando o lançamento já nasce pago', () => {
    expect(formaDoLancamento(true, 'pix')).toBe('pix');
    expect(formaDoLancamento(false, 'pix')).toBeNull();
  });
  it('sem forma escolhida vai null', () => {
    expect(formaDoLancamento(true, '')).toBeNull();
  });
});
