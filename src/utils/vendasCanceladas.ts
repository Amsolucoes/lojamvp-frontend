import type { ItemVenda } from '../types';

// Regras puras de "item cancelado" e de "vendas excluídas" (sem tela, sem rede).

// Itens que ainda valem na venda (o cancelado fica na lista, mas não conta).
export function itensAtivos<T extends { cancelado?: boolean }>(itens: T[]): T[] {
  return itens.filter(i => !i.cancelado);
}

// Quantas linhas valem (para "N item(s)").
export function qtdItensAtivos(itens: { cancelado?: boolean }[]): number {
  return itensAtivos(itens).length;
}

// "cancelado em 03/12 por Maria" (quem fica de fora se o nome não veio).
export function textoDoCancelamento(item: Pick<ItemVenda, 'canceladoEm' | 'canceladoPorNome'>): string {
  const partes: string[] = [];
  if (item.canceladoEm) {
    const d = new Date(item.canceladoEm);
    if (!Number.isNaN(d.getTime())) partes.push(`em ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`);
  }
  if (item.canceladoPorNome) partes.push(`por ${item.canceladoPorNome}`);
  return partes.length ? `Cancelado ${partes.join(' ')}` : 'Cancelado';
}

// Só se cancela item de produto, ainda ativo, quando sobra outro item na venda (se não, exclui-se a venda).
export function podeCancelarItem(itens: { cancelado?: boolean; servicoId?: string | null }[], item: { cancelado?: boolean; servicoId?: string | null }): boolean {
  if (item.cancelado || item.servicoId) return false;
  return qtdItensAtivos(itens) > 1;
}

// Marcar/desmarcar uma venda na seleção; devolve uma nova seleção.
export function alternarSelecao(selecionadas: ReadonlySet<string>, id: string): Set<string> {
  const nova = new Set(selecionadas);
  if (nova.has(id)) nova.delete(id); else nova.add(id);
  return nova;
}

// "Selecionar todas" da página: se todas já estão marcadas, desmarca as da página; senão marca todas.
export function alternarTodasDaPagina(selecionadas: ReadonlySet<string>, idsDaPagina: string[]): Set<string> {
  const nova = new Set(selecionadas);
  const todasMarcadas = idsDaPagina.length > 0 && idsDaPagina.every(id => nova.has(id));
  idsDaPagina.forEach(id => (todasMarcadas ? nova.delete(id) : nova.add(id)));
  return nova;
}

// Resumo do que o lote fez: "3 vendas feitas, 1 não deu".
export interface ResultadoLote { vendaId: string; sucesso: boolean; mensagem: string }
export function resumoDoLote(resultados: ResultadoLote[]): { feitas: number; falhas: ResultadoLote[]; texto: string } {
  const feitas = resultados.filter(r => r.sucesso).length;
  const falhas = resultados.filter(r => !r.sucesso);
  const plural = (n: number) => (n === 1 ? 'venda' : 'vendas');
  const texto = falhas.length === 0
    ? `${feitas} ${plural(feitas)} resolvida${feitas === 1 ? '' : 's'}.`
    : `${feitas} ${plural(feitas)} resolvida${feitas === 1 ? '' : 's'}; ${falhas.length} não ${falhas.length === 1 ? 'pôde' : 'puderam'} ser resolvida${falhas.length === 1 ? '' : 's'}.`;
  return { feitas, falhas, texto };
}

// Dados para recriar o produto de uma venda excluída (nome sem a variação, código e preço).
export function dadosParaRecriarProduto(item: { nomeProduto: string; codigoBarras?: string | null; precoUnitario: number }) {
  const m = item.nomeProduto.match(/^(.*) \([^()]*\)$/);
  return { nome: (m ? m[1] : item.nomeProduto).trim(), codigoBarras: item.codigoBarras ?? '', precoVenda: item.precoUnitario };
}
