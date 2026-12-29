import { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { InputMoeda } from '../../../components/InputMoeda';
import type { ContaNova } from '../../../utils/contasNovo';
import {
  erroDoAjuste, formAjusteVazio, montarAjuste, ROTULO_AJUSTE, saldoDepoisDoAjuste, type FormAjuste, type TipoAjuste,
} from '../../../utils/editarContaNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

interface Props { conta: ContaNova; onFechar: () => void; onAjustado: () => void }

// Janela de ajustar o saldo: somar uma entrada, tirar uma saída ou definir o saldo certo (conferência com o extrato).
export function AjusteSaldoSheet({ conta, onFechar, onAjustado }: Props) {
  const { sucesso, erro } = useToast();
  const [form, setForm] = useState<FormAjuste>(() => formAjusteVazio(conta.saldoAtual));
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  function mudar<K extends keyof FormAjuste>(campo: K, valor: FormAjuste[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }

  async function salvar() {
    const msg = erroDoAjuste(form, conta.saldoAtual);
    if (msg) { setAviso(msg); return; }
    setSalvando(true);
    try {
      await api.post(`/api/financeiro/contas/${conta.id}/ajuste`, montarAjuste(form));
      sucesso('Saldo ajustado!');
      onAjustado();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível ajustar o saldo.');
    } finally { setSalvando(false); }
  }

  const depois = saldoDepoisDoAjuste(form, conta.saldoAtual);
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label="Ajustar saldo" style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Ajustar saldo — {conta.nome}</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
        </div>
        <div className="modal-body fn-form">
          <p className="fn-fatura-info">Saldo atual: <strong>{fmt(conta.saldoAtual)}</strong></p>
          <div className="fn-abas" role="tablist" aria-label="Tipo de ajuste">
            {(Object.keys(ROTULO_AJUSTE) as TipoAjuste[]).map(t => (
              <button key={t} type="button" role="tab" aria-selected={form.tipo === t} className={`fn-aba${form.tipo === t ? ' on' : ''}`} onClick={() => mudar('tipo', t)}>{ROTULO_AJUSTE[t]}</button>
            ))}
          </div>
          {form.tipo === 'ajuste' ? (
            <div className="form-group">
              <label className="form-label" htmlFor="fn-aj-novo">Novo saldo</label>
              <InputMoeda id="fn-aj-novo" permitirNegativo value={form.novoSaldo} onChange={v => mudar('novoSaldo', v)} placeholder="0,00" />
            </div>
          ) : (
            <div className="form-group">
              <label className="form-label" htmlFor="fn-aj-valor">Valor</label>
              <CampoValorCalculadora id="fn-aj-valor" value={form.valor} onChange={v => mudar('valor', v)} />
            </div>
          )}
          <p className="fn-fatura-info" aria-live="polite">O saldo vai ficar em <strong>{fmt(depois)}</strong>.</p>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-aj-obs">Observação (opcional)</label>
            <input id="fn-aj-obs" value={form.observacao} onChange={e => mudar('observacao', e.target.value)} placeholder="Ex.: conferência de extrato" />
          </div>
          {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
          <button type="button" className="btn-primary" disabled={salvando} onClick={() => void salvar()}>{salvando ? 'Salvando…' : 'Salvar ajuste'}</button>
        </div>
      </div>
    </div>
  );
}
