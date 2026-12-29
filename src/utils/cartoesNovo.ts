// Regras da aba Cartões do novo financeiro (celular).

export interface CartaoNovo {
  id: string; nome: string; limite: number; diaFechamento: number; diaVencimento: number;
  contaBancariaId: string; ativo: boolean; bandeira?: string | null;
}
export interface ResumoCartao { usado: number; disponivel: number; qtdCompras: number; status: string }

export interface ItemFatura {
  id: string; descricao: string; valor: number; dataCompra: string; categoriaNome: string | null;
  observacao: string | null; numeroParcela: number | null; totalParcelas: number | null; ehJurosRotativo?: boolean;
}
export interface ParcelaFinanciamento {
  id: string; descricao: string; valor: number; vencimento: string; observacao: string | null;
  numeroParcela: number | null; totalParcelas: number | null;
}
export interface AntecipadoFatura { id: string; valor: number; data: string; observacao: string | null }
export type StatusFatura = 'pendente' | 'parcial' | 'pago' | 'financiada';
export interface FaturaNova {
  vencimento: string; total: number; restante?: number; totalAntecipado?: number; status: StatusFatura | string;
  itens: ItemFatura[]; antecipados?: AntecipadoFatura[]; parcelasFinanciamento?: ParcelaFinanciamento[];
}
export interface ReferenciasFatura { aberta: { ano: number; mes: number }; fechada: { ano: number; mes: number; total: number; status: string } }

/** Quanto do limite já foi usado, de 0 a 100 (sem limite cadastrado: 0). */
export function percentualUsado(usado: number, limite: number): number {
  if (!(limite > 0)) return 0;
  return Math.max(0, Math.min(100, Math.round((usado / limite) * 100)));
}

export const ROTULO_STATUS_FATURA: Record<string, string> = { pendente: 'Pendente', parcial: 'Parcial', pago: 'Paga', financiada: 'Parcelada' };
export const rotuloStatusFatura = (s: string) => ROTULO_STATUS_FATURA[s] ?? 'Pendente';

const indiceMes = (ano: number, mes: number) => ano * 12 + mes;

/**
 * Fatura que ainda está aberta (recebendo compras) ou que é de um mês à frente não pode ser paga.
 * Com as referências do servidor vale a fechada; sem elas, só até o mês de hoje.
 */
export function podePagarFatura(ano: number, mes: number, refs: ReferenciasFatura | null, hoje: { ano: number; mes: number }): boolean {
  const limite = refs?.fechada ? refs.fechada : hoje;
  return indiceMes(ano, mes) <= indiceMes(limite.ano, limite.mes);
}

/** Linha única da fatura (compras e parcelas de financiamento), da mais recente para a mais antiga. */
export interface LinhaFatura { id: string; descricao: string; valor: number; data: string; parcela: string | null; categoria: string | null; observacao: string | null; juros: boolean }

export function linhasDaFatura(f: Pick<FaturaNova, 'itens' | 'parcelasFinanciamento'>): LinhaFatura[] {
  const parcela = (n: number | null, t: number | null) => (n && t ? `${n}/${t}` : null);
  const compras = f.itens.map(i => ({
    id: i.id, descricao: i.descricao, valor: i.valor, data: i.dataCompra.slice(0, 10), parcela: parcela(i.numeroParcela, i.totalParcelas),
    categoria: i.categoriaNome, observacao: i.observacao, juros: !!i.ehJurosRotativo,
  }));
  const financ = (f.parcelasFinanciamento ?? []).map(p => ({
    id: p.id, descricao: p.descricao, valor: p.valor, data: p.vencimento.slice(0, 10), parcela: parcela(p.numeroParcela, p.totalParcelas),
    categoria: 'Parcelamento da fatura', observacao: p.observacao, juros: false,
  }));
  return [...compras, ...financ].sort((a, b) => b.data.localeCompare(a.data));
}

/** "dia 10" / "10/01" do vencimento. */
export function vencimentoCurto(iso: string): string {
  return iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '';
}
