// Sufixo da quantidade conforme o tipo de venda do produto: "un." (padrão), "par"/"pares" (venda por par, como brincos) ou "kit"/"kits".
export function sufixoUnidade(tipoVenda: string | undefined | null, qtd: number): string {
  if (tipoVenda === 'par') return qtd === 1 ? 'par' : 'pares';
  if (tipoVenda === 'kit') return qtd === 1 ? 'kit' : 'kits';
  return 'un.';
}

// Soma dos preços dos itens do kit (cada preço × quantidade), para comparar com o preço fixo do kit
export function somaPrecosDoKit(itens: { produtoId: string; quantidade: number }[], precoDe: (id: string) => number): number {
  return itens.reduce((s, i) => s + precoDe(i.produtoId) * (Number(i.quantidade) || 0), 0);
}

// Quantos kits dá para montar com o estoque atual dos itens (o menor "estoque ÷ quantidade", arredondado para baixo; o mesmo produto em duas linhas soma)
export function estoqueDoKit(itens: { produtoId: string; quantidade: number }[], estoqueDe: (id: string) => number): number {
  const porProduto = new Map<string, number>();
  for (const i of itens) porProduto.set(i.produtoId, (porProduto.get(i.produtoId) ?? 0) + (Number(i.quantidade) || 0));
  if (porProduto.size === 0) return 0;
  return Math.min(...[...porProduto].map(([id, q]) => (q > 0 ? Math.max(0, Math.floor(estoqueDe(id) / q)) : 0)));
}
