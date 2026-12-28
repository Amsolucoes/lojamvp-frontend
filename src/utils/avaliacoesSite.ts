// Textos das avaliações exibidas no site público da chácara.

export interface AvaliacaoPublica {
  nome: string;
  nota: number;
  comentario: string | null;
  data: string;
}

export interface AvaliacoesDoSite {
  media: number | null;
  total: number;
  itens: AvaliacaoPublica[];
}

/** "4,8" — uma casa decimal, vírgula. */
export function rotuloMedia(media: number): string {
  return media.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** "1 avaliação" / "12 avaliações". */
export function rotuloTotal(total: number): string {
  return `${total} ${total === 1 ? 'avaliação' : 'avaliações'}`;
}

/** "★★★★☆" arredondando a nota para o inteiro mais próximo (sempre 5 posições). */
export function estrelasDaNota(nota: number): string {
  const n = Math.max(0, Math.min(5, Math.round(nota)));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

/** "dez/2026" a partir de uma data ISO. */
export function mesAno(iso: string): string {
  const d = new Date(iso);
  const mes = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return `${mes}/${d.getFullYear()}`;
}
