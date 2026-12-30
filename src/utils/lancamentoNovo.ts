// Lançar uma conta a pagar ou a receber pelo novo financeiro (celular): formulário, validação e o que é enviado ao servidor.
import { formaDoLancamento } from './pagarLote';

export type TipoLancamento = 'pagar' | 'receber';
export type RepeticaoLancamento = 'unica' | 'parcelada' | 'fixa';

export interface FormLancamento {
  tipo: TipoLancamento;
  valor: number;            // da conta; na parcelada, de cada parcela
  descricao: string;
  categoriaId: string;
  contaBancariaId: string;
  data: string;             // vencimento (ou da 1ª parcela, ou início da fixa)
  repeticao: RepeticaoLancamento;
  totalParcelas: number;
  diaVencimento: number;
  jaPago: boolean;
  formaPagamento: string;
  observacao: string;
  tags: string[];
  avisar: boolean;          // só vale para conta ainda prevista
}

export function formVazio(tipo: TipoLancamento, contaBancariaId: string, hoje: string): FormLancamento {
  return {
    tipo, valor: 0, descricao: '', categoriaId: '', contaBancariaId, data: hoje, repeticao: 'unica',
    totalParcelas: 2, diaVencimento: Number(hoje.slice(8, 10)) || 1, jaPago: true, formaPagamento: '', observacao: '', tags: [], avisar: true,
  };
}

/** Mensagem do que falta preencher, ou null se pode salvar. */
export function erroDoLancamento(f: FormLancamento, hoje: string): string | null {
  if (!(f.valor > 0)) return 'Informe o valor.';
  if (!f.descricao.trim()) return 'Escreva uma descrição.';
  if (f.tipo === 'pagar' && !f.categoriaId) return 'Escolha a categoria.';
  if (!f.contaBancariaId) return 'Escolha a conta.';
  if (f.repeticao === 'fixa') {
    if (!(f.diaVencimento >= 1 && f.diaVencimento <= 31)) return 'O dia do vencimento vai de 1 a 31.';
  } else if (!f.data) return 'Informe a data.';
  if (f.repeticao === 'parcelada' && !(f.totalParcelas >= 2 && f.totalParcelas <= 120)) return 'As parcelas vão de 2 a 120.';
  if (f.jaPago && f.repeticao === 'unica' && f.data > hoje) return 'Uma conta com data futura ainda não pode estar paga.';
  return null;
}

/** Endereço e corpo do envio, no formato que cada modo (única, parcelada, fixa) já usa no servidor. */
export function montarEnvio(f: FormLancamento): { url: string; corpo: Record<string, unknown> } {
  const base = {
    contaBancariaId: f.contaBancariaId, tipo: f.tipo, descricao: f.descricao.trim(), categoriaId: f.categoriaId || null,
    observacao: f.observacao.trim() || null, jaPago: f.jaPago, formaPagamento: formaDoLancamento(f.jaPago, f.formaPagamento), avisar: f.avisar && !f.jaPago, tags: f.tags,
  };
  if (f.repeticao === 'parcelada') {
    return { url: '/api/financeiro/lancamentos/parcelado', corpo: { ...base, valorParcela: f.valor, totalParcelas: f.totalParcelas, dataFim: null, primeiroVencimento: f.data } };
  }
  if (f.repeticao === 'fixa') {
    return { url: '/api/financeiro/fixos', corpo: { ...base, valor: f.valor, diaVencimento: f.diaVencimento, dataInicio: f.data || null } };
  }
  return { url: '/api/financeiro/lancamentos/avulso', corpo: { ...base, valor: f.valor, vencimento: f.data } };
}

export const ROTULO_REPETICAO: Record<RepeticaoLancamento, string> = { unica: 'Única', parcelada: 'Parcelada', fixa: 'Fixa' };

/** Categorias que servem para o tipo escolhido (a "ambos" serve para os dois). */
export function categoriasDoTipo<T extends { tipo: string }>(categorias: T[], tipo: TipoLancamento): T[] {
  return categorias.filter(c => c.tipo === tipo || c.tipo === 'ambos');
}
