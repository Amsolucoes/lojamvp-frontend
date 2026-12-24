// Cálculos da tela inicial do Financeiro no celular (mês escolhido no topo).

export interface TotaisTipo {
  totalPago: number; qtdPago: number;
  totalPendente: number; qtdPendente: number;
  totalVencido: number; qtdVencido: number;
}

export interface ResumoMensal {
  pagar: TotaisTipo;
  receber: TotaisTipo;
  previsao?: { saldoPrevisto?: number; receitaPrevista?: number; despesaPrevista?: number } | null;
}

export const MESES_NOME = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/** Anda `delta` meses a partir de (mes 0-11, ano), virando o ano quando preciso. */
export function navegarMes(mes: number, ano: number, delta: number): { mes: number; ano: number } {
  const total = ano * 12 + mes + delta;
  return { mes: ((total % 12) + 12) % 12, ano: Math.floor(total / 12) };
}

/** Total ainda em aberto (pendente + vencido) de um tipo. */
export function totalEmAberto(t?: TotaisTipo | null): number {
  return (t?.totalPendente ?? 0) + (t?.totalVencido ?? 0);
}

/** Saldo do mês: usa a previsão do servidor; sem ela, receber - pagar (tudo do mês). */
export function saldoDoMes(r?: ResumoMensal | null): number {
  if (!r) return 0;
  const previsto = r.previsao?.saldoPrevisto;
  if (typeof previsto === 'number') return previsto;
  const receber = (r.receber?.totalPago ?? 0) + totalEmAberto(r.receber);
  const pagar = (r.pagar?.totalPago ?? 0) + totalEmAberto(r.pagar);
  return receber - pagar;
}
