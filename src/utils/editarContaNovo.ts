// Criar e editar conta bancária, ajustar o saldo e desativar/reativar, no novo financeiro (celular).
import type { ContaNova } from './contasNovo';

export interface FormConta { nome: string; saldoInicial: number; banco: string; limite: number }

export const formContaVazio = (): FormConta => ({ nome: '', saldoInicial: 0, banco: '', limite: 0 });

export const formDaConta = (c: ContaNova & { saldoInicial?: number }): FormConta => ({
  nome: c.nome, saldoInicial: c.saldoInicial ?? 0, banco: c.banco ?? '', limite: c.limite ?? 0,
});

export function erroDaConta(f: FormConta): string | null {
  if (!f.nome.trim()) return 'Dê um nome à conta.';
  if (f.limite < 0) return 'O cheque especial não pode ser negativo.';
  return null;
}

export const montarConta = (f: FormConta) => ({ nome: f.nome.trim(), saldoInicial: f.saldoInicial, banco: f.banco || null, limite: f.limite });

// ---------- Ajustar o saldo ----------
export type TipoAjuste = 'entrada' | 'saida' | 'ajuste';
export const ROTULO_AJUSTE: Record<TipoAjuste, string> = { entrada: 'Entrada', saida: 'Saída', ajuste: 'Definir saldo' };

export interface FormAjuste { tipo: TipoAjuste; valor: number; novoSaldo: number; observacao: string }

export const formAjusteVazio = (saldoAtual: number): FormAjuste => ({ tipo: 'entrada', valor: 0, novoSaldo: saldoAtual, observacao: '' });

/** Como o saldo fica depois do ajuste (para mostrar antes de salvar). */
export function saldoDepoisDoAjuste(f: FormAjuste, saldoAtual: number): number {
  const centavos = (n: number) => Math.round(n * 100) / 100;
  if (f.tipo === 'ajuste') return centavos(f.novoSaldo);
  return centavos(f.tipo === 'entrada' ? saldoAtual + f.valor : saldoAtual - f.valor);
}

export function erroDoAjuste(f: FormAjuste, saldoAtual: number): string | null {
  if (f.tipo === 'ajuste') return saldoDepoisDoAjuste(f, saldoAtual) === Math.round(saldoAtual * 100) / 100 ? 'O saldo informado é igual ao atual.' : null;
  return f.valor > 0 ? null : 'Informe o valor.';
}

export const montarAjuste = (f: FormAjuste) => ({
  tipo: f.tipo, valor: f.tipo === 'ajuste' ? null : f.valor, novoSaldo: f.novoSaldo, observacao: f.observacao.trim() || null,
});
