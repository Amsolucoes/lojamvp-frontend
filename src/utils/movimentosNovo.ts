// Regras da lista de movimentos do novo financeiro (celular): junta contas a pagar e a receber numa lista só.

export type TipoMov = 'despesa' | 'receita';
export type SituacaoMov = 'pago' | 'atrasado' | 'hoje' | 'a_vencer';
export type FiltroTipoMov = 'todas' | 'despesas' | 'receitas';
export type FiltroSituacaoMov = 'tudo' | 'pendentes' | 'realizadas' | 'a_vencer' | 'atrasadas';

export interface Movimento {
  id: string;
  tipo: TipoMov;
  descricao: string;
  observacao: string | null;
  categoria: string | null;
  valor: number;          // sempre positivo; o sinal vem do tipo
  data: string;           // AAAA-MM-DD (pago: dia do pagamento; pendente: vencimento)
  pago: boolean;
  parcela: string | null; // "2/6"
  origem: string;
  idOriginal: string;     // id do lançamento no servidor (o `id` acima leva o tipo na frente)
  modo: string;           // avulsa | parcelada | fixa
  contaBancariaId: string | null;
  categoriaId: string | null;
  formaPagamento: string | null;
  tags?: string[];
  avisar?: boolean;
  cartaoId?: string | null;     // fatura e compras do cartão: de qual cartão
  cartaoNome?: string | null;
}

interface LinhaApi {
  id: string; descricao: string; observacao?: string | null; categoriaNome: string | null;
  valor: number; vencimento: string; status: string; pagoEm: string | null;
  numeroParcela: number | null; totalParcelas: number | null; origem: string;
  modo?: string | null; contaBancariaId?: string | null; categoriaId?: string | null; formaPagamento?: string | null;
  tags?: string[] | null; avisar?: boolean | null; cartaoId?: string | null; cartaoNome?: string | null;
}

const dia = (iso: string) => iso.slice(0, 10);

function deLinha(l: LinhaApi, tipo: TipoMov): Movimento {
  const pago = l.status === 'pago';
  return {
    id: `${tipo}-${l.id}`, tipo, descricao: l.descricao, observacao: l.observacao ?? null,
    categoria: l.categoriaNome, valor: l.valor, data: dia(pago && l.pagoEm ? l.pagoEm : l.vencimento), pago,
    parcela: l.numeroParcela && l.totalParcelas ? `${l.numeroParcela}/${l.totalParcelas}` : null, origem: l.origem,
    idOriginal: l.id, modo: l.modo ?? 'avulsa', contaBancariaId: l.contaBancariaId ?? null, categoriaId: l.categoriaId ?? null,
    formaPagamento: l.formaPagamento ?? null, tags: l.tags ?? [], avisar: l.avisar ?? false,
    cartaoId: l.cartaoId ?? null, cartaoNome: l.cartaoNome ?? null,
  };
}
export const deLinhaPagar = (l: LinhaApi) => deLinha(l, 'despesa');
export const deLinhaReceber = (l: LinhaApi) => deLinha(l, 'receita');

export function situacaoDe(m: Movimento, hoje: string): SituacaoMov {
  if (m.pago) return 'pago';
  if (m.data < hoje) return 'atrasado';
  return m.data === hoje ? 'hoje' : 'a_vencer';
}

/** Valor com sinal: receita positiva, despesa negativa. */
export const valorComSinal = (m: Movimento) => (m.tipo === 'receita' ? m.valor : -m.valor);

export interface FiltrosMov { tipo: FiltroTipoMov; situacao: FiltroSituacaoMov; busca: string }

export function filtrarMovimentos(lista: Movimento[], f: FiltrosMov, hoje: string): Movimento[] {
  const termo = f.busca.trim().toLowerCase();
  return lista.filter(m => {
    if (f.tipo === 'despesas' && m.tipo !== 'despesa') return false;
    if (f.tipo === 'receitas' && m.tipo !== 'receita') return false;
    const s = situacaoDe(m, hoje);
    if (f.situacao === 'pendentes' && s === 'pago') return false;
    if (f.situacao === 'realizadas' && s !== 'pago') return false;
    if (f.situacao === 'a_vencer' && s !== 'a_vencer' && s !== 'hoje') return false;
    if (f.situacao === 'atrasadas' && s !== 'atrasado') return false;
    if (!termo) return true;
    return `${m.descricao} ${m.observacao ?? ''} ${m.categoria ?? ''} ${(m.tags ?? []).map(t => `#${t}`).join(' ')}`.toLowerCase().includes(termo);
  });
}

export function totaisMovimentos(lista: Movimento[]) {
  const entradas = lista.filter(m => m.tipo === 'receita').reduce((s, m) => s + m.valor, 0);
  const saidas = lista.filter(m => m.tipo === 'despesa').reduce((s, m) => s + m.valor, 0);
  return { entradas, saidas, saldo: entradas - saidas };
}

export interface GrupoDia { data: string; itens: Movimento[]; saldo: number }

/** Agrupa por dia (do começo para o fim do mês). */
export function agruparPorDia(lista: Movimento[]): GrupoDia[] {
  const mapa = new Map<string, Movimento[]>();
  for (const m of lista) mapa.set(m.data, [...(mapa.get(m.data) ?? []), m]);
  return [...mapa.keys()].sort((a, b) => a.localeCompare(b)).map(data => {
    const itens = mapa.get(data)!;
    return { data, itens, saldo: itens.reduce((s, m) => s + valorComSinal(m), 0) };
  });
}

const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "terça-feira, 29 de dez" (usa o meio-dia local para o fuso não mudar o dia). */
export function rotuloDia(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number);
  const dt = new Date(a, m - 1, d, 12);
  return `${DIAS_SEMANA[dt.getDay()]}, ${d} de ${MESES_CURTOS[m - 1]}`;
}

export function diasDeAtraso(m: Movimento, hoje: string): number {
  const [a, mm, d] = m.data.split('-').map(Number);
  const [a2, m2, d2] = hoje.split('-').map(Number);
  return Math.max(0, Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a, mm - 1, d)) / 86400000));
}

export const ROTULO_SITUACAO: Record<FiltroSituacaoMov, string> = {
  tudo: 'Tudo', pendentes: 'Pendentes', realizadas: 'Realizadas', a_vencer: 'A vencer', atrasadas: 'Atrasadas',
};
