// Regras do kit promocional na tela (o servidor confere tudo de novo; aqui é só para avisar cedo e mostrar números).
export interface ItemDoKit {
  produtoId: string;
  quantidade: number;
}

export const MINIMO_DE_ITENS_DO_KIT = 2;

// Soma dos preços dos itens do kit (cada preço × quantidade), para comparar com o preço fixo do kit
export function somaPrecosDoKit(itens: ItemDoKit[], precoDe: (id: string) => number): number {
  return itens.reduce((s, i) => s + precoDe(i.produtoId) * (Number(i.quantidade) || 0), 0);
}

// Quantos kits dá para montar com o estoque atual dos itens: o menor "estoque ÷ quantidade", arredondado para baixo
// (o mesmo produto em duas linhas soma a quantidade; kit sem itens não tem o que vender)
export function estoqueDoKit(itens: ItemDoKit[], estoqueDe: (id: string) => number): number {
  const porProduto = new Map<string, number>();
  for (const i of itens) porProduto.set(i.produtoId, (porProduto.get(i.produtoId) ?? 0) + (Number(i.quantidade) || 0));
  if (porProduto.size === 0) return 0;
  return Math.min(...[...porProduto].map(([id, q]) => (q > 0 ? Math.max(0, Math.floor(estoqueDe(id) / q)) : 0)));
}

// Mensagem de erro da lista de itens do kit, ou null quando está válida
export function validarItensDoKit(itens: ItemDoKit[]): string | null {
  if (itens.length < MINIMO_DE_ITENS_DO_KIT) return 'O kit precisa ter pelo menos 2 itens.';
  if (itens.some(i => !i.produtoId)) return 'Escolha o produto de cada item do kit.';
  if (itens.some(i => !(Number(i.quantidade) >= 1) || !Number.isInteger(Number(i.quantidade)))) {
    return 'A quantidade de cada item do kit deve ser um número inteiro maior que zero.';
  }
  return null;
}

// Desconto do kit em relação aos itens comprados separados (null quando não há como comparar)
export function descontoDoKit(precoKit: number, somaItens: number): { valor: number; percentual: number } | null {
  if (!(precoKit > 0) || !(somaItens > 0)) return null;
  return { valor: somaItens - precoKit, percentual: Math.round((1 - precoKit / somaItens) * 100) };
}

// ── Edição da lista de itens (sem mexer na lista original) ──
export function adicionarItemDoKit(itens: ItemDoKit[]): ItemDoKit[] {
  return [...itens, { produtoId: '', quantidade: 1 }];
}

export function removerItemDoKit(itens: ItemDoKit[], indice: number): ItemDoKit[] {
  return itens.filter((_, i) => i !== indice);
}

export function trocarProdutoDoItem(itens: ItemDoKit[], indice: number, produtoId: string): ItemDoKit[] {
  return itens.map((item, i) => (i === indice ? { ...item, produtoId } : item));
}

// Campo vazio vira 0 (a validação avisa antes de salvar)
export function trocarQuantidadeDoItem(itens: ItemDoKit[], indice: number, texto: string): ItemDoKit[] {
  return itens.map((item, i) => (i === indice ? { ...item, quantidade: texto === '' ? 0 : Number(texto) } : item));
}
