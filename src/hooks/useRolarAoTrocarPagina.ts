import { useEffect, useRef, type RefObject } from 'react';

// Ao trocar de página (por qualquer botão de paginação), leva a rolagem para o início da lista, abaixo da barra presa.
// Só rola DEPOIS de a nova página estar desenhada: rolar no clique, com animação, começa antes de a lista mudar e termina curto.
export function useRolarAoTrocarPagina(pagina: number, ancora: RefObject<HTMLElement>): void {
  const anterior = useRef(pagina);
  useEffect(() => {
    if (anterior.current === pagina) return;
    anterior.current = pagina;
    const id = requestAnimationFrame(() => ancora.current?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(id);
  }, [pagina, ancora]);
}
