// A fatura do cartão aparece na lista de Movimentos como uma conta a pagar: daqui sai o que a janela "Pagar fatura" precisa.
import { dataExtenso } from './conciliacao';
import type { Movimento } from './movimentosNovo';

/** Fatura de cartão ainda em aberto (a única que se paga direto pela lista de Movimentos). */
export const ehFaturaPagavel = (m: Pick<Movimento, 'origem' | 'pago' | 'cartaoId'>) => m.origem === 'cartao_fatura' && !m.pago && !!m.cartaoId;

/** Mês/ano da fatura: o do vencimento, que é a data da linha enquanto ela não foi paga. */
export const referenciaDaFatura = (m: Pick<Movimento, 'data'>) => ({ ano: Number(m.data.slice(0, 4)), mes: Number(m.data.slice(5, 7)) });

/** "Itaú Azul · dez 2026 · vence em 17 dez." (ou "venceu em" quando já passou). */
export function subtituloDoPagamento(cartaoNome: string, vencimento: string, hoje: string): string {
  const [dia, mes] = dataExtenso(vencimento).split(' ');
  return `${cartaoNome} · ${mes} ${vencimento.slice(0, 4)} · ${vencimento.slice(0, 10) < hoje ? 'venceu' : 'vence'} em ${dia} ${mes}.`;
}
