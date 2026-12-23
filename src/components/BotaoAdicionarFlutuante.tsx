import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

// Botão "+" no topo da lista, centralizado. Ao rolar para baixo ele sai do lugar e passa a acompanhar a rolagem
// (canto da tela, semitransparente); ao voltar para o topo, retorna ao lugar original.
export function BotaoAdicionarFlutuante({ onClick, cor, rotulo }: { onClick: () => void; cor: 'red' | 'green' | 'accent'; rotulo: string }) {
  const lugar = useRef<HTMLDivElement>(null);
  const [flutuando, setFlutuando] = useState(false);

  useEffect(() => {
    const rolagem = lugar.current?.closest('.fm-content');
    if (!rolagem) return;
    const atualizar = () => {
      const fim = lugar.current?.getBoundingClientRect().bottom ?? 0;
      setFlutuando(fim < rolagem.getBoundingClientRect().top);
    };
    atualizar();
    rolagem.addEventListener('scroll', atualizar, { passive: true });
    return () => rolagem.removeEventListener('scroll', atualizar);
  }, []);

  return (
    <div ref={lugar} className="fm-fab-lugar">
      <button type="button" aria-label={rotulo} onClick={onClick}
        className={`fm-fab-novo${flutuando ? ' fm-fab-flutuante' : ''}`}
        style={{ background: `var(--${cor}-bg)`, borderColor: `var(--${cor})`, color: `var(--${cor})` }}>
        <Plus size={flutuando ? 22 : 20} />
      </button>
    </div>
  );
}
