import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../services/api';
import { dataBr, valorBr, type LancamentoResumo, type LinhaExtrato } from '../../utils/conciliacao';

interface Props {
  linha: LinhaExtrato;
  // false: contas pendentes (para "Outra conta…"); true: lançamentos já pagos (para "Já lançado")
  pagos: boolean;
  onEscolher: (lancamento: LancamentoResumo) => void;
  onFechar: () => void;
}

// Lista (e busca por texto) os lançamentos que o usuário pode ligar a esta linha do extrato. Escolher aqui NÃO confirma nada ainda no caso das pendentes.
export function EscolherLancamentoModal({ linha, pagos, onEscolher, onFechar }: Readonly<Props>) {
  const [busca, setBusca] = useState('');
  const [lista, setLista] = useState<LancamentoResumo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [falhou, setFalhou] = useState<string | null>(null);

  useEffect(() => {
    let atual = true;
    setCarregando(true);
    const t = setTimeout(() => {
      const query = [pagos ? 'pagos=true' : '', busca.trim() ? `busca=${encodeURIComponent(busca.trim())}` : ''].filter(Boolean).join('&');
      api.get<LancamentoResumo[]>(`/api/financeiro/extrato/linhas/${linha.id}/lancamentos${query ? `?${query}` : ''}`)
        .then(r => { if (atual) { setLista(r); setFalhou(null); } })
        .catch(e => { if (atual) { setLista([]); setFalhou((e as Error).message); } })
        .finally(() => { if (atual) setCarregando(false); });
    }, busca ? 300 : 0);
    return () => { atual = false; clearTimeout(t); };
  }, [linha.id, pagos, busca]);

  const titulo = pagos ? 'Já lançado: escolha o lançamento pago' : 'Outra conta: escolha o lançamento';

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onFechar()}>
      <div className="modal" style={{ maxWidth: 520 }} role="dialog" aria-label={titulo}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>{titulo}</h2>
          <button className="btn-ghost" onClick={onFechar} aria-label="Fechar"><X size={16} /></button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: 13, color: 'var(--text-3)', marginBottom: 10 }}>
            Extrato: <strong style={{ color: 'var(--text-1)' }}>{linha.descricao}</strong> — {valorBr(Math.abs(linha.valor))} em {dataBr(linha.data)}
          </p>
          <input placeholder="Buscar pela descrição…" value={busca} onChange={e => setBusca(e.target.value)} aria-label="Buscar lançamento" autoFocus />
          <div className="conc-escolher-lista">
            {carregando && <p className="conc-vazio">Carregando…</p>}
            {!carregando && falhou && <p className="conc-vazio" role="alert">{falhou}</p>}
            {!carregando && !falhou && lista.length === 0 && (
              <p className="conc-vazio">{pagos ? 'Nenhum lançamento pago encontrado nesta conta.' : 'Nenhuma conta pendente encontrada.'}</p>
            )}
            {!carregando && lista.map(l => (
              <div key={l.id} className="conc-escolher-item">
                <div>
                  <div style={{ fontWeight: 500 }}>{l.descricao}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{valorBr(l.valor)} · {pagos ? 'pago' : 'vence'} {dataBr(l.vencimento).slice(0, 5)}{l.contaNome ? ` · ${l.contaNome}` : ''}</div>
                </div>
                <button className="btn-secondary" onClick={() => onEscolher(l)}>Escolher</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
