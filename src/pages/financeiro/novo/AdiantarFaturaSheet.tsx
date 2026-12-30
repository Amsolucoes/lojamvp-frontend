import { useState } from 'react';
import { X } from 'lucide-react';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { dataLocalISO } from '../../../utils/data';
import { erroDoAntecipado, formAntecipadoVazio, montarAntecipado } from '../../../utils/cartoesNovo';
import { CampoDataNovo } from './CampoDataNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

interface Props {
  restante: number;
  contaInicial: string;
  contas: { id: string; nome: string }[];
  salvando: boolean;
  onConfirmar: (corpo: ReturnType<typeof montarAntecipado>) => void;
  onFechar: () => void;
}

// Janela de adiantar: pagar uma parte da fatura antes de ela fechar (a fatura continua aberta).
export function AdiantarFaturaSheet({ restante, contaInicial, contas, salvando, onConfirmar, onFechar }: Props) {
  const hoje = dataLocalISO();
  const [form, setForm] = useState(() => formAntecipadoVazio(contaInicial, hoje));
  const [aviso, setAviso] = useState<string | null>(null);
  const mudar = <K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) => { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); };

  function confirmar() {
    const msg = erroDoAntecipado(form, restante, hoje);
    if (msg) { setAviso(msg); return; }
    onConfirmar(montarAntecipado(form));
  }
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label="Adiantar pagamento" style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Adiantar pagamento</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
        </div>
        <div className="modal-body fn-form">
          <p className="fn-fatura-info">Falta pagar {fmt(restante)} desta fatura.</p>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-ad-valor">Valor</label>
            <CampoValorCalculadora id="fn-ad-valor" value={form.valor} onChange={v => mudar('valor', v)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-ad-conta">Conta</label>
            <select id="fn-ad-conta" value={form.contaBancariaId} onChange={e => mudar('contaBancariaId', e.target.value)}>
              <option value="">Escolha…</option>
              {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-ad-data">Data</label>
            <CampoDataNovo id="fn-ad-data" max={hoje} value={form.data} onChange={v => mudar('data', v)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-ad-obs">Observação (opcional)</label>
            <input id="fn-ad-obs" value={form.observacao} onChange={e => mudar('observacao', e.target.value)} />
          </div>
          {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
          <button type="button" className="btn-primary" disabled={salvando} onClick={confirmar}>{salvando ? 'Salvando…' : 'Adiantar'}</button>
        </div>
      </div>
    </div>
  );
}
