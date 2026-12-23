// Edição de uma conta (pagar/receber) no financeiro: a forma de pagamento só existe para conta que já foi paga.
export interface ContaParaEdicao { status: string; pagoEm: string | null; formaPagamento?: string | null }
export interface FormEdicao {
  contaBancariaId: string; categoriaId: string; categoriaTexto: string; descricao: string;
  valor: string; vencimento: string; observacao: string; formaPagamento: string;
}

export const contaPaga = (c: { status: string; pagoEm: string | null }): boolean => c.status === 'pago' || !!c.pagoEm;

// Forma que aparece preenchida ao abrir a edição ('' = "Não informar")
export const formaNaEdicao = (c: ContaParaEdicao): string => (contaPaga(c) ? (c.formaPagamento ?? '') : '');

// Corpo do PUT /api/financeiro/lancamentos/{id}. A forma só vai se a conta está paga: '' limpa, valor preenchido troca.
export function corpoDaEdicao(f: FormEdicao, c: { status: string; pagoEm: string | null }): Record<string, unknown> {
  return {
    descricao: f.descricao.trim(),
    categoriaId: f.categoriaId || null,
    contaBancariaId: f.contaBancariaId,
    valor: parseFloat(f.valor),
    vencimento: f.vencimento,
    observacao: f.observacao || null,
    ...(contaPaga(c) ? { formaPagamento: f.formaPagamento } : {}),
  };
}
