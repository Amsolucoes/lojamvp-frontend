import { Send } from 'lucide-react';
import { estadiaJaTerminou, estrelas, type AvaliacaoDaEstadia as Avaliacao } from '../../utils/avaliacaoChacara';

interface Props {
  avaliacao: Avaliacao | null | undefined;
  status: string;
  dataFim: string;
  hoje: string;                 // "AAAA-MM-DD" no fuso do usuário
  onCopiarLink: () => void;
  onAlternarSite?: (ocultar: boolean) => void;   // esconder/mostrar o comentário no site público
  salvandoSite?: boolean;
}

const fmtData = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

// Como o cliente avaliou a estadia (nota + comentário) ou, se ainda não avaliou, um lembrete com o link.
export function AvaliacaoDaEstadia({ avaliacao, status, dataFim, hoje, onCopiarLink, onAlternarSite, salvandoSite }: Props) {
  if (avaliacao) {
    return (
      <div className="avaliacao-estadia">
        <div className="avaliacao-estadia-topo">
          <span className="avaliacao-estadia-titulo">Avaliação do cliente</span>
          <span className="avaliacao-estadia-estrelas" aria-label={`Nota ${avaliacao.nota} de 5`}>{estrelas(avaliacao.nota)} <b>{avaliacao.nota}/5</b></span>
          <span className="avaliacao-estadia-data">{fmtData(avaliacao.criadoEm)}</span>
        </div>
        {avaliacao.comentario
          ? <p className="avaliacao-estadia-comentario">“{avaliacao.comentario}”</p>
          : <p className="avaliacao-estadia-comentario avaliacao-estadia-vazio">Sem comentário.</p>}
        {avaliacao.comentario && onAlternarSite && (
          <div className="avaliacao-estadia-site">
            {avaliacao.ocultaNoSite && <span className="avaliacao-estadia-oculta">Oculto no site</span>}
            <button type="button" className="btn-secondary" disabled={salvandoSite}
              onClick={() => onAlternarSite(!avaliacao.ocultaNoSite)}>
              {avaliacao.ocultaNoSite ? 'Mostrar no site' : 'Ocultar do site'}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (status !== 'confirmada' || !estadiaJaTerminou(dataFim, hoje)) return null;

  return (
    <div className="avaliacao-estadia avaliacao-estadia-pendente">
      <span>Cliente ainda não avaliou a estadia.</span>
      <button type="button" className="btn-secondary" onClick={onCopiarLink}><Send size={13} /> Copiar link de avaliação</button>
    </div>
  );
}
