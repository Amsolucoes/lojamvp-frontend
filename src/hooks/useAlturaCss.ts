import { useEffect, type RefObject } from 'react';

// Grava a altura de um elemento numa variável CSS do pai dele (ex.: --fm-barra-h) e a mantém atualizada quando ele muda de tamanho.
// Serve para um segundo elemento "sticky" ficar colado logo abaixo da barra presa, qualquer que seja a altura dela.
export function aplicarAlturaCss(el: HTMLElement | null, variavel: string): void {
  if (!el?.parentElement) return;
  el.parentElement.style.setProperty(variavel, `${el.offsetHeight}px`);
}

export function useAlturaCss(ref: RefObject<HTMLElement>, variavel: string, recomecarQuando: unknown): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    aplicarAlturaCss(el, variavel);
    if (typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => aplicarAlturaCss(el, variavel));
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref, variavel, recomecarQuando]);
}
