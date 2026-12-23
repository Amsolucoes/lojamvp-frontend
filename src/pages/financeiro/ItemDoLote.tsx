import { useState } from 'react';
import { Check, Loader2, Pencil, X } from 'lucide-react';
import { InputMoeda } from '../../components/InputMoeda';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Uma conta na lista do "Pagar conta". O lápis deixa editar o VALOR da conta ali mesmo (sem sair do pagamento).
// `onSalvarValor` devolve a mensagem de erro (ou null quando deu certo).
export function ItemDoLote({ item, valor, primeiro, editavel, onSalvarValor }: {
  item: { id: string; descricao: string; categoriaNome: string | null; vencimento: string };
  valor: number;
  primeiro: boolean;
  editavel: boolean;
  onSalvarValor: (id: string, novoValor: number) => Promise<string | null>;
}) {
  const [editando, setEditando] = useState(false);
  const [novo, setNovo] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  function abrirEdicao() { setNovo(valor); setErro(''); setEditando(true); }

  async function salvar() {
    setSalvando(true);
    const msg = await onSalvarValor(item.id, novo);
    setSalvando(false);
    if (msg) { setErro(msg); return; }
    setEditando(false);
  }

  return (
    <div style={{ padding: '7px 12px', borderTop: primeiro ? 'none' : '1px solid var(--border)', fontSize: 13 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.descricao}</div>
          <div style={{ fontSize: 11, color: 'var(--text-3)' }}>
            {item.categoriaNome ?? 'Sem categoria'}{item.vencimento ? ` · vence ${new Date(item.vencimento).toLocaleDateString('pt-BR')}` : ''}
          </div>
        </div>
        {!editando && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <strong>{fmt(valor)}</strong>
            {editavel && (
              <button type="button" className="btn-ghost" title="Editar o valor da conta" aria-label={`Editar o valor de ${item.descricao}`}
                style={{ padding: 4 }} onClick={abrirEdicao}><Pencil size={13} /></button>
            )}
          </div>
        )}
      </div>
      {editando && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <InputMoeda value={novo} onChange={setNovo} placeholder="0,00" autoFocus />
          </div>
          <button type="button" className="btn-primary" title="Salvar o novo valor" aria-label="Salvar o novo valor" disabled={salvando}
            style={{ padding: '6px 10px' }} onClick={salvar}>
            {salvando ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : <Check size={14} />}
          </button>
          <button type="button" className="btn-secondary" title="Cancelar a edição" aria-label="Cancelar a edição" disabled={salvando}
            style={{ padding: '6px 10px' }} onClick={() => setEditando(false)}><X size={14} /></button>
        </div>
      )}
      {editando && erro && <p style={{ color: 'var(--red)', fontSize: 12, marginTop: 4 }}>{erro}</p>}
    </div>
  );
}
