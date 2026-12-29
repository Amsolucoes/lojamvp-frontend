import { describe, expect, it } from 'vitest';
import { alternarSelecao, idsSelecionaveis, paraItemDoLote, podeSelecionar, selecionadasVisiveis, totalDasSelecionadas } from './selecaoMovimentos';
import type { Movimento } from './movimentosNovo';

const mov = (o: Partial<Movimento> = {}): Movimento => ({
  id: 'despesa-1', tipo: 'despesa', descricao: 'Luz', observacao: 'obs', categoria: 'Casa', valor: 100.1, data: '2026-12-10', pago: false, parcela: null,
  origem: 'avulso', idOriginal: '1', modo: 'avulsa', contaBancariaId: 'c1', categoriaId: 'k1', formaPagamento: null, ...o,
});

describe('quem pode ser selecionado', () => {
  it('despesa lançada à mão e não paga', () => {
    expect(podeSelecionar(mov())).toBe(true);
    expect(podeSelecionar(mov({ pago: true }))).toBe(false);
    expect(podeSelecionar(mov({ tipo: 'receita' }))).toBe(false);
    expect(podeSelecionar(mov({ origem: 'cartao_fatura' }))).toBe(false);
  });
});

describe('seleção', () => {
  it('liga e desliga sem mexer no conjunto original', () => {
    const a = new Set<string>();
    const b = alternarSelecao(a, 'x');
    expect([...b]).toEqual(['x']);
    expect(a.size).toBe(0);
    expect(alternarSelecao(b, 'x').size).toBe(0);
  });
  it('seleciona todas as possíveis da lista', () => {
    const lista = [mov({ id: 'a' }), mov({ id: 'b', pago: true }), mov({ id: 'c', tipo: 'receita' }), mov({ id: 'd' })];
    expect([...idsSelecionaveis(lista)]).toEqual(['a', 'd']);
  });
  it('só conta o que continua visível e ainda pode ser pago', () => {
    const lista = [mov({ id: 'a' }), mov({ id: 'b', pago: true })];
    expect(selecionadasVisiveis(new Set(['a', 'b', 'fora']), lista).map(m => m.id)).toEqual(['a']);
  });
  it('soma sem erro de centavos', () => {
    expect(totalDasSelecionadas([mov({ valor: 0.1 }), mov({ valor: 0.2 })])).toBe(0.3);
    expect(totalDasSelecionadas([])).toBe(0);
  });
  it('converte para o formato do pagar em lote, com o id do servidor', () => {
    expect(paraItemDoLote(mov())).toEqual({
      id: '1', descricao: 'Luz', valor: 100.1, categoriaNome: 'Casa', vencimento: '2026-12-10', contaBancariaId: 'c1', categoriaId: 'k1', observacao: 'obs',
    });
  });
});
