// Tags dos lançamentos no novo financeiro: normalização, limite e sugestões ("Já usadas").

export const MAX_TAGS = 8;
export const TAMANHO_MAX_TAG = 24;

/** "  #Reforma Casa " → "reforma-casa". Vazio se não sobrar nada. */
export function normalizarTag(bruta: string): string {
  return bruta.trim().replace(/^#+/, '').trim().toLowerCase().replace(/\s+/g, '-').slice(0, TAMANHO_MAX_TAG);
}

/** Junta tags digitadas (separadas por vírgula ou ponto e vírgula) às que já estão, sem repetir e até o limite. */
export function adicionarTags(atuais: string[], texto: string): string[] {
  const lista = [...atuais];
  for (const parte of texto.split(/[,;]/)) {
    const t = normalizarTag(parte);
    if (t && !lista.includes(t) && lista.length < MAX_TAGS) lista.push(t);
  }
  return lista;
}

export const removerTag = (atuais: string[], tag: string) => atuais.filter(t => t !== tag);

/** Tags já usadas que ainda não estão no lançamento. */
export const sugestoesDeTags = (usadas: string[], atuais: string[], max = 8) => usadas.filter(t => !atuais.includes(t)).slice(0, max);
