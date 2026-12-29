// Cores e textos do visual do novo financeiro (celular), como no protótipo.
import { BANCOS } from './bancos';
import { diasDeAtraso, situacaoDe, type Movimento } from './movimentosNovo';

export const COR_PADRAO_CARTAO = '#3b4a6b';

/** Cor da marca do banco (ou uma cor neutra quando a conta não tem banco). */
export function corDoBanco(bancoId?: string | null): string {
  return BANCOS.find(b => b.id === bancoId)?.cor ?? COR_PADRAO_CARTAO;
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const cheio = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  return [parseInt(cheio.slice(0, 2), 16), parseInt(cheio.slice(2, 4), 16), parseInt(cheio.slice(4, 6), 16)];
}

/** Branco em cor escura e preto em cor clara (banco amarelo, por exemplo), para o texto do cartão continuar legível. */
export function corDoTexto(hex: string): '#ffffff' | '#111111' {
  const [r, g, b] = rgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? '#111111' : '#ffffff';
}

/** Escurece uma cor (fator de 0 a 1) para o degradê do cartão. */
export function escurecer(hex: string, fator: number): string {
  const [r, g, b] = rgb(hex).map(v => Math.max(0, Math.round(v * (1 - fator))));
  return `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

export const fundoDoCartao = (hex: string) => `linear-gradient(135deg, ${hex}, ${escurecer(hex, 0.28)})`;

export type ClasseIcone = 'ent' | 'sai' | 'prev' | 'atr';

/** Cor do ícone redondo: previsto fica tracejado, atrasado vermelho tracejado, realizado verde (entra) ou vermelho (sai). */
export function classeDoIcone(m: Pick<Movimento, 'tipo' | 'pago' | 'data'>, hoje: string): ClasseIcone {
  const s = situacaoDe({ ...m } as Movimento, hoje);
  if (s === 'atrasado') return 'atr';
  if (s !== 'pago') return 'prev';
  return m.tipo === 'receita' ? 'ent' : 'sai';
}

export interface TextoSituacao { texto: string; tom: 'a' | 'p' | 'r' }

/** "Atrasado 3 dias" (vermelho), "Vence hoje"/"Previsto" (amarelo) ou "Realizado" (verde). */
export function textoDaSituacao(m: Movimento, hoje: string): TextoSituacao {
  const s = situacaoDe(m, hoje);
  if (s === 'pago') return { texto: 'Realizado', tom: 'r' };
  if (s === 'atrasado') { const d = diasDeAtraso(m, hoje); return { texto: `Atrasado ${d} ${d === 1 ? 'dia' : 'dias'}`, tom: 'a' }; }
  return { texto: s === 'hoje' ? 'Vence hoje' : 'Previsto', tom: 'p' };
}

/** Marcas depois da situação: parcela e conta fixa. */
export function marcasDoMovimento(m: Pick<Movimento, 'parcela' | 'modo'>): string[] {
  return [...(m.modo === 'fixa' ? ['🔁 Fixa'] : []), ...(m.parcela ? [`Parcela ${m.parcela}`] : [])];
}
