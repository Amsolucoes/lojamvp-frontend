import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { api } from '../../../services/api';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import { BankBadge } from '../../../utils/bancos';
import { saldoDoMes, totalEmAberto, type ResumoMensal } from '../../../utils/resumoMes';
import type { FiltroSituacaoMov, FiltroTipoMov } from '../../../utils/movimentosNovo';

interface Conta { id: string; nome: string; saldoAtual: number; ativa: boolean; banco?: string | null }
interface Alerta { id: string; descricao: string; tipo: string; valor: number; vencimento: string; origem: string }

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const corDe = (n: number) => (n > 0 ? 'var(--green)' : n < 0 ? 'var(--red)' : 'var(--text-1)');
const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

interface Props {
  mes: number; // 0-11
  ano: number;
  onAbrirMovimentos: (tipo: FiltroTipoMov, situacao: FiltroSituacaoMov) => void;
}

// Aba Início do novo financeiro: saldo do mês, o que falta pagar/receber, avisos dos próximos dias e saldo de cada conta.
export function InicioNovo({ mes, ano, onAbrirMovimentos }: Props) {
  const [resumo, setResumo] = useState<ResumoMensal | null>(null);
  const [carregandoResumo, setCarregandoResumo] = useState(true);
  const [contas, setContas] = useState<Conta[] | null>(null);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let vivo = true;
    setCarregandoResumo(true);
    api.get<ResumoMensal>(`/api/financeiro/resumo-mensal?ano=${ano}&mes=${mes + 1}`)
      .then(r => { if (vivo) { setResumo(r); setErro(false); } })
      .catch(() => { if (vivo) setErro(true); })
      .finally(() => { if (vivo) setCarregandoResumo(false); });
    return () => { vivo = false; };
  }, [mes, ano]);

  useEffect(() => {
    let vivo = true;
    api.get<Conta[]>('/api/financeiro/contas').then(c => { if (vivo) setContas(c); }).catch(() => { if (vivo) setContas([]); });
    api.get<Alerta[]>('/api/financeiro/alertas-vencimento?dias=7').then(a => { if (vivo) setAlertas(a); }).catch(() => { /* sem avisos */ });
    return () => { vivo = false; };
  }, []);

  const saldo = saldoDoMes(resumo);
  const vencidoPagar = resumo?.pagar?.qtdVencido ?? 0;
  const vencidoReceber = resumo?.receber?.qtdVencido ?? 0;
  const ativas = (contas ?? []).filter(c => c.ativa);
  const totalContas = ativas.reduce((s, c) => s + c.saldoAtual, 0);

  return (
    <div className="fn-inicio">
      <section className="card fn-hero" aria-label="Resumo do mês">
        <div className="fn-rotulo">Saldo do mês</div>
        {carregandoResumo ? (
          <div className="fn-carregando"><div className="layout-spinner" /></div>
        ) : erro ? (
          <p className="fn-aviso-erro" role="alert">Não consegui carregar o resumo deste mês.</p>
        ) : (
          <>
            <div className="fn-saldo" style={{ color: corDe(saldo) }}><NumeroAnimado valor={saldo} /></div>
            <div className="fn-duo">
              <button type="button" className="fn-bloco fn-bloco-pagar" onClick={() => onAbrirMovimentos('despesas', 'pendentes')}>
                <span className="fn-rotulo">A pagar</span>
                <strong><NumeroAnimado valor={totalEmAberto(resumo?.pagar)} /></strong>
                <small>Pago {fmt(resumo?.pagar?.totalPago ?? 0)}</small>
              </button>
              <button type="button" className="fn-bloco fn-bloco-receber" onClick={() => onAbrirMovimentos('receitas', 'pendentes')}>
                <span className="fn-rotulo">A receber</span>
                <strong><NumeroAnimado valor={totalEmAberto(resumo?.receber)} /></strong>
                <small>Recebido {fmt(resumo?.receber?.totalPago ?? 0)}</small>
              </button>
            </div>
            {vencidoPagar + vencidoReceber > 0 && (
              <div className="fn-atrasos">
                {vencidoPagar > 0 && (
                  <button type="button" onClick={() => onAbrirMovimentos('despesas', 'atrasadas')}>
                    <AlertTriangle size={14} /> {vencidoPagar} {vencidoPagar > 1 ? 'contas a pagar atrasadas' : 'conta a pagar atrasada'} · {fmt(resumo?.pagar?.totalVencido ?? 0)}
                  </button>
                )}
                {vencidoReceber > 0 && (
                  <button type="button" onClick={() => onAbrirMovimentos('receitas', 'atrasadas')}>
                    <AlertTriangle size={14} /> {vencidoReceber} {vencidoReceber > 1 ? 'recebimentos atrasados' : 'recebimento atrasado'} · {fmt(resumo?.receber?.totalVencido ?? 0)}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {alertas.length > 0 && (
        <section aria-label="Próximos vencimentos">
          <div className="fn-secao">Próximos 7 dias</div>
          <div className="fn-carrossel">
            {alertas.map(a => (
              <div key={`${a.origem}-${a.id}`} className="card fn-aviso">
                <span className="fn-aviso-data">{dataCurta(a.vencimento)}</span>
                <span className="fn-aviso-desc">{a.descricao}</span>
                <strong style={{ color: a.tipo === 'receber' ? 'var(--green)' : 'var(--red)' }}>{fmt(a.valor)}</strong>
              </div>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Saldo das contas">
        <div className="fn-secao">Contas</div>
        {contas === null ? (
          <div className="fn-carregando"><div className="layout-spinner" /></div>
        ) : ativas.length === 0 ? (
          <p className="fn-vazio">Nenhuma conta cadastrada ainda.</p>
        ) : (
          <div className="card fn-contas">
            {ativas.map(c => (
              <div key={c.id} className="fn-conta">
                <span className="fn-conta-nome"><BankBadge bancoId={c.banco} tamanho={22} />{c.nome}</span>
                <strong style={{ color: corDe(c.saldoAtual) }}>{fmt(c.saldoAtual)}</strong>
              </div>
            ))}
            <div className="fn-conta fn-conta-total">
              <span>Total</span>
              <strong style={{ color: corDe(totalContas) }}><NumeroAnimado valor={totalContas} /></strong>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
