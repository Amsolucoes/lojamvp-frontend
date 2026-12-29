import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TecladoCalculadora } from './TecladoCalculadora';
import { aplicarTecla, expressaoInicial, resultadoDaExpressao } from '../utils/calculadora';
import './TecladoCalculadora.css';

interface Props {
  value: number;
  onChange: (valor: number) => void;
  placeholder?: string;
  className?: string;
  id?: string;
  'aria-label'?: string;
}

const reais = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Campo de valor em reais que, ao tocar, abre um teclado de calculadora no lugar do teclado do celular
// (e por isso o iPhone também não dá zoom na tela). O campo mostra o resultado da conta enquanto você digita.
export function CampoValorCalculadora({ value, onChange, placeholder = '0,00', className, id, 'aria-label': ariaLabel }: Props) {
  const idAuto = useId();
  const campoId = id ?? idAuto;
  const [expressao, setExpressao] = useState<string | null>(null);   // null = teclado fechado
  const aberto = expressao !== null;
  const ref = useRef<HTMLInputElement>(null);

  function abrir() {
    if (!aberto) setExpressao(expressaoInicial(value));
    ref.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }
  function tecla(t: string) {
    const nova = aplicarTecla(expressao ?? '', t);
    setExpressao(nova);
    onChange(resultadoDaExpressao(nova));
  }

  // Tocar em outro campo (ou apertar Esc) fecha o teclado.
  useEffect(() => {
    if (!aberto) return;
    const aoFocar = (e: FocusEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (alvo && alvo.id !== campoId && /^(INPUT|SELECT|TEXTAREA)$/.test(alvo.tagName)) setExpressao(null);
    };
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === 'Escape') setExpressao(null); };
    document.addEventListener('focusin', aoFocar);
    document.addEventListener('keydown', aoTeclar);
    return () => { document.removeEventListener('focusin', aoFocar); document.removeEventListener('keydown', aoTeclar); };
  }, [aberto, campoId]);

  return (
    <>
      <input ref={ref} id={campoId} type="text" readOnly inputMode="none" value={value ? reais(value) : ''} placeholder={placeholder}
        className={`campo-calc${aberto ? ' campo-calc-ativo' : ''}${className ? ' ' + className : ''}`}
        aria-label={ariaLabel ?? 'Valor, toque para abrir a calculadora'} onClick={abrir} onFocus={abrir} />
      {aberto && createPortal(
        <TecladoCalculadora expressao={expressao} onTecla={tecla} onConfirmar={() => setExpressao(null)} />,
        document.body,
      )}
    </>
  );
}
