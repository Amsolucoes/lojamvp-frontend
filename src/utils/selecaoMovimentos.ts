// Escolher várias contas na lista de Movimentos para pagar de uma vez (novo financeiro, celular).
import type { Movimento } from './movimentosNovo';

/** Despesa lançada à mão e ainda não paga (compras de cartão e vendas a prazo têm outro caminho). */
export const podeSelecionar = (m: Pick<Movimento, 'tipo' | 'origem' | 'pago'>) => m.tipo === 'despesa' && m.origem === 'avulso' && !m.pago;

export function alternarSelecao(selecionadas: ReadonlySet<string>, id: string): Set<string> {
  const novo = new Set(selecionadas);
  if (novo.has(id)) novo.delete(id); else novo.add(id);
  return novo;
}

/** Tudo o que dá para selecionar na lista que está na tela. */
export const idsSelecionaveis = (lista: Movimento[]): Set<string> => new Set(lista.filter(podeSelecionar).map(m => m.id));

/** Só o que ainda está na lista (um filtro novo pode esconder o que foi marcado). */
export const selecionadasVisiveis = (selecionadas: ReadonlySet<string>, lista: Movimento[]): Movimento[] =>
  lista.filter(m => selecionadas.has(m.id) && podeSelecionar(m));

export const totalDasSelecionadas = (itens: Pick<Movimento, 'valor'>[]) => Math.round(itens.reduce((s, m) => s + m.valor, 0) * 100) / 100;

/** No formato que a janela de pagar em lote já conhece. */
export function paraItemDoLote(m: Movimento) {
  return {
    id: m.idOriginal, descricao: m.descricao, valor: m.valor, categoriaNome: m.categoria, vencimento: m.data,
    contaBancariaId: m.contaBancariaId, categoriaId: m.categoriaId, observacao: m.observacao,
  };
}
