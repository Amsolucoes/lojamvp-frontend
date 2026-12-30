import { useState } from 'react';
import { X } from 'lucide-react';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { dataLocalISO } from '../../../utils/data';
import { CampoDataNovo } from './CampoDataNovo';
import {
  erroDoPagamento, formPagamentoVazio, montarPagamento, resumoParcelamento, type ModoPagamento,
} from '../../../utils/cartoesNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const MODOS: ReadonlyArray<{ key: ModoPagamento; label: string }> = [{ key: 'total', label: 'Tudo' }, { key: 'parcial', label: 'Parcial' }, { key: 'parcelado', label: 'Parcelar' }];

interface Props {
  restante: number;
  contaInicial: string;
  contas: { id: string; nome: string }[];
  salvando: boolean;
  onConfirmar: (corpo: Record<string, unknown>, modo: ModoPagamento) => void;
  onFechar: () => void;
}

// Janela de pagar a fatura: tudo, uma parte (o resto vai para a próxima fatura) ou parcelar o saldo.
export function PagarFaturaSheet({ restante, contaInicial, contas, salvando, onConfirmar, onFechar }: Props) {
  const hoje = dataLocalISO();
  const [form, setForm] = useState(() => formPagamentoVazio(contaInicial, hoje));
  const [aviso, setAviso] = useState<string | null>(null);
  const mudar = <K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) => { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); };
  const parc = resumoParcelamento(restante, form.valorEntrada, form.totalParcelas);

  function confirmar() {
    const msg = erroDoPagamento(form, restante, hoje);
    if (msg) { setAviso(msg); return; }
    onConfirmar(montarPagamento(form), form.modo);
  }

  const agora = form.modo === 'total' ? restante : form.modo === 'parcial' ? form.valorPago : form.valorEntrada;
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label="Pagar fatura" style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Pagar fatura — {fmt(restante)}</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
        </div>
        <div className="modal-body fn-form">
          <div className="fn-abas" role="tablist" aria-label="Como pagar">
            {MODOS.map(m => (
              <button key={m.key} type="button" role="tab" aria-selected={form.modo === m.key} className={`fn-aba${form.modo === m.key ? ' on' : ''}`} onClick={() => mudar('modo', m.key)}>{m.label}</button>
            ))}
          </div>

          {form.modo === 'parcial' && (
            <div className="form-group">
              <label className="form-label" htmlFor="fn-pf-valor">Quanto vai pagar agora</label>
              <CampoValorCalculadora id="fn-pf-valor" value={form.valorPago} onChange={v => mudar('valorPago', v)} />
              <p className="fn-fatura-info">O restante entra na próxima fatura, com os juros do cartão.</p>
            </div>
          )}
          {form.modo === 'parcelado' && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-pf-entrada">Entrada (opcional)</label>
                <CampoValorCalculadora id="fn-pf-entrada" value={form.valorEntrada} onChange={v => mudar('valorEntrada', v)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-pf-parc">Em quantas parcelas</label>
                <input id="fn-pf-parc" type="number" min={2} max={24} value={form.totalParcelas || ''} onChange={e => mudar('totalParcelas', Number(e.target.value))} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-pf-primeira">Data da 1ª parcela (opcional)</label>
                <CampoDataNovo id="fn-pf-primeira" value={form.primeiraParcela} onChange={v => mudar('primeiraParcela', v)} />
                <p className="fn-fatura-info">Em branco: cai no mês seguinte ao vencimento desta fatura.</p>
              </div>
              <p className="fn-fatura-info">Sobram {fmt(parc.saldo)} · cerca de {fmt(parc.porParcela)} por parcela, sem juros. O valor real é o que o banco informar.</p>
            </>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="fn-pf-conta">Pagar com a conta</label>
            <select id="fn-pf-conta" value={form.contaBancariaId} onChange={e => mudar('contaBancariaId', e.target.value)}>
              <option value="">Nenhuma (não afeta saldo de conta)</option>
              {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-pf-data">Data do pagamento</label>
            <CampoDataNovo id="fn-pf-data" max={hoje} value={form.dataPagamento} onChange={v => mudar('dataPagamento', v)} />
          </div>
          {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
          <button type="button" className="btn-primary" disabled={salvando} onClick={confirmar}>
            {salvando ? 'Pagando…' : form.modo === 'parcelado' ? 'Parcelar' : `Pagar ${fmt(agora)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
