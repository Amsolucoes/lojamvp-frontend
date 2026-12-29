// Regras da aba Contas do novo financeiro (celular).
import type { MovimentacaoConta } from './movimentacoesConta';

export interface ContaNova { id: string; nome: string; saldoAtual: number; ativa: boolean; banco?: string | null; limite: number; saldoInicial?: number }

export type FiltroMovConta = 'todas' | 'entradas' | 'saidas';

/** Soma do saldo das contas ativas. */
export function saldoTotalContas(contas: Pick<ContaNova, 'saldoAtual' | 'ativa'>[]): number {
  return contas.filter(c => c.ativa).reduce((s, c) => s + c.saldoAtual, 0);
}

/** Entradas são os valores positivos (inclui ajuste para cima); saídas, os negativos. */
export function filtrarMovimentacoes(itens: MovimentacaoConta[], filtro: FiltroMovConta): MovimentacaoConta[] {
  if (filtro === 'entradas') return itens.filter(m => m.valor > 0);
  if (filtro === 'saidas') return itens.filter(m => m.valor < 0);
  return itens;
}

/** "29/12" a partir de uma data ISO. */
export function diaMes(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** Quanto do cheque especial está sendo usado (só quando o saldo ficou negativo). */
export function usoDoChequeEspecial(saldo: number, limite: number): number {
  if (!(limite > 0) || saldo >= 0) return 0;
  return Math.min(-saldo, limite);
}
