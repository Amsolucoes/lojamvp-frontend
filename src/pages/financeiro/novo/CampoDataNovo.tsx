import { Calendar } from 'lucide-react';
import { textoDoCampoData } from '../../../utils/campoDataNovo';

interface Props {
  id: string;
  value: string;
  onChange: (valor: string) => void;
  tipo?: 'date' | 'month';
  max?: string;
}

// Campo de data do celular: mostra sempre "30/12/2026" com o ícone de calendário, do mesmo tamanho dos outros campos.
// O campo de data de verdade fica por cima, transparente, e abre o seletor do aparelho ao tocar.
export function CampoDataNovo({ id, value, onChange, tipo = 'date', max }: Props) {
  return (
    <div className="fn-data">
      <span className={`fn-data-texto${value ? '' : ' vazio'}`} aria-hidden="true">{textoDoCampoData(value, tipo)}</span>
      <Calendar size={16} className="fn-data-icone" aria-hidden="true" />
      <input id={id} type={tipo} max={max} value={value} onChange={e => onChange(e.target.value)} />
    </div>
  );
}
