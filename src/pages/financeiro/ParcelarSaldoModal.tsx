import { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../services/api';
import { InputMoeda } from '../../components/InputMoeda';
import { useToast } from '../../context/ToastContext';
import { MAX_PARCELAS_SALDO, MIN_PARCELAS_SALDO, mesPadraoDaPrimeiraParcela, resumoDoParcelamento } from '../../utils/parcelarSaldo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export interface SaldoParaParcelar { id: string; descricao: string; valor: number }

interface ModalProps {
  saldo: SaldoParaParcelar;
  cartaoNome: string;
  faturaAno: number;
  faturaMes: number;
  onClose: () => void;
  onConcluido: () => void;
}

// Troca o "Saldo rotativo + juros" da fatura por N parcelas, com o valor de parcela que o banco informou (nenhum juros é calculado aqui).
export function ParcelarSaldoModal({ saldo, cartaoNome, faturaAno, faturaMes, onClose, onConcluido }: Readonly<ModalProps>) {
  const { sucesso, erro } = useToast();
  const [parcelas, setParcelas] = useState('12');
  const [valorParcela, setValorParcela] = useState(0);
  const [primeiraParcela, setPrimeiraParcela] = useState(mesPadraoDaPrimeiraParcela(faturaAno, faturaMes));
  const [salvando, setSalvando] = useState(false);

  const n = Number.parseInt(parcelas, 10) || 0;
  const { pronto: dadosOk, total, diferenca } = resumoDoParcelamento(saldo.valor, n, valorParcela);
  const pronto = dadosOk && !!primeiraParcela;

  async function confirmar() {
    if (!pronto || salvando) return;
    setSalvando(true);
    try {
      await api.post(`/api/financeiro/cartoes/lancamentos/${saldo.id}/parcelar-saldo`, {
        totalParcelas: n,
        valorParcela,
        primeiraParcela: `${primeiraParcela}-01`,
      });
      sucesso(`Saldo parcelado em ${n}x de ${fmt(valorParcela)}!`);
      onConcluido();
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="modal-overlay">
      <div className="modal" style={{ maxWidth: 420 }} role="dialog" aria-label="Parcelar saldo da fatura">
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Parcelar saldo da fatura</h2>
          <button className="btn-ghost" onClick={onClose} aria-label="Fechar"><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ fontSize: 13, color: 'var(--text-2)' }}>
              {saldo.descricao} — <strong>{fmt(saldo.valor)}</strong> ({cartaoNome}).
              Informe como o banco parcelou: o sistema não calcula juros, usa o valor da parcela que você digitar.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="parcelar-saldo-n">Nº de parcelas ({MIN_PARCELAS_SALDO} a {MAX_PARCELAS_SALDO})</label>
                <input id="parcelar-saldo-n" type="number" min={MIN_PARCELAS_SALDO} max={MAX_PARCELAS_SALDO} value={parcelas} onChange={e => setParcelas(e.target.value)} />
              </div>
              <div className="form-group">
                <span className="form-label" id="parcelar-saldo-valor">Valor da parcela (R$)</span>
                <div aria-labelledby="parcelar-saldo-valor">
                  <InputMoeda value={valorParcela} onChange={setValorParcela} placeholder="0,00" autoFocus />
                </div>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="parcelar-saldo-mes">1ª parcela (mês da fatura)</label>
              <input id="parcelar-saldo-mes" type="month" value={primeiraParcela} onChange={e => setPrimeiraParcela(e.target.value)} />
              <span style={{ fontSize: 11, color: 'var(--text-3)' }}>O dia vem do vencimento do cartão.</span>
            </div>
            <p style={{ fontSize: 11, color: 'var(--text-3)' }}>
              Depois de parcelar, não desfaça o pagamento parcial da fatura anterior: as parcelas ficam independentes e seriam cobradas em duplicidade.
            </p>
            {pronto && (
              <div style={{ fontSize: 13, borderRadius: 8, padding: 10 }}>
                <div>Total parcelado: <strong>{n}x {fmt(valorParcela)} = {fmt(total)}</strong></div>
                <div style={{ color: 'var(--text-3)' }}>
                  {diferenca >= 0 ? 'Juros' : 'Desconto'} em relação ao saldo: {fmt(Math.abs(diferenca))}
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" disabled={!pronto || salvando} onClick={confirmar}>{salvando ? 'Parcelando…' : 'Parcelar'}</button>
        </div>
      </div>
    </div>
  );
}

interface AcaoProps {
  item: SaldoParaParcelar;
  cartaoNome: string;
  faturaAno: number;
  faturaMes: number;
  onConcluido: () => void;
}

// Botão "Parcelar" do item de saldo rotativo da fatura + o modal (usado nas telas desktop e mobile)
export function ParcelarSaldoAcao({ item, cartaoNome, faturaAno, faturaMes, onConcluido }: Readonly<AcaoProps>) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button className="btn-ghost" style={{ padding: '4px 6px', fontSize: 11 }} title="Parcelar este saldo com o valor da parcela do banco" onClick={() => setAberto(true)}>Parcelar</button>
      {aberto && (
        <ParcelarSaldoModal saldo={item} cartaoNome={cartaoNome} faturaAno={faturaAno} faturaMes={faturaMes}
          onClose={() => setAberto(false)} onConcluido={() => { setAberto(false); onConcluido(); }} />
      )}
    </>
  );
}
