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

export interface LinhaPrevisto { contaBancariaId?: string | null; valor: number; status: string; tipo: 'pagar' | 'receber' }

/** Saldo previsto de cada conta no fim do mês: o saldo de hoje mais o que ainda vai entrar menos o que ainda vai sair (contas lançadas nela). */
export function previstoPorConta(contas: Pick<ContaNova, 'id' | 'saldoAtual'>[], linhas: LinhaPrevisto[]): Record<string, number> {
  const resultado: Record<string, number> = Object.fromEntries(contas.map(c => [c.id, c.saldoAtual]));
  for (const l of linhas) {
    if (l.status === 'pago' || !l.contaBancariaId || !(l.contaBancariaId in resultado)) continue;
    resultado[l.contaBancariaId] += l.tipo === 'receber' ? l.valor : -l.valor;
  }
  for (const id of Object.keys(resultado)) resultado[id] = Math.round(resultado[id] * 100) / 100;
  return resultado;
}

export interface CategoriaLista { id: string; nome: string; tipo: string; icone?: string | null }
/** Categorias de despesa e de receita para a lista da aba Contas (as "ambas" entram nas duas), em ordem alfabética. */
export function categoriasPorTipo(cats: CategoriaLista[]): { despesas: CategoriaLista[]; receitas: CategoriaLista[] } {
  const ordenar = (l: CategoriaLista[]) => [...l].sort((a, b) => a.nome.localeCompare(b.nome));
  return {
    despesas: ordenar(cats.filter(c => c.tipo === 'pagar' || c.tipo === 'ambos')),
    receitas: ordenar(cats.filter(c => c.tipo === 'receber' || c.tipo === 'ambos')),
  };
}
