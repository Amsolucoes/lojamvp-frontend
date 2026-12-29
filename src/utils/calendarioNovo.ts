// Calendário dos movimentos do mês (novo financeiro, celular).
import { valorComSinal, type Movimento } from './movimentosNovo';

export interface DiaDoCalendario { dia: number; iso: string }
const dois = (n: number) => String(n).padStart(2, '0');

/** Semanas do mês (domingo a sábado); os dias fora do mês vêm como `null`. */
export function semanasDoMes(ano: number, mes: number): (DiaDoCalendario | null)[][] {
  const primeiro = new Date(ano, mes, 1).getDay();
  const total = new Date(ano, mes + 1, 0).getDate();
  const celulas: (DiaDoCalendario | null)[] = [
    ...Array.from({ length: primeiro }, () => null),
    ...Array.from({ length: total }, (_, i) => ({ dia: i + 1, iso: `${ano}-${dois(mes + 1)}-${dois(i + 1)}` })),
  ];
  while (celulas.length % 7 !== 0) celulas.push(null);
  return Array.from({ length: celulas.length / 7 }, (_, s) => celulas.slice(s * 7, s * 7 + 7));
}

export interface PontoDoDia { tipo: 'entrada' | 'saida'; realizado: boolean }

/** Até 3 pontinhos do dia: verde entra, vermelho sai; cheio = já aconteceu, vazado = previsto. */
export function pontosDoDia(movs: Movimento[], iso: string): PontoDoDia[] {
  return movs.filter(m => m.data === iso).slice(0, 3).map(m => ({ tipo: m.tipo === 'receita' ? 'entrada' : 'saida', realizado: m.pago }));
}

export const movimentosDoDia = (movs: Movimento[], iso: string) => movs.filter(m => m.data === iso);

export const saldoDoDia = (movs: Movimento[]) => Math.round(movs.reduce((s, m) => s + valorComSinal(m), 0) * 100) / 100;

/** Dia que abre selecionado: hoje, se estiver no mês mostrado; senão o dia 1. */
export function diaInicialDoCalendario(ano: number, mes: number, hoje: string): string {
  const prefixo = `${ano}-${dois(mes + 1)}`;
  return hoje.startsWith(prefixo) ? hoje : `${prefixo}-01`;
}
