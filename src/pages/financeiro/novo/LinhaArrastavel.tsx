import { useEffect, useRef, useState, type ReactNode } from 'react';
import { decidirAberto, ehArrasteHorizontal, LARGURA_ACAO, posicaoDoArraste } from '../../../utils/arrastarLinha';

interface Props { acao: { rotulo: string; onAcionar: () => void } | null; children: ReactNode }

// Cartão que se arrasta para o lado (dedo ou mouse) e mostra um botão de ação atrás, como excluir.
export function LinhaArrastavel({ acao, children }: Props) {
  const [posicao, setPosicao] = useState(0);
  const [arrastando, setArrastando] = useState(false);
  const aberto = posicao <= -LARGURA_ACAO + 0.5 && !arrastando;
  const caixa = useRef<HTMLDivElement>(null);
  const inicio = useRef<{ x: number; y: number; abertoAntes: boolean } | null>(null);
  const lado = useRef(false);        // já virou um arraste para o lado
  const posicaoAtual = useRef(0);
  const engolirClique = useRef(false);
  const abertoRef = useRef(false);
  abertoRef.current = aberto;

  function fechar() { posicaoAtual.current = 0; setPosicao(0); }

  // Toque ou clique fora da linha aberta fecha.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: Event) => { if (caixa.current && !caixa.current.contains(e.target as Node)) fechar(); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('touchstart', fora);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('touchstart', fora); };
  }, [aberto]);

  if (!acao) return <>{children}</>;

  function comecar(x: number, y: number) {
    inicio.current = { x, y, abertoAntes: abertoRef.current };
    lado.current = false;
  }
  function mover(x: number, y: number) {
    const i = inicio.current;
    if (!i) return;
    const dx = x - i.x, dy = y - i.y;
    if (!lado.current && ehArrasteHorizontal(dx, dy)) { lado.current = true; setArrastando(true); }
    if (lado.current) { posicaoAtual.current = posicaoDoArraste(dx, i.abertoAntes); setPosicao(posicaoAtual.current); }
  }
  function terminar() {
    if (!inicio.current) return;
    inicio.current = null;
    if (!lado.current) return;
    lado.current = false;
    setArrastando(false);
    const fica = decidirAberto(posicaoAtual.current);
    posicaoAtual.current = fica ? -LARGURA_ACAO : 0;
    setPosicao(posicaoAtual.current);
    // O toque que solta o dedo não é um clique no cartão (se o navegador não mandar clique nenhum, isso vence sozinho).
    engolirClique.current = true;
    setTimeout(() => { engolirClique.current = false; }, 350);
  }
  function aoClicar(e: React.MouseEvent) {
    if (engolirClique.current) { engolirClique.current = false; e.stopPropagation(); e.preventDefault(); return; }
    if (abertoRef.current) { e.stopPropagation(); e.preventDefault(); fechar(); }
  }

  const { rotulo, onAcionar } = acao;
  return (
    <div className="fn-arraste" ref={caixa}>
      <div className="fn-arraste-acao" aria-hidden={!aberto} style={posicao === 0 ? { visibility: 'hidden' } : undefined}>
        <button type="button" tabIndex={aberto ? 0 : -1} onClick={() => { fechar(); onAcionar(); }}>{rotulo}</button>
      </div>
      <div
        className={`fn-arraste-frente${arrastando ? ' arrastando' : ''}`}
        style={{ transform: `translateX(${posicao}px)` }}
        onTouchStart={e => comecar(e.touches[0].clientX, e.touches[0].clientY)}
        onTouchMove={e => mover(e.touches[0].clientX, e.touches[0].clientY)}
        onTouchEnd={terminar}
        onTouchCancel={terminar}
        onMouseDown={e => comecar(e.clientX, e.clientY)}
        onMouseMove={e => mover(e.clientX, e.clientY)}
        onMouseUp={terminar}
        onMouseLeave={terminar}
        onClickCapture={aoClicar}
      >
        {children}
      </div>
    </div>
  );
}
