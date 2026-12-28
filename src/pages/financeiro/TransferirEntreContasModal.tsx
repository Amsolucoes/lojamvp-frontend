import { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { InputMoeda } from '../../components/InputMoeda';
import { dataLocalISO } from '../../utils/data';
import { erroDaTransferencia } from '../../utils/movimentacoesConta';

export interface ContaParaTransferir { id: string; nome: string; saldoAtual: number; ativa: boolean; }

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

interface Props {
  contas: ContaParaTransferir[];
  aoFechar: () => void;
  aoTransferir: () => void;   // chamado depois que o servidor confirma (a tela recarrega as contas)
}

// Transferência entre duas contas da loja, com a data em que foi feita.
export function TransferirEntreContasModal({ contas, aoFechar, aoTransferir }: Props) {
  const { sucesso, erro } = useToast();
  const hoje = dataLocalISO();
  const [form, setForm] = useState({ contaOrigemId: '', contaDestinoId: '', valor: '', registrar: true, observacao: '', data: hoje });
  const [salvando, setSalvando] = useState(false);
  const ativas = contas.filter(c => c.ativa);

  async function transferir() {
    const msg = erroDaTransferencia(form, hoje, form.registrar);
    if (msg) { erro(msg); return; }
    setSalvando(true);
    try {
      await api.post('/api/financeiro/contas/transferencia', {
        contaOrigemId: form.contaOrigemId,
        contaDestinoId: form.contaDestinoId,
        valor: Number.parseFloat(form.valor),
        registrar: form.registrar,
        observacao: form.observacao || null,
        data: form.registrar ? form.data : null,
      });
      sucesso('Transferência realizada!');
      aoTransferir();
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && aoFechar()}>
      <div className="modal" style={{ maxWidth: 400 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Transferir entre contas</h2>
          <button className="btn-ghost" aria-label="Fechar" onClick={aoFechar}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="transf-de">De</label>
              <select id="transf-de" value={form.contaOrigemId} onChange={e => setForm(f => ({ ...f, contaOrigemId: e.target.value }))}>
                <option value="">Selecione...</option>
                {ativas.map(c => <option key={c.id} value={c.id}>{c.nome} ({fmt(c.saldoAtual)})</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="transf-para">Para</label>
              <select id="transf-para" value={form.contaDestinoId} onChange={e => setForm(f => ({ ...f, contaDestinoId: e.target.value }))}>
                <option value="">Selecione...</option>
                {ativas.filter(c => c.id !== form.contaOrigemId).map(c => <option key={c.id} value={c.id}>{c.nome} ({fmt(c.saldoAtual)})</option>)}
              </select>
            </div>
            <div className="form-group">
              <div className="form-label">Valor (R$)</div>
              <InputMoeda value={Number.parseFloat(form.valor) || 0} onChange={v => setForm(f => ({ ...f, valor: String(v) }))} placeholder="0,00" />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
              <input type="checkbox" checked={form.registrar} style={{ width: 16, height: 16, margin: 0 }}
                onChange={e => setForm(f => ({ ...f, registrar: e.target.checked }))} />
              Registrar nas movimentações das contas
            </label>
            {form.registrar ? (
              <>
                <div className="form-group">
                  <label className="form-label" htmlFor="transf-data">Data da transferência</label>
                  <input id="transf-data" type="date" value={form.data} max={hoje} onChange={e => setForm(f => ({ ...f, data: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="transf-obs">Observação <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                  <input id="transf-obs" value={form.observacao} onChange={e => setForm(f => ({ ...f, observacao: e.target.value }))} placeholder="Ex: repasse mensal" />
                </div>
              </>
            ) : (
              <p style={{ fontSize: 11, color: 'var(--text-3)' }}>
                Sem registro: os saldos mudam, mas não fica nenhum rastro nas movimentações das contas.
              </p>
            )}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={aoFechar}>Cancelar</button>
          <button className="btn-primary" onClick={() => { void transferir(); }} disabled={salvando}>{salvando ? 'Transferindo...' : 'Transferir'}</button>
        </div>
      </div>
    </div>
  );
}
