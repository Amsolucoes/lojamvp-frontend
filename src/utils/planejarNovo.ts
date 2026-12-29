// Regras da aba Planejar do novo financeiro (celular): limites por categoria, receitas esperadas e metas.

export interface LinhaCategoriaPlano {
  categoriaId: string; nome: string; icone: string; ativo: boolean; valor: number; gastoAvulso: number; gastoCartao: number; gasto: number;
}
export interface LinhaReceitaPlano {
  categoriaId: string; nome: string; icone: string; ativo: boolean; valor: number; recebido: number; aReceber: number; total: number;
}
export interface MetaPlano { id: string; nome: string; icone: string | null; valorAlvo: number; valorGuardado: number; dataAlvo: string | null; porMes: number | null }
export interface PlanoMes {
  ano: number; mes: number; totalPlanejado: number; gastoPlanejadas: number; gastoTotal: number;
  categorias: LinhaCategoriaPlano[]; categoriasReceita: LinhaReceitaPlano[]; metas: MetaPlano[];
}
export type TipoPlano = 'pagar' | 'receber';

/** De 0 a 100+ (passou do limite). Sem limite: 0. */
export function percentual(parte: number, total: number): number {
  return total > 0 ? Math.round((parte / total) * 100) : 0;
}

/** Categorias de despesa com limite ligado, da mais perto de estourar para a mais folgada. */
export function categoriasComLimite(plano: Pick<PlanoMes, 'categorias'>): LinhaCategoriaPlano[] {
  return plano.categorias.filter(c => c.ativo && c.valor > 0)
    .sort((a, b) => percentual(b.gasto, b.valor) - percentual(a.gasto, a.valor) || b.gasto - a.gasto);
}
export const categoriasSemLimite = (plano: Pick<PlanoMes, 'categorias'>) =>
  plano.categorias.filter(c => !(c.ativo && c.valor > 0)).sort((a, b) => b.gasto - a.gasto || a.nome.localeCompare(b.nome));

export function receitasComMeta(plano: Pick<PlanoMes, 'categoriasReceita'>): LinhaReceitaPlano[] {
  return plano.categoriasReceita.filter(c => c.ativo && c.valor > 0)
    .sort((a, b) => percentual(b.recebido, b.valor) - percentual(a.recebido, a.valor) || b.total - a.total);
}
export const receitasSemMeta = (plano: Pick<PlanoMes, 'categoriasReceita'>) =>
  plano.categoriasReceita.filter(c => !(c.ativo && c.valor > 0)).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));

/** Quanto foi planejado, gasto nas categorias planejadas e o que resta (negativo = passou). */
export function resumoDespesas(plano: Pick<PlanoMes, 'categorias'>) {
  const com = categoriasComLimite(plano);
  const planejado = com.reduce((s, c) => s + c.valor, 0);
  const gasto = com.reduce((s, c) => s + c.gasto, 0);
  return { planejado, gasto, resta: planejado - gasto, percentual: percentual(gasto, planejado) };
}
export function resumoReceitas(plano: Pick<PlanoMes, 'categoriasReceita'>) {
  const com = receitasComMeta(plano);
  const planejado = com.reduce((s, c) => s + c.valor, 0);
  const recebido = com.reduce((s, c) => s + c.recebido, 0);
  return { planejado, recebido, falta: Math.max(0, planejado - recebido), percentual: percentual(recebido, planejado) };
}

export interface MudancaLimite { tipo: TipoPlano; categoriaId: string; ativo: boolean; valor: number }
export interface ItemParaSalvar { categoriaId: string; tipo: TipoPlano; ativo: boolean; valor: number }

/** Lista completa que o servidor espera, com a mudança aplicada a uma categoria (o resto fica como está). */
export function itensParaSalvar(plano: Pick<PlanoMes, 'categorias' | 'categoriasReceita'>, mudanca: MudancaLimite): ItemParaSalvar[] {
  const itens: ItemParaSalvar[] = [
    ...plano.categorias.map(c => ({ categoriaId: c.categoriaId, tipo: 'pagar' as const, ativo: c.ativo, valor: c.valor })),
    ...plano.categoriasReceita.map(c => ({ categoriaId: c.categoriaId, tipo: 'receber' as const, ativo: c.ativo, valor: c.valor })),
  ];
  return itens.map(i => (i.categoriaId === mudanca.categoriaId && i.tipo === mudanca.tipo ? { ...i, ativo: mudanca.ativo, valor: mudanca.valor } : i));
}

export function progressoMeta(m: Pick<MetaPlano, 'valorAlvo' | 'valorGuardado'>) {
  return { percentual: Math.min(100, percentual(m.valorGuardado, m.valorAlvo)), falta: Math.max(0, m.valorAlvo - m.valorGuardado), concluida: m.valorAlvo > 0 && m.valorGuardado >= m.valorAlvo };
}

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "dez/2027" a partir da data alvo da meta (ISO). */
export function mesAnoDaMeta(dataAlvo: string | null): string | null {
  if (!dataAlvo) return null;
  const mes = Number(dataAlvo.slice(5, 7));
  return mes >= 1 && mes <= 12 ? `${MESES_CURTOS[mes - 1]}/${dataAlvo.slice(0, 4)}` : null;
}
