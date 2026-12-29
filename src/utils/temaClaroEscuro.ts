import { aplicarTema, carregarTemaSalvo, type Tema } from './tema';

const CHAVE_ULTIMO_CLARO = 'loja:tema-claro';
const CLARO_PADRAO: Tema = 'theme-light-blue';

export const estaEscuro = (): boolean => carregarTemaSalvo() === 'escuro';

// Botão único de claro/escuro no topo: do escuro vai para o último claro escolhido (azul se nunca escolheu) e vice-versa.
export function alternarClaroEscuro(): void {
  const atual = carregarTemaSalvo();
  if (atual === 'escuro') {
    aplicarTema((localStorage.getItem(CHAVE_ULTIMO_CLARO) as Tema | null) ?? CLARO_PADRAO);
    return;
  }
  localStorage.setItem(CHAVE_ULTIMO_CLARO, atual);
  aplicarTema('escuro');
}
