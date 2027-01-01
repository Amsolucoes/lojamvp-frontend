// Arrastar o cartão de um movimento para o lado para mostrar o botão de excluir.
export const LARGURA_ACAO = 88;   // largura do botão que aparece atrás do cartão
const FOLGA = 16;                  // quanto o cartão ainda pode ir além do botão (efeito elástico)
const LIMIAR = 8;                  // quanto o dedo precisa andar para contar como arraste

/** Arrasto de verdade para o lado (e não a lista rolando para cima ou para baixo). */
export const ehArrasteHorizontal = (dx: number, dy: number) => Math.abs(dx) > LIMIAR && Math.abs(dx) > Math.abs(dy);

/** Onde o cartão fica enquanto o dedo anda `dx` pixels: de 0 (fechado) até um pouco além do botão aberto. */
export function posicaoDoArraste(dx: number, abertoAntes: boolean): number {
  const bruta = (abertoAntes ? -LARGURA_ACAO : 0) + dx;
  return Math.min(0, Math.max(-(LARGURA_ACAO + FOLGA), bruta));
}

/** Ao soltar: fica aberto se passou da metade do botão. */
export const decidirAberto = (posicao: number) => posicao <= -LARGURA_ACAO / 2;
