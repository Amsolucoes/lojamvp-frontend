import { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { InputMoeda } from '../../../components/InputMoeda';
import { SeletorBanco } from '../../../utils/bancos';
import type { ContaNova } from '../../../utils/contasNovo';
import { erroDaConta, formContaVazio, formDaConta, montarConta, type FormConta } from '../../../utils/editarContaNovo';

interface Props { conta: ContaNova | null; onFechar: () => void; onSalva: () => void }

// Janela de cadastrar uma conta nova ou editar nome, banco, saldo inicial e cheque especial de uma existente.
export function ContaFormSheet({ conta, onFechar, onSalva }: Props) {
  const { sucesso, erro } = useToast();
  const [form, setForm] = useState<FormConta>(() => (conta ? formDaConta(conta) : formContaVazio()));
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  function mudar<K extends keyof FormConta>(campo: K, valor: FormConta[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }

  async function salvar() {
    const msg = erroDaConta(form);
    if (msg) { setAviso(msg); return; }
    setSalvando(true);
    try {
      if (conta) await api.put(`/api/financeiro/contas/${conta.id}`, montarConta(form));
      else await api.post('/api/financeiro/contas', montarConta(form));
      sucesso(conta ? 'Conta atualizada.' : 'Conta criada!');
      onSalva();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível salvar a conta.');
    } finally { setSalvando(false); }
  }

  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label={conta ? 'Editar conta' : 'Nova conta'} style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>{conta ? 'Editar conta' : 'Nova conta'}</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
        </div>
        <div className="modal-body fn-form">
          <div className="form-group">
            <label className="form-label" htmlFor="fn-cc-nome">Nome</label>
            <input id="fn-cc-nome" value={form.nome} onChange={e => mudar('nome', e.target.value)} placeholder="Ex.: Nubank" />
          </div>
          <div className="form-group">
            <span className="form-label">Banco</span>
            <SeletorBanco valor={form.banco} onChange={b => mudar('banco', b)} altura={160} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-cc-saldo">{conta ? 'Saldo inicial' : 'Saldo de hoje'}</label>
            <InputMoeda id="fn-cc-saldo" permitirNegativo value={form.saldoInicial} onChange={v => mudar('saldoInicial', v)} placeholder="0,00" />
            {conta && <p className="fn-fatura-info">Mudar o saldo inicial muda o saldo atual. Para corrigir o saldo de hoje, use "Ajustar saldo".</p>}
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-cc-limite">Cheque especial (opcional)</label>
            <CampoValorCalculadora id="fn-cc-limite" value={form.limite} onChange={v => mudar('limite', v)} />
          </div>
          {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
          <button type="button" className="btn-primary" disabled={salvando} onClick={() => void salvar()}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </div>
    </div>
  );
}
