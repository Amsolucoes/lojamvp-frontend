import { X } from 'lucide-react';
import { dataCurta, valorBr, valorComSinal, type LinhaExtrato } from '../../utils/conciliacao';

export interface ItemDoLote { linha: LinhaExtrato; descricaoLancamento: string; valorLancamento: number }

interface Props { itens: ItemDoLote[]; semEscolha: number; enviando: boolean; onConfirmar: () => void; onFechar: () => void }

// Última conferência antes de confirmar várias linhas de uma vez: mostra cada linha do extrato com o lançamento que vai ser pago/recebido.
export function ConfirmarLoteExtratoModal({ itens, semEscolha, enviando, onConfirmar, onFechar }: Readonly<Props>) {
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && !enviando && onFechar()}>
      <div className="modal" style={{ maxWidth: 560 }} role="dialog" aria-label="Confirmar linhas selecionadas">
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Confirmar {itens.length} {itens.length === 1 ? 'linha' : 'linhas'}</h2>
          <button className="btn-ghost" onClick={onFechar} aria-label="Fechar"><X size={16} /></button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 10, lineHeight: 1.5 }}>
            Confira cada par antes de confirmar: cada lançamento será marcado como pago/recebido na data do extrato.
          </p>
          {semEscolha > 0 && <p className="conc-aviso" style={{ marginBottom: 10 }}>{semEscolha} {semEscolha === 1 ? 'linha selecionada não tem' : 'linhas selecionadas não têm'} conta escolhida e {semEscolha === 1 ? 'ficará' : 'ficarão'} de fora.</p>}
          <div className="conc-lote-lista">
            {itens.map(({ linha, descricaoLancamento, valorLancamento }) => (
              <div key={linha.id} className="conc-lote-item">
                <div><span style={{ color: 'var(--text-3)' }}>{dataCurta(linha.data)}</span> {linha.descricao}</div>
                <div style={{ fontSize: 12, color: 'var(--text-3)' }}>
                  {valorComSinal(linha.valor)} → {descricaoLancamento} ({valorBr(valorLancamento)})
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onFechar} disabled={enviando}>Voltar</button>
          <button className="btn-primary" onClick={onConfirmar} disabled={enviando || itens.length === 0}>
            {enviando ? 'Confirmando…' : `Confirmar ${itens.length}`}
          </button>
        </div>
      </div>
    </div>
  );
}
