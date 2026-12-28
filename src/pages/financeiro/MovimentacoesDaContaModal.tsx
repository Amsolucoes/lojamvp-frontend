import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../services/api';
import { corDaMovimentacao, juntarPaginas, tituloDaMovimentacao, type MovimentacaoConta, type PaginaMovimentacoes } from '../../utils/movimentacoesConta';

const POR_PAGINA = 30;
const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtData = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

interface Props {
  conta: { id: string; nome: string };
  aoFechar: () => void;
}

// Movimentações da conta: transferências, entradas, saídas e ajustes de saldo, da mais recente para a mais antiga.
export function MovimentacoesDaContaModal({ conta, aoFechar }: Props) {
  const [itens, setItens] = useState<MovimentacaoConta[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [carregando, setCarregando] = useState(true);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      setCarregando(true);
      setFalhou(false);
      try {
        const r = await api.get<PaginaMovimentacoes>(`/api/financeiro/contas/${conta.id}/movimentacoes?pagina=${pagina}&porPagina=${POR_PAGINA}`);
        if (!ativo) return;
        setItens(atuais => juntarPaginas(atuais, r.itens));
        setTotal(r.total);
      } catch {
        if (ativo) setFalhou(true);
      } finally {
        if (ativo) setCarregando(false);
      }
    }
    void carregar();
    return () => { ativo = false; };
  }, [conta.id, pagina]);

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && aoFechar()}>
      <div className="modal" style={{ maxWidth: 480 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Movimentações — {conta.nome}</h2>
          <button className="btn-ghost" aria-label="Fechar" onClick={aoFechar}><X size={16} /></button>
        </div>
        <div className="modal-body">
          {falhou && <p style={{ fontSize: 13, color: 'var(--red)' }}>Não consegui carregar as movimentações.</p>}
          {!falhou && !carregando && itens.length === 0 && (
            <p style={{ fontSize: 13, color: 'var(--text-3)', textAlign: 'center', padding: '20px 0' }}>Nenhuma movimentação registrada nesta conta.</p>
          )}
          <div className="movimentacoes-lista">
            {itens.map(m => (
              <div key={m.id} className="movimentacao-item">
                <div className="movimentacao-info">
                  <div className="movimentacao-titulo">{tituloDaMovimentacao(m)}</div>
                  <div className="movimentacao-data">{fmtData(m.data)}</div>
                </div>
                <strong className="movimentacao-valor" style={{ color: corDaMovimentacao(m.valor) }}>{m.valor > 0 ? '+' : ''}{fmt(m.valor)}</strong>
              </div>
            ))}
          </div>
          {carregando && <div style={{ display: 'flex', justifyContent: 'center', padding: 16 }}><div className="layout-spinner" /></div>}
          {!carregando && itens.length < total && (
            <button className="btn-secondary" style={{ width: '100%', marginTop: 10 }} onClick={() => setPagina(p => p + 1)}>
              Ver mais ({total - itens.length})
            </button>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={aoFechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}
