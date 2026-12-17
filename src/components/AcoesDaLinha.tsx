import { Edit2, Trash2 } from 'lucide-react';

// Botões "Editar" e "Excluir" sempre visíveis (sem depender do mouse) para linhas de tabelas e cartões.
// "linha": na tabela (com texto em telas largas, só ícone nas menores); "cartao": no cartão do celular, botões largos com texto.
export function AcoesDaLinha({ nome, onEditar, onExcluir, variante = 'linha' }: {
  nome: string; onEditar: () => void; onExcluir: () => void; variante?: 'linha' | 'cartao';
}) {
  return (
    <div className={`acoes-linha acoes-${variante}`}>
      <button type="button" className="acao-btn acao-editar" onClick={onEditar} title={`Editar ${nome}`} aria-label={`Editar ${nome}`}>
        <Edit2 size={15} /><span className="acao-txt">Editar</span>
      </button>
      <button type="button" className="acao-btn acao-excluir" onClick={onExcluir} title={`Excluir ${nome}`} aria-label={`Excluir ${nome}`}>
        <Trash2 size={15} /><span className="acao-txt">Excluir</span>
      </button>
    </div>
  );
}
