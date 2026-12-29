import { useEffect, useRef, useState } from 'react';
import { valorNoPasso } from '../utils/contagem';

const reduzirMovimento = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Devolve o número "em movimento": quando o valor muda, ele sobe ou desce até o novo valor em ~0,7 s. Na primeira vez
// aparece direto; com "reduzir movimento" ligado no aparelho, troca na hora.
export function useContagem(valor: number, duracaoMs = 700): number {
  const [exibido, setExibido] = useState(valor);
  const atual = useRef(valor);   // o que está na tela agora (para recomeçar do ponto certo se mudar no meio)
  const quadro = useRef(0);

  useEffect(() => {
    if (valor === atual.current) return;
    if (reduzirMovimento()) { atual.current = valor; setExibido(valor); return; }
    const de = atual.current;
    const inicio = performance.now();
    const passo = (t: number) => {
      const p = (t - inicio) / duracaoMs;
      const v = p >= 1 ? valor : valorNoPasso(de, valor, p);
      atual.current = v; setExibido(v);
      if (p < 1) quadro.current = requestAnimationFrame(passo);
    };
    quadro.current = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro.current);
  }, [valor, duracaoMs]);

  return exibido;
}
