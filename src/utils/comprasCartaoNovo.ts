// Compras e dados do cartão no novo financeiro (celular): lançar, editar, excluir e editar o próprio cartão.
import { ehCorValida } from './cartaoVisualNovo';
import { semSufixoDeParcela, type CartaoNovo, type LinhaFatura } from './cartoesNovo';

export type RepeticaoCompra = 'avulsa' | 'parcelada' | 'fixa';
export const ROTULO_REPETICAO_COMPRA: Record<RepeticaoCompra, string> = { avulsa: 'À vista', parcelada: 'Parcelada', fixa: 'Assinatura' };

export interface FormCompra {
  modo: RepeticaoCompra; valor: number; descricao: string; categoriaId: string; data: string; totalParcelas: number; observacao: string; tags: string[];
}

export const formCompraVazio = (hoje: string): FormCompra => ({ modo: 'avulsa', valor: 0, descricao: '', categoriaId: '', data: hoje, totalParcelas: 2, observacao: '', tags: [] });

export function erroDaCompra(f: FormCompra): string | null {
  if (!(f.valor > 0)) return 'Informe o valor.';
  if (!f.descricao.trim()) return 'Escreva uma descrição.';
  if (!f.categoriaId) return 'Escolha a categoria.';
  if (!f.data) return 'Informe a data da compra.';
  if (f.modo === 'parcelada' && !(f.totalParcelas >= 2 && f.totalParcelas <= 60)) return 'As parcelas vão de 2 a 60.';
  return null;
}

/** Endereço e corpo do envio de uma compra nova, no formato de cada modo (única, parcelada, fixa). */
export function montarCompra(cartaoId: string, f: FormCompra): { url: string; corpo: Record<string, unknown> } {
  const base = `/api/financeiro/cartoes/${cartaoId}`;
  const comum = { descricao: f.descricao.trim(), categoriaId: f.categoriaId || null, observacao: f.observacao.trim() || null, tags: f.tags };
  if (f.modo === 'parcelada') return { url: `${base}/lancamentos/parcelado`, corpo: { ...comum, valorParcela: f.valor, totalParcelas: f.totalParcelas, dataCompra: f.data } };
  if (f.modo === 'fixa') return { url: `${base}/fixos`, corpo: { ...comum, valor: f.valor, diaCompra: Number(f.data.slice(8, 10)) || 1 } };
  return { url: `${base}/lancamentos`, corpo: { ...comum, valor: f.valor, dataCompra: f.data } };
}

// ---------- Editar e excluir uma compra da fatura ----------
/** Só compras de verdade: juros do rotativo e parcelas de financiamento da fatura têm tela própria. */
export const compraEditavel = (l: Pick<LinhaFatura, 'juros' | 'financiamento'>) => !l.juros && !l.financiamento;
export const compraTemSerie = (l: Pick<LinhaFatura, 'modo'>) => l.modo === 'parcelada' || l.modo === 'fixa';

export type EscopoCompra = 'unica' | 'todas';
export function rotulosEscopoCompra(modo: string): Record<EscopoCompra, string> {
  return modo === 'fixa' ? { unica: 'Só este mês', todas: 'Este e os próximos' } : { unica: 'Só esta', todas: 'Todas as parcelas' };
}

export interface FormEdicaoCompra { valor: number; descricao: string; categoriaId: string; data: string; observacao: string; tags: string[] }

export const formDaCompra = (l: LinhaFatura): FormEdicaoCompra => ({
  valor: l.valor, descricao: semSufixoDeParcela(l.descricao), categoriaId: l.categoriaId ?? '', data: l.data, observacao: l.observacao ?? '', tags: l.tags ?? [],
});

export function erroDaEdicaoCompra(f: FormEdicaoCompra): string | null {
  if (!(f.valor > 0)) return 'Informe o valor.';
  if (!f.descricao.trim()) return 'Escreva uma descrição.';
  if (!f.categoriaId) return 'Escolha a categoria.';
  if (!f.data) return 'Informe a data da compra.';
  return null;
}

export const montarEdicaoCompra = (id: string, f: FormEdicaoCompra, escopo: EscopoCompra) => ({
  url: `/api/financeiro/cartoes/lancamentos/${id}?modo=${escopo}`,
  corpo: { descricao: f.descricao.trim(), valor: f.valor, dataCompra: f.data, categoriaId: f.categoriaId || null, observacao: f.observacao.trim() || null, tags: f.tags },
});
export const urlExcluirCompra = (id: string, escopo: EscopoCompra) => `/api/financeiro/cartoes/lancamentos/${id}?modo=${escopo}`;

// ---------- O cartão em si ----------
export interface FormCartao {
  nome: string; limite: number; diaFechamento: number; diaVencimento: number; contaBancariaId: string; taxaJurosMensal: number; bandeira: string;
  cor: string;   // "#rrggbb" ou vazio (= automática, pela marca/banco)
}

export const formCartaoVazio = (contaBancariaId: string): FormCartao => ({ nome: '', limite: 0, diaFechamento: 10, diaVencimento: 15, contaBancariaId, taxaJurosMensal: 0, bandeira: '', cor: '' });

export const formDoCartao = (c: CartaoNovo): FormCartao => ({
  nome: c.nome, limite: c.limite, diaFechamento: c.diaFechamento, diaVencimento: c.diaVencimento, contaBancariaId: c.contaBancariaId,
  taxaJurosMensal: c.taxaJurosMensal ?? 0, bandeira: c.bandeira ?? '', cor: c.cor ?? '',
});

export function erroDoCartao(f: FormCartao): string | null {
  if (!f.nome.trim()) return 'Dê um nome ao cartão.';
  if (!f.contaBancariaId) return 'Escolha a conta que paga a fatura.';
  if (!(f.diaFechamento >= 1 && f.diaFechamento <= 31)) return 'O dia de fechamento vai de 1 a 31.';
  if (!(f.diaVencimento >= 1 && f.diaVencimento <= 31)) return 'O dia de vencimento vai de 1 a 31.';
  if (f.limite < 0) return 'O limite não pode ser negativo.';
  if (f.taxaJurosMensal < 0) return 'Os juros não podem ser negativos.';
  if (f.cor && !ehCorValida(f.cor)) return 'Escolha uma cor válida para o cartão.';
  return null;
}

export const montarCartao = (f: FormCartao) => ({
  nome: f.nome.trim(), limite: f.limite, diaFechamento: f.diaFechamento, diaVencimento: f.diaVencimento, contaBancariaId: f.contaBancariaId,
  taxaJurosMensal: f.taxaJurosMensal, bandeira: f.bandeira || null, cor: f.cor ? f.cor.toLowerCase() : null,
});
