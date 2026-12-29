import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, ChevronLeft, ChevronRight, FileUp } from 'lucide-react';
import { api } from '../../../services/api';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import { BankBadge } from '../../../utils/bancos';
import { saldoTotalContas, usoDoChequeEspecial, type ContaNova } from '../../../utils/contasNovo';
import { ConciliacaoBancaria } from '../ConciliacaoBancaria';
import { TransferirEntreContasModal } from '../TransferirEntreContasModal';
import { ContaDetalheNovo } from './ContaDetalheNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const corDe = (n: number) => (n > 0 ? 'var(--green)' : n < 0 ? 'var(--red)' : 'var(--text-1)');

interface Props { mes: number; ano: number } // mes 0-11

// Aba Contas do novo financeiro: saldo de cada conta, transferência entre contas e as movimentações do mês de cada uma.
export function ContasNovo({ mes, ano }: Props) {
  const [contas, setContas] = useState<ContaNova[] | null>(null);
  const [erro, setErro] = useState(false);
  const [aberta, setAberta] = useState<ContaNova | null>(null);
  const [transferindo, setTransferindo] = useState(false);
  const [conciliando, setConciliando] = useState(false);

  const carregar = useCallback(() => {
    let vivo = true;
    api.get<ContaNova[]>('/api/financeiro/contas')
      .then(c => { if (vivo) { setContas(c); setErro(false); } })
      .catch(() => { if (vivo) { setContas([]); setErro(true); } });
    return () => { vivo = false; };
  }, []);

  useEffect(() => carregar(), [carregar]);

  if (aberta) {
    return <ContaDetalheNovo conta={aberta} mes={mes} ano={ano} onVoltar={() => { setAberta(null); carregar(); }} />;
  }

  if (conciliando) {
    return (
      <div className="fn-conciliacao">
        <button type="button" className="fn-voltar" onClick={() => { setConciliando(false); carregar(); }}><ChevronLeft size={16} /> Contas</button>
        <ConciliacaoBancaria compacto />
      </div>
    );
  }

  const ativas = (contas ?? []).filter(c => c.ativa);
  return (
    <div className="fn-contas-aba">
      {contas === null ? (
        <div className="fn-carregando"><div className="layout-spinner" /></div>
      ) : erro ? (
        <p className="fn-aviso-erro" role="alert">Não consegui carregar as contas.</p>
      ) : ativas.length === 0 ? (
        <p className="fn-vazio">Nenhuma conta cadastrada ainda.</p>
      ) : (
        <>
          <section className="card fn-hero" aria-label="Saldo total">
            <div className="fn-rotulo">Saldo nas contas</div>
            <div className="fn-saldo" style={{ color: corDe(saldoTotalContas(ativas)) }}><NumeroAnimado valor={saldoTotalContas(ativas)} /></div>
            {ativas.length > 1 && (
              <button type="button" className="btn-secondary fn-transferir" onClick={() => setTransferindo(true)}>
                <ArrowLeftRight size={16} /> Transferir entre contas
              </button>
            )}
            <button type="button" className="btn-secondary fn-transferir" onClick={() => setConciliando(true)}>
              <FileUp size={16} /> Conciliar extrato do banco
            </button>
          </section>
          {ativas.map(c => {
            const cheque = usoDoChequeEspecial(c.saldoAtual, c.limite);
            return (
              <button key={c.id} type="button" className="card fn-conta-card" onClick={() => setAberta(c)}>
                <span className="fn-conta-nome"><BankBadge bancoId={c.banco} tamanho={28} />{c.nome}</span>
                <span className="fn-conta-direita">
                  <span className="fn-conta-valores">
                    <strong style={{ color: corDe(c.saldoAtual) }}>{fmt(c.saldoAtual)}</strong>
                    {c.limite > 0 && <small>Cheque especial {fmt(cheque)} de {fmt(c.limite)}</small>}
                  </span>
                  <ChevronRight size={18} />
                </span>
              </button>
            );
          })}
        </>
      )}

      {transferindo && contas && (
        <TransferirEntreContasModal contas={contas} aoFechar={() => setTransferindo(false)}
          aoTransferir={() => { setTransferindo(false); carregar(); }} />
      )}
    </div>
  );
}
