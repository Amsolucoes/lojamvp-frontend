import { ChevronLeft, ChevronRight, AlertTriangle } from 'lucide-react';
import { MESES_NOME, navegarMes, saldoDoMes, totalEmAberto, type ResumoMensal } from '../../utils/resumoMes';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

interface Props {
  mes: number;          // 0-11
  ano: number;
  resumo: ResumoMensal | null;
  carregando?: boolean;
  onMudarMes: (mes: number, ano: number) => void;
  onAbrir: (tipo: 'pagar' | 'receber') => void;
}

// Topo da tela inicial do Financeiro no celular: mês, saldo do mês, a pagar e a receber.
export function ResumoDoMesMobile({ mes, ano, resumo, carregando, onMudarMes, onAbrir }: Props) {
  function ir(delta: number) {
    const n = navegarMes(mes, ano, delta);
    onMudarMes(n.mes, n.ano);
  }
  const saldo = saldoDoMes(resumo);
  const corSaldo = saldo > 0 ? 'var(--green)' : saldo < 0 ? 'var(--red)' : 'var(--text-1)';
  const vencidoPagar = resumo?.pagar.qtdVencido ?? 0;
  const vencidoReceber = resumo?.receber.qtdVencido ?? 0;

  return (
    <div className="card fm-hero">
      <div className="fm-hero-mes">
        <button type="button" aria-label="Mês anterior" onClick={() => ir(-1)}><ChevronLeft size={18} /></button>
        <span>{MESES_NOME[mes]} {ano}</span>
        <button type="button" aria-label="Próximo mês" onClick={() => ir(1)}><ChevronRight size={18} /></button>
      </div>

      {carregando ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '28px 0' }}><div className="layout-spinner" /></div>
      ) : (
        <>
          <div className="fm-hero-rotulo">Saldo do mês</div>
          <div className="fm-hero-saldo" style={{ color: corSaldo }}>{fmt(saldo)}</div>

          <div className="fm-hero-tiles">
            <button type="button" className="fm-hero-tile fm-hero-tile-pagar" onClick={() => onAbrir('pagar')}>
              <span className="fm-hero-tile-rotulo">A pagar</span>
              <strong>{fmt(totalEmAberto(resumo?.pagar))}</strong>
              <small>Pago {fmt(resumo?.pagar.totalPago ?? 0)}</small>
            </button>
            <button type="button" className="fm-hero-tile fm-hero-tile-receber" onClick={() => onAbrir('receber')}>
              <span className="fm-hero-tile-rotulo">A receber</span>
              <strong>{fmt(totalEmAberto(resumo?.receber))}</strong>
              <small>Recebido {fmt(resumo?.receber.totalPago ?? 0)}</small>
            </button>
          </div>

          {vencidoPagar + vencidoReceber > 0 && (
            <div className="fm-hero-vencidos">
              {vencidoPagar > 0 && (
                <button type="button" onClick={() => onAbrir('pagar')}>
                  <AlertTriangle size={14} /> {vencidoPagar} a pagar vencido{vencidoPagar > 1 ? 's' : ''} · {fmt(resumo?.pagar.totalVencido ?? 0)}
                </button>
              )}
              {vencidoReceber > 0 && (
                <button type="button" onClick={() => onAbrir('receber')}>
                  <AlertTriangle size={14} /> {vencidoReceber} a receber vencido{vencidoReceber > 1 ? 's' : ''} · {fmt(resumo?.receber.totalVencido ?? 0)}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
