// A barra de busca/filtros/paginação do Contas a Pagar fica presa no topo quando a página rola e passa dela.
// Recebe a leitura de um IntersectionObserver sobre um marcador logo acima da barra: ela só está presa se o marcador
// saiu da tela POR CIMA (e não porque ainda está abaixo da dobra, numa tela baixa).
export interface LeituraDoMarcador {
  isIntersecting: boolean;
  boundingClientRect: { top: number };
  rootBounds: { top: number } | null;
}

export function barraEstaPresa(leitura: LeituraDoMarcador): boolean {
  if (leitura.isIntersecting) return false;
  return leitura.boundingClientRect.top < (leitura.rootBounds?.top ?? 0);
}
