// Regras puras do "Pagar em lote" do Financeiro: desconto, juros, multa e taxa (todos opcionais, em R$).
// O que sai da conta = soma das contas − desconto + juros + multa + taxa. No cartão não há desconto.

export interface Ajustes { desconto: number; juros: number; multa: number; taxa: number; }
export type FormaLote = 'conta' | 'cartao';

export const AJUSTES_ZERADOS: Ajustes = { desconto: 0, juros: 0, multa: 0, taxa: 0 };

const centavos = (n: number) => Math.round(n * 100) / 100;
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/ /g, ' ');

export const totalDosAcrescimos = (a: Ajustes) => centavos(a.juros + a.multa + a.taxa);

// No cartão o desconto não vale (o servidor também recusa): ele é ignorado
export const descontoNaForma = (a: Ajustes, forma: FormaLote) => (forma === 'conta' ? a.desconto : 0);

export const totalAPagar = (totalDasContas: number, a: Ajustes, forma: FormaLote) =>
  centavos(totalDasContas - descontoNaForma(a, forma) + totalDosAcrescimos(a));

// Primeira mensagem de erro (ou null). Os campos de moeda nunca ficam negativos, mas o pedido é conferido do mesmo jeito.
export function validarAjustes(totalDasContas: number, a: Ajustes, forma: FormaLote): string | null {
  const ruim = (n: number) => !(n >= 0);
  if (ruim(a.juros)) return 'O juros não pode ser negativo.';
  if (ruim(a.multa)) return 'A multa não pode ser negativa.';
  if (ruim(a.taxa)) return 'A taxa não pode ser negativa.';
  if (ruim(a.desconto)) return 'O desconto não pode ser negativo.';
  if (descontoNaForma(a, forma) > centavos(totalDasContas)) return `O desconto não pode ser maior que o valor das contas (${brl(totalDasContas)}).`;
  return null;
}

export interface DadosDoPedido {
  ids: string[];
  forma: FormaLote;
  contaId: string;
  cartaoId: string;
  parcelas: number;
  data: string;
  formaPagamento: string;
  ajustes: Ajustes;
  partes?: { contaId: string; valor: string }[];   // divisão do pagamento em mais de uma conta (só forma "conta")
}

// Corpo do POST /api/financeiro/lancamentos/pagar-lote: só vão os campos maiores que zero
export function montarPedidoPagarLote(d: DadosDoPedido) {
  const dividindo = d.forma === 'conta' && !!d.partes && d.partes.length > 0;
  const desconto = centavos(descontoNaForma(d.ajustes, d.forma));
  const opcionais = { desconto, juros: centavos(d.ajustes.juros), multa: centavos(d.ajustes.multa), taxa: centavos(d.ajustes.taxa) };
  return {
    ids: d.ids,
    forma: d.forma,
    contaBancariaId: d.forma === 'conta' && !dividindo ? d.contaId : null,
    ...(dividindo ? { divisoes: d.partes!.map(p => ({ contaBancariaId: p.contaId, valor: Number(p.valor.replace(',', '.')) })) } : {}),
    cartaoId: d.forma === 'cartao' ? d.cartaoId : null,
    parcelas: d.parcelas,
    data: d.data,
    ...Object.fromEntries(Object.entries(opcionais).filter(([, v]) => v > 0)),
    ...(d.forma === 'conta' && d.formaPagamento ? { formaPagamento: d.formaPagamento } : {}),
  } as Record<string, unknown> & { contaBancariaId: string | null; divisoes?: { contaBancariaId: string; valor: number }[] };
}

// Complemento da mensagem de sucesso: " (desconto de R$ 10,00 + R$ 3,00 de juros ...)"; vazio quando não há ajuste
export function textoDosAjustes(a: Ajustes, forma: FormaLote): string {
  const itens = [
    descontoNaForma(a, forma) > 0 ? `desconto de ${brl(a.desconto)}` : '',
    a.juros > 0 ? `${brl(a.juros)} de juros` : '',
    a.multa > 0 ? `${brl(a.multa)} de multa` : '',
    a.taxa > 0 ? `${brl(a.taxa)} de taxa` : '',
  ].filter(Boolean);
  return itens.length ? ` (${itens.join(' + ')})` : '';
}

// ── Editar o valor de uma conta dentro do "Pagar conta" ────────────────────────
export interface ItemEditavel {
  id: string;
  descricao: string;
  categoriaId?: string | null;
  contaBancariaId?: string | null;
  vencimento: string;
  observacao?: string | null;
}

// Corpo do PUT /api/financeiro/lancamentos/{id}?modo=unica que troca só o valor, mantendo o resto da conta como está.
export function montarEdicaoDeValor(item: ItemEditavel, novoValor: number, contaPadrao: string): { erro: string } | { corpo: Record<string, unknown> } {
  if (!(novoValor > 0)) return { erro: 'Informe um valor maior que zero.' };
  const contaBancariaId = item.contaBancariaId || contaPadrao;
  if (!contaBancariaId) return { erro: 'Escolha a conta bancária antes de editar o valor.' };
  return {
    corpo: {
      descricao: item.descricao,
      categoriaId: item.categoriaId || null,
      contaBancariaId,
      valor: centavos(novoValor),
      vencimento: (item.vencimento ?? '').slice(0, 10),
      observacao: item.observacao || null,
    },
  };
}

// Converte um lançamento da lista para o item que o modal "Pagar conta" recebe (inclui o que é preciso para editar o valor).
export function paraItemDoLote(l: {
  id: string; descricao: string; valor: number; categoriaNome: string | null; vencimento: string;
  contaBancariaId?: string | null; categoriaId?: string | null; observacao?: string | null;
}) {
  return {
    id: l.id, descricao: l.descricao, valor: l.valor, categoriaNome: l.categoriaNome, vencimento: l.vencimento,
    contaBancariaId: l.contaBancariaId, categoriaId: l.categoriaId, observacao: l.observacao,
  };
}

// Forma de pagamento enviada ao criar um lançamento: só vale quando ele já nasce pago; vazio vira null.
export function formaDoLancamento(jaPago: boolean, forma: string): string | null {
  return jaPago && forma ? forma : null;
}
