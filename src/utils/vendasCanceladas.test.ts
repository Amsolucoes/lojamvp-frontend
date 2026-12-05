import { describe, expect, it } from 'vitest';
import {
  alternarSelecao, alternarTodasDaPagina, dadosParaRecriarProduto, itensAtivos, podeCancelarItem,
  qtdItensAtivos, resumoDoLote, textoDoCancelamento } from './vendasCanceladas';

describe('itens ativos', () => {
  const itens = [{ id: 'a' }, { id: 'b', cancelado: true }, { id: 'c', cancelado: false }];
  it('tira o cancelado e conta só os que valem', () => {
    expect(itensAtivos(itens).map(i => i.id)).toEqual(['a', 'c']);
    expect(qtdItensAtivos(itens)).toBe(2);
    expect(qtdItensAtivos([])).toBe(0);
  });
});

describe('textoDoCancelamento', () => {
  it('mostra o dia e quem cancelou', () => {
    const t = textoDoCancelamento({ canceladoEm: '2026-12-03T15:00:00Z', canceladoPorNome: 'Maria' });
    expect(t).toMatch(/^Cancelado em 0[23]\/12 por Maria$/);
  });
  it('sem nome ou sem data mostra só o que tem', () => {
    expect(textoDoCancelamento({ canceladoEm: null, canceladoPorNome: 'Maria' })).toBe('Cancelado por Maria');
    expect(textoDoCancelamento({ canceladoEm: null, canceladoPorNome: null })).toBe('Cancelado');
    expect(textoDoCancelamento({ canceladoEm: 'lixo', canceladoPorNome: null })).toBe('Cancelado');
  });
});

describe('podeCancelarItem', () => {
  const dois = [{ cancelado: false }, { cancelado: false }];
  it('só item de produto, ativo, com outro item ativo na venda', () => {
    expect(podeCancelarItem(dois, dois[0])).toBe(true);
    expect(podeCancelarItem([dois[0]], dois[0])).toBe(false);                       // o único item
    expect(podeCancelarItem([{ cancelado: false }, { cancelado: true }], { cancelado: false })).toBe(false);   // o outro já foi cancelado
    expect(podeCancelarItem(dois, { cancelado: true })).toBe(false);
    expect(podeCancelarItem(dois, { cancelado: false, servicoId: 's1' })).toBe(false);
  });
});

describe('seleção de vendas', () => {
  it('marca e desmarca uma venda sem mexer na seleção antiga', () => {
    const antes = new Set(['a']);
    const depois = alternarSelecao(antes, 'b');
    expect([...depois].sort()).toEqual(['a', 'b']);
    expect([...antes]).toEqual(['a']);
    expect([...alternarSelecao(depois, 'a')]).toEqual(['b']);
  });
  it('selecionar todas marca a página; com todas marcadas, desmarca só as da página', () => {
    expect([...alternarTodasDaPagina(new Set(['x']), ['a', 'b'])].sort()).toEqual(['a', 'b', 'x']);
    expect([...alternarTodasDaPagina(new Set(['x', 'a', 'b']), ['a', 'b'])]).toEqual(['x']);
    expect([...alternarTodasDaPagina(new Set(['a']), ['a', 'b'])].sort()).toEqual(['a', 'b']);   // faltava uma: marca
    expect([...alternarTodasDaPagina(new Set(), [])]).toEqual([]);
  });
});

describe('resumoDoLote', () => {
  it('conta as feitas e lista as que falharam', () => {
    const r = resumoDoLote([
      { vendaId: '1', sucesso: true, mensagem: 'ok' },
      { vendaId: '2', sucesso: false, mensagem: 'nota autorizada' },
      { vendaId: '3', sucesso: true, mensagem: 'ok' },
    ]);
    expect(r.feitas).toBe(2);
    expect(r.falhas.map(f => f.vendaId)).toEqual(['2']);
    expect(r.texto).toBe('2 vendas resolvidas; 1 não pôde ser resolvida.');
  });
  it('tudo certo e singular', () => {
    expect(resumoDoLote([{ vendaId: '1', sucesso: true, mensagem: '' }]).texto).toBe('1 venda resolvida.');
    expect(resumoDoLote([{ vendaId: '1', sucesso: true, mensagem: '' }, { vendaId: '2', sucesso: true, mensagem: '' }]).texto).toBe('2 vendas resolvidas.');
  });
  it('plural das falhas', () => {
    expect(resumoDoLote([{ vendaId: '1', sucesso: false, mensagem: '' }, { vendaId: '2', sucesso: false, mensagem: '' }]).texto)
      .toBe('0 vendas resolvidas; 2 não puderam ser resolvidas.');
  });
});

describe('dadosParaRecriarProduto', () => {
  it('tira a variação do nome e leva código e preço', () => {
    expect(dadosParaRecriarProduto({ nomeProduto: 'Camisa (M / Azul)', codigoBarras: '789', precoUnitario: 59.9 })).toEqual({ nome: 'Camisa', codigoBarras: '789', precoVenda: 59.9 });
    expect(dadosParaRecriarProduto({ nomeProduto: 'Bolsa', codigoBarras: null, precoUnitario: 10 })).toEqual({ nome: 'Bolsa', codigoBarras: '', precoVenda: 10 });
  });
});
