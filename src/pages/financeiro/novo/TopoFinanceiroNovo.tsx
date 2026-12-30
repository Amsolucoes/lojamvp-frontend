import { ChevronLeft, ChevronRight, Moon, Settings, Sun } from 'lucide-react';
import { MESES_NOME, navegarMes } from '../../../utils/resumoMes';

interface Props {
  mes: number;   // 0-11
  ano: number;
  escuro: boolean;
  onMudarMes: (mes: number, ano: number) => void;
  onAlternarTema: () => void;
  onConfig: () => void;
  soMes?: boolean;   // Planejar: só o seletor de mês, sem tema e engrenagem
}

// Topo fixo do novo financeiro: tema à esquerda, mês no centro (sempre no meio da tela) e engrenagem à direita.
export function TopoFinanceiroNovo({ mes, ano, escuro, onMudarMes, onAlternarTema, onConfig, soMes }: Props) {
  const ir = (delta: number) => { const n = navegarMes(mes, ano, delta); onMudarMes(n.mes, n.ano); };
  return (
    <header className="fn-topo">
      <div className="fn-topo-lado">
        {!soMes && <button type="button" className="fn-topo-botao" onClick={onAlternarTema}
          aria-label={escuro ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'} title={escuro ? 'Tema claro' : 'Tema escuro'}>
          {escuro ? <Sun size={18} /> : <Moon size={18} />}
        </button>}
      </div>
      <div className="fn-mes" role="group" aria-label="Mês">
        <button type="button" aria-label="Mês anterior" onClick={() => ir(-1)}><ChevronLeft size={18} /></button>
        <span>{MESES_NOME[mes]} {ano}</span>
        <button type="button" aria-label="Próximo mês" onClick={() => ir(1)}><ChevronRight size={18} /></button>
      </div>
      <div className="fn-topo-lado fn-topo-direita">
        {!soMes && <button type="button" className="fn-topo-botao" onClick={onConfig} aria-label="Configurações e avisos" title="Configurações e avisos">
          <Settings size={18} />
        </button>}
      </div>
    </header>
  );
}
