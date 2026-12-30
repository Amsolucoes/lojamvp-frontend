// Contas da tela Início do novo financeiro (celular): o que já aconteceu, atrasos e os cartões de pendências.
import { totalEmAberto, type ResumoMensal } from './resumoMes';

/** Quanto do movimento do mês (a pagar + a receber) já aconteceu, de 0 a 100. */
export function andamentoDoMes(r?: ResumoMensal | null): { feito: number; falta: number } {
  const feito = (r?.pagar?.totalPago ?? 0) + (r?.receber?.totalPago ?? 0);
  const total = feito + totalEmAberto(r?.pagar) + totalEmAberto(r?.receber);
  const pct = total > 0 ? Math.round((feito / total) * 100) : 0;
  return { feito: pct, falta: 100 - pct };
}

/** Contas atrasadas do mês: quantas e quanto, a pagar e a receber. */
export function atrasosDoMes(r?: ResumoMensal | null) {
  const qtdPagar = r?.pagar?.qtdVencido ?? 0, qtdReceber = r?.receber?.qtdVencido ?? 0;
  return { qtd: qtdPagar + qtdReceber, qtdPagar, qtdReceber, pagar: r?.pagar?.totalVencido ?? 0, receber: r?.receber?.totalVencido ?? 0 };
}

export interface BlocoMes { rotulo: string; valor: number }
/** Os dois quadrados do topo: mês passado mostra o que foi recebido/pago; os outros, o que ainda falta. */
export function blocosDoMes(r: ResumoMensal | null | undefined, passado: boolean): { receber: BlocoMes; pagar: BlocoMes } {
  return passado
    ? { receber: { rotulo: 'Recebido', valor: r?.receber?.totalPago ?? 0 }, pagar: { rotulo: 'Pago', valor: r?.pagar?.totalPago ?? 0 } }
    : { receber: { rotulo: 'A receber', valor: totalEmAberto(r?.receber) }, pagar: { rotulo: 'A pagar', valor: totalEmAberto(r?.pagar) } };
}

export interface CartaoPendencia {
  chave: string; titulo: string; valor: number; qtd: number; sub: string; tom: 'verm' | 'verde' | 'neutro';
}
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Cartões de "Pendências e alertas" de despesas e receitas (o mês passado mostra o que já foi pago/recebido). */
export function pendenciasDeDespesaEReceita(r: ResumoMensal | null | undefined, passado: boolean, mesNome: string): CartaoPendencia[] {
  if (passado) {
    return [
      { chave: 'despesas', titulo: 'Despesas pagas', valor: r?.pagar?.totalPago ?? 0, qtd: r?.pagar?.qtdPago ?? 0, sub: `em ${mesNome}`, tom: 'verm' },
      { chave: 'receitas', titulo: 'Receitas recebidas', valor: r?.receber?.totalPago ?? 0, qtd: r?.receber?.qtdPago ?? 0, sub: `em ${mesNome}`, tom: 'verde' },
    ];
  }
  const sub = (qtdAtrasada: number) => (qtdAtrasada > 0 ? plural(qtdAtrasada, 'atrasada', 'atrasadas') : 'nada atrasado');
  return [
    { chave: 'despesas', titulo: 'Despesas pendentes', valor: totalEmAberto(r?.pagar), qtd: (r?.pagar?.qtdPendente ?? 0) + (r?.pagar?.qtdVencido ?? 0), sub: sub(r?.pagar?.qtdVencido ?? 0), tom: 'verm' },
    { chave: 'receitas', titulo: 'Receitas pendentes', valor: totalEmAberto(r?.receber), qtd: (r?.receber?.qtdPendente ?? 0) + (r?.receber?.qtdVencido ?? 0), sub: sub(r?.receber?.qtdVencido ?? 0), tom: 'verde' },
  ];
}

/** Cartão "Pagar várias contas": o que já venceu ou vence hoje. */
export function pendenciaPagarVarias(vencidoPagar: { total: number; qtd: number }, venceHoje: { total: number; qtd: number }): CartaoPendencia {
  const qtd = vencidoPagar.qtd + venceHoje.qtd;
  return { chave: 'lote', titulo: 'Pagar várias contas', valor: vencidoPagar.total + venceHoje.total, qtd, sub: qtd > 0 ? 'vencidas ou que vencem hoje' : 'toque para escolher', tom: 'neutro' };
}

/** Cartão do planejamento: % do limite usado e quantas categorias passaram. */
export function pendenciaPlanejamento(percentual: number, passaram: number): { titulo: string; valor: string; sub: string; tom: 'verm' | 'verde' } {
  return {
    titulo: 'Planejamento', valor: `${percentual}%`, tom: passaram > 0 ? 'verm' : 'verde',
    sub: passaram > 0 ? `${plural(passaram, 'categoria passou', 'categorias passaram')} do limite` : 'do planejado, tudo no limite',
  };
}
