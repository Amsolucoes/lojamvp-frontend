import { useContagem } from '../hooks/useContagem';
import './NumeroAnimado.css';

interface Props {
  valor: number;
  // Como mostrar o número (padrão: moeda). O valor passado a ela é o que está "no meio" da contagem.
  formato?: (n: number) => string;
  className?: string;
}

const moeda = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Número que sobe ou desce até o novo valor quando muda (saldos, totais). Leitores de tela recebem só o valor final.
export function NumeroAnimado({ valor, formato = moeda, className }: Props) {
  const exibido = useContagem(valor);
  const contando = exibido !== valor;
  return (
    <span className={`num-animado${contando ? ' num-contando' : ''}${className ? ' ' + className : ''}`}>
      <span aria-hidden="true">{formato(exibido)}</span>
      <span className="sr-only">{formato(valor)}</span>
    </span>
  );
}
