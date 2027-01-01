// Regras da aba Cartões do novo financeiro (celular).

export interface CartaoNovo {
  id: string; nome: string; limite: number; diaFechamento: number; diaVencimento: number;
  contaBancariaId: string; ativo: boolean; bandeira?: string | null; taxaJurosMensal?: number;
  cor?: string | null;   // escolhida pelo usuário; ausente/nula = automática
}
export interface ResumoCartao { usado: number; disponivel: number; qtdCompras: number; status: string }

export interface ItemFatura {
  id: string; descricao: string; valor: number; dataCompra: string; categoriaNome: string | null;
  observacao: string | null; numeroParcela?: number | null; totalParcelas?: number | null; ehJurosRotativo?: boolean;
  categoriaId?: string | null; modo?: string | null; tags?: string[] | null;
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

/** O servidor pode mandar "TV (2/10)": a parcela já é mostrada à parte, então tira o sufixo da descrição. */
export const semSufixoDeParcela = (descricao: string) => descricao.replace(/\s\(\d+\/\d+\)$/, '');

/** O servidor às vezes só manda o "(2/5)" dentro do nome da compra: lê a parcela dali ("2/5"). */
export function parcelaDoTexto(descricao: string): string | null {
  const m = /\s\((\d+)\/(\d+)\)$/.exec(descricao);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** Linha única da fatura (compras e parcelas de financiamento), da mais recente para a mais antiga. */
export interface LinhaFatura {
  id: string; descricao: string; valor: number; data: string; parcela: string | null; categoria: string | null; observacao: string | null; juros: boolean;
  categoriaId: string | null; modo: string; financiamento: boolean; tags?: string[];
}

export function linhasDaFatura(f: Pick<FaturaNova, 'itens' | 'parcelasFinanciamento'>): LinhaFatura[] {
  const parcela = (n: number | null, t: number | null) => (n && t ? `${n}/${t}` : null);
  const compras = f.itens.map(i => ({
    id: i.id, descricao: semSufixoDeParcela(i.descricao), valor: i.valor, data: i.dataCompra.slice(0, 10), parcela: parcela(i.numeroParcela ?? null, i.totalParcelas ?? null) ?? parcelaDoTexto(i.descricao),
    categoria: i.categoriaNome, observacao: i.observacao, juros: !!i.ehJurosRotativo,
    categoriaId: i.categoriaId ?? null, modo: i.modo ?? 'avulsa', financiamento: false, tags: i.tags ?? [],
  }));
  const financ = (f.parcelasFinanciamento ?? []).map(p => ({
    id: p.id, descricao: p.descricao, valor: p.valor, data: p.vencimento.slice(0, 10), parcela: parcela(p.numeroParcela ?? null, p.totalParcelas ?? null) ?? parcelaDoTexto(p.descricao),
    categoria: 'Parcelamento da fatura', observacao: p.observacao, juros: false,
    categoriaId: null, modo: 'avulsa', financiamento: true, tags: [],
  }));
  return [...compras, ...financ].sort((a, b) => b.data.localeCompare(a.data));
}

/** "dia 10" / "10/01" do vencimento. */
export function vencimentoCurto(iso: string): string {
  return iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '';
}

// ---------- Pagar a fatura: tudo, parte ou parcelar o saldo ----------
export type ModoPagamento = 'total' | 'parcial' | 'parcelado';

export interface FormPagamentoFatura {
  modo: ModoPagamento;
  contaBancariaId: string;   // vazio = não afeta saldo de nenhuma conta
  dataPagamento: string;
  valorPago: number;         // parcial
  valorEntrada: number;      // parcelado (opcional)
  totalParcelas: number;     // parcelado
  primeiraParcela: string;   // parcelado (opcional; vazio = mês seguinte ao vencimento)
  juros: number;             // só no pagamento total: juros/multa pagos junto (vira uma saída à parte no servidor)
}

export function formPagamentoVazio(contaBancariaId: string, hoje: string): FormPagamentoFatura {
  return { modo: 'total', contaBancariaId, dataPagamento: hoje, valorPago: 0, valorEntrada: 0, totalParcelas: 3, primeiraParcela: '', juros: 0 };
}

/** Mensagem do que está errado, ou null. `restante` é o que falta pagar da fatura. */
export function erroDoPagamento(f: FormPagamentoFatura, restante: number, hoje: string): string | null {
  if (!f.dataPagamento) return 'Informe a data do pagamento.';
  if (f.dataPagamento > hoje) return 'A data do pagamento não pode ser no futuro.';
  if (f.modo === 'total' && f.juros < 0) return 'Os juros não podem ser negativos.';
  if (f.modo === 'parcial') {
    if (!(f.valorPago > 0)) return 'Informe quanto vai pagar agora.';
    if (f.valorPago >= restante) return 'Para pagar tudo, use "Pagar tudo".';
  }
  if (f.modo === 'parcelado') {
    if (!(f.totalParcelas >= 2 && f.totalParcelas <= 24)) return 'As parcelas vão de 2 a 24.';
    if (f.valorEntrada < 0 || f.valorEntrada >= restante) return 'A entrada precisa ser menor que o valor da fatura.';
  }
  return null;
}

/** Corpo do POST de pagamento no formato que cada modo usa no servidor. */
export function montarPagamento(f: FormPagamentoFatura): Record<string, unknown> {
  const comum = { contaBancariaId: f.contaBancariaId || null, dataPagamento: f.dataPagamento, naoAfetaSaldo: !f.contaBancariaId };
  if (f.modo === 'parcial') return { modo: 'parcial', valorPago: f.valorPago, ...comum };
  if (f.modo === 'parcelado') return { modo: 'parcelado', totalParcelas: f.totalParcelas, valorEntrada: f.valorEntrada, primeiraParcela: f.primeiraParcela || null, ...comum };
  return f.juros > 0 ? { modo: 'total', juros: f.juros, ...comum } : { modo: 'total', ...comum };
}

/** Quanto sobra para parcelar (fatura menos a entrada) e quanto fica cada parcela, sem juros (o banco informa o valor real). */
export function resumoParcelamento(restante: number, entrada: number, parcelas: number) {
  const saldo = Math.max(0, restante - Math.max(0, entrada));
  return { saldo, porParcela: parcelas > 0 ? Math.round((saldo / parcelas) * 100) / 100 : 0 };
}

// ---------- Adiantar (pagar uma parte antes de fechar a fatura) ----------
export interface FormAntecipado { valor: number; data: string; contaBancariaId: string; observacao: string }

export const formAntecipadoVazio = (contaBancariaId: string, hoje: string): FormAntecipado => ({ valor: 0, data: hoje, contaBancariaId, observacao: '' });

export function erroDoAntecipado(f: FormAntecipado, restante: number, hoje: string): string | null {
  if (!(f.valor > 0)) return 'Informe o valor.';
  if (f.valor > restante) return 'O valor passa do que falta pagar na fatura.';
  if (!f.contaBancariaId) return 'Escolha a conta de onde sai o dinheiro.';
  if (!f.data) return 'Informe a data.';
  if (f.data > hoje) return 'A data não pode ser no futuro.';
  return null;
}

export const montarAntecipado = (f: FormAntecipado) => ({ valor: f.valor, data: f.data, contaBancariaId: f.contaBancariaId, observacao: f.observacao.trim() || null });
