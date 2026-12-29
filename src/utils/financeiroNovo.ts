// Sinalizador do "novo financeiro do celular" (em construção). Vem DESLIGADO: quem quer testar liga em Configurações
// ou abre o endereço com ?financeiro-novo=1 (e ?financeiro-novo=0 para desligar). Fica salvo só neste aparelho.
export const CHAVE_FINANCEIRO_NOVO = 'loja:financeiro-novo';

type Leitura = Pick<Storage, 'getItem'>;
type Escrita = Pick<Storage, 'setItem' | 'removeItem'>;

export function lerFlag(armazem: Leitura): boolean {
  try { return armazem.getItem(CHAVE_FINANCEIRO_NOVO) === '1'; } catch { return false; }
}

export function gravarFlag(armazem: Escrita, ligado: boolean): void {
  try {
    if (ligado) armazem.setItem(CHAVE_FINANCEIRO_NOVO, '1');
    else armazem.removeItem(CHAVE_FINANCEIRO_NOVO);
  } catch { /* modo privado / sem espaço: o sinalizador só não fica salvo */ }
}

export function flagDaUrl(search: string): boolean | null {
  const v = new URLSearchParams(search).get('financeiro-novo');
  return v === '1' ? true : v === '0' ? false : null;
}
