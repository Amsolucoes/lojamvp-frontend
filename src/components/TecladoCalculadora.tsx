import { TECLAS_CALCULADORA, avaliarExpressao } from '../utils/calculadora';
import './TecladoCalculadora.css';

interface Props {
  expressao: string;
  onTecla: (tecla: string) => void;
  onConfirmar: () => void;
}

const reais = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nomeTecla = (t: string) => (t === 'ok' ? 'Confirmar' : t === '⌫' ? 'Apagar' : t === 'C' ? 'Limpar' : t);

// Teclado de calculadora (C % ⌫ ÷ × − + e números) com a conta e o resultado na parte de cima.
export function TecladoCalculadora({ expressao, onTecla, onConfirmar }: Props) {
  const resultado = avaliarExpressao(expressao);
  const temConta = /[+−×÷]/.test(expressao);
  return (
    <div className="tec-calc" role="group" aria-label="Calculadora">
      <div className="tec-visor">
        <span className="tec-conta">{expressao || '0'}</span>
        {temConta && resultado !== null && <span className="tec-resultado">= {reais(Math.max(resultado, 0))}</span>}
      </div>
      <div className="tec-grade">
        {TECLAS_CALCULADORA.map(({ tecla, tipo }) => (
          <button key={tecla} type="button" className={tipo ? `tec-${tipo}` : undefined} aria-label={nomeTecla(tecla)}
            onClick={() => (tecla === 'ok' ? onConfirmar() : onTecla(tecla))}>
            {tecla === 'ok' ? '✓' : tecla}
          </button>
        ))}
      </div>
    </div>
  );
}
