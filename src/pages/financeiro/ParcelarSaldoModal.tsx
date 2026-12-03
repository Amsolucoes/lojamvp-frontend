import { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../services/api';
import { InputMoeda } from '../../components/InputMoeda';
import { useToast } from '../../context/ToastContext';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

interface Props {
  saldo: { id: string; descricao: string; valor: number };
  cartaoNome: string;
  mesPadrao: string;   // yyyy-MM: mês sugerido para a 1ª parcela
  onClose: () => void;
  onConcluido: () => void;
}

// Troca o "Saldo rotativo + juros" da fatura por N parcelas, com o valor de parcela que o banco informou (nenhum juros é calculado aqui).
export function ParcelarSaldoModal({ saldo, cartaoNome, mesPadrao, onClose, onConcluido }: Props) {
  const { sucesso, erro } = useToast();
  const [parcelas, setParcelas] = useState('12');
  const [valorParcela, setValorParcela] = useState(0);
  const [primeiraParcela, setPrimeiraParcela] = useState(mesPadrao);
  const [salvando, setSalvando] = useState(false);

  const n = parseInt(parcelas, 10) || 0;
  const total = Math.round(valorParcela * n * 100) / 100;
  const diferenca = Math.round((total - saldo.valor) * 100) / 100;
  const pronto = n >= 2 && n <= 24 && valorParcela > 0 && !!primeiraParcela;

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
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 420 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Parcelar saldo da fatura</h2>
          <button className="btn-ghost" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ fontSize: 13, color: 'var(--text-2)' }}>
              {saldo.descricao} — <strong>{fmt(saldo.valor)}</strong> ({cartaoNome}).
              Informe como o banco parcelou: o sistema não calcula juros, usa o valor da parcela que você digitar.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div className="form-group">
                <label className="form-label">Nº de parcelas (2 a 24)</label>
                <input type="number" min={2} max={24} value={parcelas} onChange={e => setParcelas(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Valor da parcela (R$)</label>
                <InputMoeda value={valorParcela} onChange={setValorParcela} placeholder="0,00" autoFocus />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">1ª parcela (mês da fatura)</label>
              <input type="month" value={primeiraParcela} onChange={e => setPrimeiraParcela(e.target.value)} />
              <span style={{ fontSize: 11, color: 'var(--text-3)' }}>O dia vem do vencimento do cartão.</span>
            </div>
            <p style={{ fontSize: 11, color: 'var(--text-3)' }}>
              Depois de parcelar, não desfaça o pagamento parcial da fatura anterior: as parcelas ficam independentes e seriam cobradas em duplicidade.
            </p>
            {pronto && (
              <div style={{ fontSize: 13, background: 'var(--bg-2, rgba(128,128,128,.1))', borderRadius: 8, padding: 10 }}>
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
