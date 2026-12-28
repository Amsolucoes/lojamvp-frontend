// Avaliação que o cliente faz da estadia (pelo link público) — exibida dentro da reserva.

export interface AvaliacaoDaEstadia {
  nota: number;
  comentario: string | null;
  criadoEm: string;
  ocultaNoSite?: boolean;     // o dono escondeu o comentário do site público
}

/** "★★★★☆" — sempre 5 posições, nota limitada a 0–5. */
export function estrelas(nota: number): string {
  const n = Math.max(0, Math.min(5, Math.round(nota)));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

/** A estadia já pode ser avaliada quando o check-out é hoje ou antes (datas "AAAA-MM-DD"). */
export function estadiaJaTerminou(dataFim: string, hoje: string): boolean {
  return dataFim.slice(0, 10) <= hoje;
}

/** Link que o dono manda para o cliente avaliar a estadia. */
export function linkDeAvaliacao(slug: string, reservaId: number | string): string {
  return `https://app.aldevsoftware.com.br/chacara-site/${slug}/avaliar/${reservaId}`;
}

/** Devolve a lista com a avaliação da reserva `id` marcada como oculta/visível no site (as demais ficam iguais). */
export function comOcultaNoSite<T extends { id: number; avaliacaoChacara?: AvaliacaoDaEstadia | null }>(lista: T[], id: number, oculta: boolean): T[] {
  return lista.map(r => (r.id === id && r.avaliacaoChacara ? { ...r, avaliacaoChacara: { ...r.avaliacaoChacara, ocultaNoSite: oculta } } : r));
}
