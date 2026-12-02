// Sufixo da quantidade conforme o tipo de venda do produto: "un." (padrão), "par"/"pares" (venda por par, como brincos) ou "kit"/"kits".
export function sufixoUnidade(tipoVenda: string | undefined | null, qtd: number): string {
  if (tipoVenda === 'par') return qtd === 1 ? 'par' : 'pares';
  if (tipoVenda === 'kit') return qtd === 1 ? 'kit' : 'kits';
  return 'un.';
}
