// Movimentações de uma conta bancária (transferências, entradas, saídas e ajustes de saldo).

export interface MovimentacaoConta {
  id: string;
  data: string;                          // ISO
  tipo: 'entrada' | 'saida' | 'ajuste';
  valor: number;                         // com sinal: entrada +, saída −, ajuste = diferença
  descricao: string | null;
  transferencia: boolean;
  origem?: 'ajuste' | 'lancamento' | 'fatura';  // de onde vem: ajuste gravado na conta, conta paga/recebida ou pagamento de fatura
}

export interface PaginaMovimentacoes {
  total: number;
  itens: MovimentacaoConta[];
  totalEntradas?: number;   // do mês/filtro inteiro, não só da página
  totalSaidas?: number;
}

/** Mês filtrado (mes 0-11). `null` = todas as movimentações. */
export interface PeriodoMovimentacoes { mes: number; ano: number; }

/** O mês de referência inicial: sempre o mês de hoje. */
export function mesDeReferencia(hoje: Date = new Date()): PeriodoMovimentacoes {
  return { mes: hoje.getMonth(), ano: hoje.getFullYear() };
}

export function mesmoPeriodo(a: PeriodoMovimentacoes | null, b: PeriodoMovimentacoes | null): boolean {
  if (a === null || b === null) return a === b;
  return a.mes === b.mes && a.ano === b.ano;
}

/** Endereço da consulta: com período manda ano e mês (1-12) juntos; sem período traz tudo. */
export function urlDeMovimentacoes(contaId: string, periodo: PeriodoMovimentacoes | null, pagina: number, porPagina: number): string {
  const filtro = periodo ? `&ano=${periodo.ano}&mes=${periodo.mes + 1}` : '';
  return `/api/financeiro/contas/${contaId}/movimentacoes?pagina=${pagina}&porPagina=${porPagina}${filtro}`;
}

/** Nome curto do tipo de movimentação, para a lista. */
export function rotuloDaMovimentacao(m: Pick<MovimentacaoConta, 'tipo' | 'transferencia' | 'origem'>): string {
  if (m.transferencia) return 'Transferência';
  if (m.origem === 'fatura') return 'Fatura';
  if (m.origem === 'lancamento') return m.tipo === 'entrada' ? 'Recebimento' : 'Pagamento';
  if (m.tipo === 'entrada') return 'Entrada';
  if (m.tipo === 'saida') return 'Saída';
  return 'Ajuste de saldo';
}

/** "Transferência · repasse" — sem repetir o tipo quando a descrição já começa com ele ("Transferência para Nubank"). */
export function tituloDaMovimentacao(m: Pick<MovimentacaoConta, 'tipo' | 'transferencia' | 'descricao' | 'origem'>): string {
  const rotulo = rotuloDaMovimentacao(m);
  const desc = (m.descricao ?? '').trim();
  if (!desc) return rotulo;
  if (m.origem === 'fatura') return desc;
  return desc.toLowerCase().startsWith(rotulo.toLowerCase()) ? desc : `${rotulo} · ${desc}`;
}

/** Verde para dinheiro que entrou, vermelho para o que saiu, neutro para valor zero. */
export function corDaMovimentacao(valor: number): string {
  if (valor > 0) return 'var(--green)';
  if (valor < 0) return 'var(--red)';
  return 'var(--text-1)';
}

/** Junta a página nova ao que já está na tela, sem repetir itens (mesmo id). */
export function juntarPaginas(atuais: MovimentacaoConta[], novos: MovimentacaoConta[]): MovimentacaoConta[] {
  const vistos = new Set(atuais.map(m => m.id));
  return [...atuais, ...novos.filter(m => !vistos.has(m.id))];
}

/** Validação do formulário de transferência. Devolve a mensagem de erro ou null se estiver ok. */
export function erroDaTransferencia(f: { contaOrigemId: string; contaDestinoId: string; valor: string; data: string }, hoje: string, registrar: boolean): string | null {
  if (!f.contaOrigemId || !f.contaDestinoId) return 'Escolha as duas contas.';
  if (f.contaOrigemId === f.contaDestinoId) return 'Escolha contas diferentes.';
  if (!f.valor || Number.parseFloat(f.valor) <= 0) return 'Informe um valor válido.';
  if (registrar && !f.data) return 'Informe a data da transferência.';
  if (registrar && f.data > hoje) return 'A data da transferência não pode ser no futuro.';
  return null;
}
