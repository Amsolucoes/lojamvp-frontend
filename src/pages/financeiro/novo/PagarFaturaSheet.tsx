import { useState } from 'react';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { dataLocalISO } from '../../../utils/data';
import { CampoDataNovo } from './CampoDataNovo';
import {
  erroDoPagamento, formPagamentoVazio, montarPagamento, resumoParcelamento, type ModoPagamento,
} from '../../../utils/cartoesNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const MODOS: ReadonlyArray<{ key: ModoPagamento; label: string }> = [{ key: 'total', label: 'Total' }, { key: 'parcial', label: 'Parte' }, { key: 'parcelado', label: 'Parcelar' }];

interface Props {
  restante: number;
  subtitulo?: string;           // "Itaú Azul · dez 2026 · vence em 17 dez."
  contaInicial: string;
  contas: { id: string; nome: string }[];
  salvando: boolean;
  onConfirmar: (corpo: Record<string, unknown>, modo: ModoPagamento) => void;
  onFechar: () => void;
}

// Janela de pagar a fatura (como no protótipo): total (com juros/multa, se houver), uma parte (o resto vai para a próxima fatura) ou parcelar o saldo.
export function PagarFaturaSheet({ restante, subtitulo, contaInicial, contas, salvando, onConfirmar, onFechar }: Readonly<Props>) {
  const hoje = dataLocalISO();
  const [form, setForm] = useState(() => formPagamentoVazio(contaInicial, hoje));
  const [aviso, setAviso] = useState<string | null>(null);
  const mudar = <K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) => { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); };
  const parc = resumoParcelamento(restante, form.valorEntrada, form.totalParcelas);
  const total = form.modo === 'total';

  function confirmar() {
    const msg = erroDoPagamento(form, restante, hoje);
    if (msg) { setAviso(msg); return; }
    onConfirmar(montarPagamento(form), form.modo);
  }

  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label="Pagar fatura" style={{ maxWidth: 440 }}>
        <div className="modal-body fn-form fn-form-p">
          <h2 className="fn-form-titulo">Pagar fatura</h2>
          {subtitulo && <p className="fn-form-sub">{subtitulo}</p>}

          <div className="fn-campo">
            <span className="fn-campo-rotulo">Valor da fatura</span>
            <div className="fn-valor-fixo" aria-label="Valor da fatura">{fmt(restante)}</div>
          </div>

          <div className="fn-campo">
            <span className="fn-campo-rotulo" id="fn-pf-como">Como pagar</span>
            <div className="fn-seg" role="tablist" aria-labelledby="fn-pf-como">
              {MODOS.map(m => (
                <button key={m.key} type="button" role="tab" aria-selected={form.modo === m.key} className={form.modo === m.key ? 'on' : ''} onClick={() => mudar('modo', m.key)}>{m.label}</button>
              ))}
            </div>
          </div>

          {form.modo === 'parcial' && (
            <div className="fn-campo">
              <label className="fn-campo-rotulo" htmlFor="fn-pf-valor">Quanto vai pagar agora</label>
              <CampoValorCalculadora id="fn-pf-valor" value={form.valorPago} onChange={v => mudar('valorPago', v)} />
              <p className="fn-fatura-info">O restante entra na próxima fatura, com os juros do cartão.</p>
            </div>
          )}
          {form.modo === 'parcelado' && (
            <>
              <div className="fn-dois">
                <div className="fn-campo">
                  <label className="fn-campo-rotulo" htmlFor="fn-pf-entrada">Entrada (opcional)</label>
                  <CampoValorCalculadora id="fn-pf-entrada" value={form.valorEntrada} onChange={v => mudar('valorEntrada', v)} />
                </div>
                <div className="fn-campo">
                  <label className="fn-campo-rotulo" htmlFor="fn-pf-parc">Parcelas</label>
                  <input id="fn-pf-parc" type="number" min={2} max={24} value={form.totalParcelas || ''} onChange={e => mudar('totalParcelas', Number(e.target.value))} />
                </div>
              </div>
              <div className="fn-campo">
                <label className="fn-campo-rotulo" htmlFor="fn-pf-primeira">Data da 1ª parcela (opcional)</label>
                <CampoDataNovo id="fn-pf-primeira" value={form.primeiraParcela} onChange={v => mudar('primeiraParcela', v)} />
                <p className="fn-fatura-info">Em branco: cai no mês seguinte ao vencimento desta fatura.</p>
              </div>
              <p className="fn-fatura-info">Sobram {fmt(parc.saldo)} · cerca de {fmt(parc.porParcela)} por parcela, sem juros. O valor real é o que o banco informar.</p>
            </>
          )}

          <div className="fn-campo">
            <label className="fn-campo-rotulo" htmlFor="fn-pf-conta">Pagar com a conta</label>
            <select id="fn-pf-conta" value={form.contaBancariaId} onChange={e => mudar('contaBancariaId', e.target.value)}>
              <option value="">Nenhuma (não afeta saldo de conta)</option>
              {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <div className="fn-dois">
            <div className="fn-campo">
              <label className="fn-campo-rotulo" htmlFor="fn-pf-data">Data do pagamento</label>
              <CampoDataNovo id="fn-pf-data" max={hoje} value={form.dataPagamento} onChange={v => mudar('dataPagamento', v)} />
            </div>
            {total && (
              <div className="fn-campo">
                <label className="fn-campo-rotulo" htmlFor="fn-pf-juros">Juros / multa (R$)</label>
                <CampoValorCalculadora id="fn-pf-juros" value={form.juros} onChange={v => mudar('juros', v)} />
              </div>
            )}
          </div>
          {total && form.juros > 0 && <p className="fn-fatura-info">Os juros entram como uma despesa à parte (categoria Juros). Sai da conta {fmt(restante + form.juros)} no total.</p>}

          {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
          <div className="fn-acoes fn-acoes-justas">
            <button type="button" className="btn-secondary" onClick={onFechar}>Cancelar</button>
            <button type="button" className="btn-primary" disabled={salvando} onClick={confirmar}>{salvando ? 'Pagando…' : form.modo === 'parcelado' ? 'Confirmar parcelamento' : 'Confirmar pagamento'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
