// Editar, dar baixa e excluir um movimento direto da lista do novo financeiro (celular).
import type { Movimento } from './movimentosNovo';

export type EscopoAcao = 'unica' | 'futuras' | 'todas';

/** Só contas e recebimentos lançados à mão. Compras e faturas de cartão e parcelas de venda têm tela própria. */
export const ehEditavel = (m: Pick<Movimento, 'origem'>) => m.origem === 'avulso';

/** Parcelada e fixa pedem para escolher se a mudança vale só para esta ou para as outras também. */
export const temSerie = (m: Pick<Movimento, 'modo'>) => m.modo === 'parcelada' || m.modo === 'fixa';

export function motivoNaoEditavel(m: Pick<Movimento, 'origem'>): string | null {
  if (ehEditavel(m)) return null;
  if (m.origem.startsWith('cartao')) return 'Esta conta faz parte de uma fatura de cartão. Pague, desfaça ou edite pela aba Cartões.';
  if (m.origem === 'plano') return 'Este recebimento vem de uma venda a prazo. Dê baixa pela carteira do cliente.';
  return 'Este movimento não pode ser alterado por aqui.';
}

export interface FormEdicao {
  descricao: string; valor: number; data: string; categoriaId: string; contaBancariaId: string; observacao: string;
  tags: string[]; pago: boolean; avisar: boolean;
}

export function formDaEdicao(m: Movimento): FormEdicao {
  return {
    descricao: m.descricao, valor: m.valor, data: m.data, categoriaId: m.categoriaId ?? '', contaBancariaId: m.contaBancariaId ?? '',
    observacao: m.observacao ?? '', tags: m.tags ?? [], pago: m.pago, avisar: m.avisar ?? false,
  };
}

export function erroDaEdicao(f: FormEdicao, tipo: Movimento['tipo']): string | null {
  if (!(f.valor > 0)) return 'Informe o valor.';
  if (!f.descricao.trim()) return 'Escreva uma descrição.';
  if (tipo === 'despesa' && !f.categoriaId) return 'Escolha a categoria.';
  if (!f.contaBancariaId) return 'Escolha a conta.';
  if (!f.data) return 'Informe a data.';
  return null;
}

/** Endereço e corpo do PUT de edição (despesa leva a forma de pagamento que já tinha, para não apagar). */
export function montarEdicao(m: Movimento, f: FormEdicao, escopo: EscopoAcao) {
  const corpo: Record<string, unknown> = {
    descricao: f.descricao.trim(), categoriaId: f.categoriaId || null, contaBancariaId: f.contaBancariaId,
    valor: f.valor, vencimento: f.data, observacao: f.observacao.trim() || null, tags: f.tags,
  };
  if (m.tipo === 'despesa') corpo.formaPagamento = m.formaPagamento;
  return { url: `/api/financeiro/lancamentos/${m.idOriginal}?modo=${escopo}`, corpo };
}

export const urlDeBaixa = (m: Pick<Movimento, 'idOriginal'>) => `/api/financeiro/lancamentos/${m.idOriginal}/pagamento`;
export const urlDeExclusao = (m: Pick<Movimento, 'idOriginal'>, escopo: 'unica' | 'todas') => `/api/financeiro/lancamentos/${m.idOriginal}?modo=${escopo}`;

export const ROTULO_ESCOPO: Record<EscopoAcao, string> = { unica: 'Só esta', futuras: 'Esta e as próximas', todas: 'Todas' };

const atrasoEmDias = (n: number) => `Atrasado há ${n} ${n === 1 ? 'dia' : 'dias'}.`;

/** Frase embaixo do título da edição: como o lançamento está agora. */
export function subtituloDaEdicao(m: Pick<Movimento, 'pago' | 'data' | 'modo' | 'parcela'>, hoje: string): string {
  const base = m.pago ? 'Já aconteceu: ao mudar valor, data ou conta, o saldo é refeito.'
    : m.data < hoje ? atrasoEmDias(Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${m.data}T12:00:00Z`)) / 86400000)) : 'Ainda previsto.';
  return base + (m.modo === 'fixa' ? ' Conta fixa mensal.' : m.modo === 'parcelada' && m.parcela ? ` Parcela ${m.parcela}.` : '');
}
export const urlDeAvisar = (m: Pick<Movimento, 'idOriginal'>) => `/api/financeiro/lancamentos/${m.idOriginal}/avisar`;
