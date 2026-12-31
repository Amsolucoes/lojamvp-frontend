import { describe, expect, it } from 'vitest';
import { linhasDaFatura, parcelaDoTexto, percentualUsado, podePagarFatura, rotuloStatusFatura, vencimentoCurto, type ReferenciasFatura } from './cartoesNovo';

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
        { id: 'b', descricao: 'TV (2/10)', valor: 300, dataCompra: '2026-12-10T00:00:00', categoriaNome: null, observacao: 'x', numeroParcela: 2, totalParcelas: 10 },
        { id: 'j', descricao: 'Juros', valor: 5, dataCompra: '2026-12-05T00:00:00', categoriaNome: null, observacao: null, numeroParcela: null, totalParcelas: null, ehJurosRotativo: true },
      ],
      parcelasFinanciamento: [{ id: 'f', descricao: 'Fatura nov', valor: 80, vencimento: '2026-12-07T00:00:00', observacao: null, numeroParcela: 1, totalParcelas: 3 }],
    });
    expect(l.map(x => x.id)).toEqual(['b', 'f', 'j', 'a']);
    expect(l[0].parcela).toBe('2/10');
    expect(l[0]).toMatchObject({ financiamento: false, modo: 'avulsa', categoriaId: null });
    expect(l[0].descricao).toBe('TV');
    expect(l[1].financiamento).toBe(true);
    expect(l[1].categoria).toBe('Parcelamento da fatura');
    expect(l[2].juros).toBe(true);
    expect(l[3].parcela).toBeNull();
  });
  it('se o servidor não manda o número da parcela, lê "2/5" do fim da descrição', () => {
    const l = linhasDaFatura({
      itens: [
        { id: 'p', descricao: 'Geladeira (2/5)', valor: 100, dataCompra: '2026-12-10T00:00:00', categoriaNome: null, observacao: null },
        { id: 'q', descricao: 'Mercado', valor: 50, dataCompra: '2026-12-09T00:00:00', categoriaNome: null, observacao: null },
      ],
    });
    expect(l[0]).toMatchObject({ descricao: 'Geladeira', parcela: '2/5' });
    expect(l[1].parcela).toBeNull();
  });
  it('o número que o servidor manda vale mais que o texto', () => {
    const l = linhasDaFatura({ itens: [{ id: 'p', descricao: 'TV (9/9)', valor: 1, dataCompra: '2026-12-10T00:00:00', categoriaNome: null, observacao: null, numeroParcela: 3, totalParcelas: 9 }] });
    expect(l[0].parcela).toBe('3/9');
  });
  it('sem financiamento nem itens devolve vazio', () => {
    expect(linhasDaFatura({ itens: [] })).toEqual([]);
  });
});

describe('vencimentoCurto', () => {
  it('mostra dia/mês', () => { expect(vencimentoCurto('2026-12-10T00:00:00')).toBe('10/12'); expect(vencimentoCurto('')).toBe(''); });
});

import { erroDoAntecipado, erroDoPagamento, formAntecipadoVazio, formPagamentoVazio, montarAntecipado, montarPagamento, resumoParcelamento } from './cartoesNovo';

describe('pagamento da fatura', () => {
  const HOJE = '2026-12-29';
  const f = (o = {}) => ({ ...formPagamentoVazio('c1', HOJE), ...o });
  it('começa pagando tudo, hoje, na conta do cartão', () => {
    expect(formPagamentoVazio('c1', HOJE)).toMatchObject({ modo: 'total', contaBancariaId: 'c1', dataPagamento: HOJE, totalParcelas: 3 });
  });
  it('valida a data', () => {
    expect(erroDoPagamento(f(), 500, HOJE)).toBeNull();
    expect(erroDoPagamento(f({ dataPagamento: '' }), 500, HOJE)).toMatch(/data/);
    expect(erroDoPagamento(f({ dataPagamento: '2026-12-30' }), 500, HOJE)).toMatch(/futuro/);
  });
  it('parcial: valor maior que zero e menor que o que falta', () => {
    expect(erroDoPagamento(f({ modo: 'parcial' }), 500, HOJE)).toMatch(/quanto/);
    expect(erroDoPagamento(f({ modo: 'parcial', valorPago: 500 }), 500, HOJE)).toMatch(/Pagar tudo/);
    expect(erroDoPagamento(f({ modo: 'parcial', valorPago: 200 }), 500, HOJE)).toBeNull();
  });
  it('parcelado: de 2 a 24 parcelas e entrada menor que a fatura', () => {
    expect(erroDoPagamento(f({ modo: 'parcelado', totalParcelas: 1 }), 500, HOJE)).toMatch(/parcelas/);
    expect(erroDoPagamento(f({ modo: 'parcelado', totalParcelas: 25 }), 500, HOJE)).toMatch(/parcelas/);
    expect(erroDoPagamento(f({ modo: 'parcelado', valorEntrada: 500 }), 500, HOJE)).toMatch(/entrada/);
    expect(erroDoPagamento(f({ modo: 'parcelado', valorEntrada: -1 }), 500, HOJE)).toMatch(/entrada/);
    expect(erroDoPagamento(f({ modo: 'parcelado', valorEntrada: 100 }), 500, HOJE)).toBeNull();
  });
  it('monta o corpo de cada modo', () => {
    expect(montarPagamento(f())).toEqual({ modo: 'total', contaBancariaId: 'c1', dataPagamento: HOJE, naoAfetaSaldo: false });
    expect(montarPagamento(f({ modo: 'parcial', valorPago: 120, contaBancariaId: '' }))).toEqual({ modo: 'parcial', valorPago: 120, contaBancariaId: null, dataPagamento: HOJE, naoAfetaSaldo: true });
    expect(montarPagamento(f({ modo: 'parcelado', valorEntrada: 50, primeiraParcela: '2027-02-10' }))).toMatchObject({ modo: 'parcelado', totalParcelas: 3, valorEntrada: 50, primeiraParcela: '2027-02-10' });
    expect(montarPagamento(f({ modo: 'parcelado' })).primeiraParcela).toBeNull();
  });
  it('juros: só no pagamento total, nunca negativo, e só vai no corpo quando maior que zero', () => {
    expect(formPagamentoVazio('c1', HOJE).juros).toBe(0);
    expect(erroDoPagamento(f({ juros: -1 }), 500, HOJE)).toMatch(/juros/);
    expect(erroDoPagamento(f({ juros: 12.5 }), 500, HOJE)).toBeNull();
    expect(montarPagamento(f({ juros: 12.5 }))).toEqual({ modo: 'total', juros: 12.5, contaBancariaId: 'c1', dataPagamento: HOJE, naoAfetaSaldo: false });
    expect(montarPagamento(f({ juros: 0 }))).not.toHaveProperty('juros');
    expect(montarPagamento(f({ modo: 'parcial', valorPago: 100, juros: 12.5 }))).not.toHaveProperty('juros');
    expect(montarPagamento(f({ modo: 'parcelado', juros: 12.5 }))).not.toHaveProperty('juros');
    expect(erroDoPagamento(f({ modo: 'parcial', valorPago: 100, juros: -5 }), 500, HOJE)).toBeNull();   // campo escondido nesse modo
  });
  it('resumo do parcelamento', () => {
    expect(resumoParcelamento(600, 0, 3)).toEqual({ saldo: 600, porParcela: 200 });
    expect(resumoParcelamento(600, 100, 3)).toEqual({ saldo: 500, porParcela: 166.67 });
    expect(resumoParcelamento(100, 500, 4)).toEqual({ saldo: 0, porParcela: 0 });
    expect(resumoParcelamento(100, 0, 0).porParcela).toBe(0);
  });
});

describe('adiantar', () => {
  const HOJE = '2026-12-29';
  const a = (o = {}) => ({ ...formAntecipadoVazio('c1', HOJE), valor: 50, ...o });
  it('valida', () => {
    expect(erroDoAntecipado(a(), 300, HOJE)).toBeNull();
    expect(erroDoAntecipado(a({ valor: 0 }), 300, HOJE)).toMatch(/valor/);
    expect(erroDoAntecipado(a({ valor: 301 }), 300, HOJE)).toMatch(/passa/);
    expect(erroDoAntecipado(a({ contaBancariaId: '' }), 300, HOJE)).toMatch(/conta/);
    expect(erroDoAntecipado(a({ data: '' }), 300, HOJE)).toMatch(/data/);
    expect(erroDoAntecipado(a({ data: '2026-12-30' }), 300, HOJE)).toMatch(/futuro/);
  });
  it('monta o corpo', () => {
    expect(montarAntecipado(a({ observacao: ' x ' }))).toEqual({ valor: 50, data: HOJE, contaBancariaId: 'c1', observacao: 'x' });
    expect(montarAntecipado(a()).observacao).toBeNull();
  });
});


describe('tags nas linhas da fatura', () => {
  it('a compra leva as tags do servidor e a parcela de financiamento vem sem', () => {
    const l = linhasDaFatura({
      itens: [{ id: 'a', descricao: 'Mercado', valor: 1, dataCompra: '2026-12-02T00:00:00', categoriaNome: null, observacao: null, numeroParcela: null, totalParcelas: null, tags: ['casa'] },
        { id: 'b', descricao: 'Sem tags', valor: 1, dataCompra: '2026-12-01T00:00:00', categoriaNome: null, observacao: null, numeroParcela: null, totalParcelas: null }],
      parcelasFinanciamento: [{ id: 'p', descricao: 'Parc', valor: 1, vencimento: '2026-12-03T00:00:00', observacao: null, numeroParcela: 1, totalParcelas: 2 }],
    });
    expect(l.find(x => x.id === 'a')?.tags).toEqual(['casa']);
    expect(l.find(x => x.id === 'b')?.tags).toEqual([]);
    expect(l.find(x => x.id === 'p')?.tags).toEqual([]);
  });
});

describe('parcelaDoTexto', () => {
  it('lê o sufixo (n/t) no fim da descrição', () => {
    expect(parcelaDoTexto('TV (2/10)')).toBe('2/10');
    expect(parcelaDoTexto('Geladeira nova (12/12)')).toBe('12/12');
  });
  it('ignora quando não há sufixo ou ele está no meio do texto', () => {
    expect(parcelaDoTexto('Mercado')).toBeNull();
    expect(parcelaDoTexto('Plano 1/2 ano')).toBeNull();
    expect(parcelaDoTexto('TV (2/10) sala')).toBeNull();
    expect(parcelaDoTexto('')).toBeNull();
  });
});
