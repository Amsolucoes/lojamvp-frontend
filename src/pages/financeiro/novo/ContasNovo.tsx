import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, ArrowUpDown, Plus } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import { BankBadge } from '../../../utils/bancos';
import { previstoPorConta, saldoTotalContas, usoDoChequeEspecial, type CategoriaLista, type ContaNova, type LinhaPrevisto } from '../../../utils/contasNovo';
import { ConciliacaoBancaria } from '../ConciliacaoBancaria';
import { TransferirEntreContasModal } from '../TransferirEntreContasModal';
import { CategoriasContasNovo } from './CategoriasContasNovo';
import { ContaDetalheNovo } from './ContaDetalheNovo';
import { ContaFormSheet } from './ContaFormSheet';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const corDe = (n: number) => (n > 0 ? 'var(--green)' : n < 0 ? 'var(--red)' : 'var(--text-1)');

interface Props { mes: number; ano: number } // mes 0-11

// Aba Contas do novo financeiro: saldo de cada conta, transferência entre contas e as movimentações do mês de cada uma.
export function ContasNovo({ mes, ano }: Props) {
  const { sucesso, erro: avisarErro } = useToast();
  const [nova, setNova] = useState(false);
  const [verInativas, setVerInativas] = useState(false);
  const [contas, setContas] = useState<ContaNova[] | null>(null);
  const [erro, setErro] = useState(false);
  const [aberta, setAberta] = useState<ContaNova | null>(null);
  const [transferindo, setTransferindo] = useState(false);
  const [conciliando, setConciliando] = useState(false);
  const [categorias, setCategorias] = useState<CategoriaLista[]>([]);
  const [linhas, setLinhas] = useState<LinhaPrevisto[]>([]);

  const carregar = useCallback(() => {
    let vivo = true;
    api.get<ContaNova[]>('/api/financeiro/contas')
      .then(c => { if (vivo) { setContas(c); setErro(false); setAberta(a => (a ? c.find(x => x.id === a.id) ?? a : a)); } })
      .catch(() => { if (vivo) { setContas([]); setErro(true); } });
    return () => { vivo = false; };
  }, []);

  useEffect(() => carregar(), [carregar]);

  const carregarCategorias = useCallback(() => {
    api.get<CategoriaLista[]>('/api/financeiro/categorias').then(c => setCategorias(Array.isArray(c) ? c : [])).catch(() => { /* sem lista */ });
  }, []);
  useEffect(() => { carregarCategorias(); }, [carregarCategorias]);

  // O que ainda vai entrar e sair de cada conta no mês: dá o "previsto no mês" de cada cartão de conta.
  useEffect(() => {
    let vivo = true;
    const de = new Date(ano, mes, 1).toISOString(), ate = new Date(ano, mes + 1, 0).toISOString();
    type Linha = { contaBancariaId?: string | null; valor: number; status: string };
    Promise.all([
      api.get<Linha[]>(`/api/financeiro/pagar-unificado?ano=${ano}&mes=${mes + 1}&modo=agrupado`),
      api.get<Linha[]>(`/api/financeiro/receber-unificado?de=${de}&ate=${ate}`),
    ]).then(([pagar, receber]) => {
      if (!vivo) return;
      setLinhas([...(Array.isArray(pagar) ? pagar : []).map(l => ({ ...l, tipo: 'pagar' as const })), ...(Array.isArray(receber) ? receber : []).map(l => ({ ...l, tipo: 'receber' as const }))]);
    }).catch(() => { if (vivo) setLinhas([]); });
    return () => { vivo = false; };
  }, [mes, ano]);

  if (aberta) {
    return <ContaDetalheNovo conta={aberta} mes={mes} ano={ano} onVoltar={() => { setAberta(null); carregar(); }} onContaMudou={carregar} />;
  }

  async function reativar(c: ContaNova) {
    try {
      await api.patch(`/api/financeiro/contas/${c.id}/ativo`, {});
      sucesso('Conta reativada.');
      carregar();
    } catch (e) { avisarErro((e as Error).message || 'Não foi possível reativar.'); }
  }

  const ativas = (contas ?? []).filter(c => c.ativa);
  const previsto = previstoPorConta(ativas, linhas);
  const inativas = (contas ?? []).filter(c => !c.ativa);
  return (
    <div className="fn-contas-aba">
      {contas === null ? (
        <div className="fn-carregando"><div className="layout-spinner" /></div>
      ) : erro ? (
        <p className="fn-aviso-erro" role="alert">Não consegui carregar as contas.</p>
      ) : ativas.length === 0 ? (
        <p className="fn-vazio">Nenhuma conta cadastrada ainda.</p>
      ) : null}
      {contas !== null && !erro && ativas.length > 0 && (
        <>
          {ativas.map(c => {
            const cheque = usoDoChequeEspecial(c.saldoAtual, c.limite);
            return (
              <button key={c.id} type="button" className="card fn-conta-card" onClick={() => setAberta(c)}>
                <span className="fn-conta-nome">
                  <BankBadge bancoId={c.banco} tamanho={28} />
                  <span className="fn-conta-textos">
                    <b>{c.nome}</b>
                    <small>previsto no mês {fmt(previsto[c.id] ?? c.saldoAtual)}</small>
                    {c.limite > 0 && <small>Cheque especial {fmt(cheque)} de {fmt(c.limite)}</small>}
                  </span>
                </span>
                <strong style={{ color: corDe(c.saldoAtual) }}><NumeroAnimado valor={c.saldoAtual} /></strong>
              </button>
            );
          })}
          <section className="card fn-conta-total" aria-label="Saldo total">
            <span className="fn-rotulo">Total</span>
            <strong style={{ color: corDe(saldoTotalContas(ativas)) }}><NumeroAnimado valor={saldoTotalContas(ativas)} /></strong>
          </section>
        </>
      )}

      {contas !== null && !erro && (
        <>
          <button type="button" className="btn-secondary fn-transferir" onClick={() => setNova(true)}><Plus size={16} /> Nova conta</button>
          {ativas.length > 1 && (
            <button type="button" className="btn-secondary fn-transferir" onClick={() => setTransferindo(true)}><ArrowLeftRight size={16} /> Transferir entre contas</button>
          )}
          <button type="button" className="card fn-conciliar" onClick={() => setConciliando(true)}>
            <span className="fn-conciliar-icone" aria-hidden="true"><ArrowUpDown size={18} /></span>
            <span className="fn-conciliar-texto"><b>Conciliação bancária</b><small>Importe o extrato do banco (Excel ou CSV) e confira com seus lançamentos.</small></span>
          </button>
        </>
      )}
      {inativas.length > 0 && (
        <>
          <button type="button" className="btn-ghost" aria-expanded={verInativas} onClick={() => setVerInativas(v => !v)}>
            {verInativas ? 'Esconder' : 'Mostrar'} contas desativadas ({inativas.length})
          </button>
          {verInativas && inativas.map(c => (
            <div key={c.id} className="card fn-conta-card fn-conta-inativa">
              <span className="fn-conta-nome"><BankBadge bancoId={c.banco} tamanho={28} />{c.nome}</span>
              <button type="button" className="btn-secondary" aria-label={`Reativar ${c.nome}`} onClick={() => void reativar(c)}>Reativar</button>
            </div>
          ))}
        </>
      )}

      {contas !== null && !erro && <CategoriasContasNovo categorias={categorias} onMudou={carregarCategorias} />}

      {conciliando && (
        <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) { setConciliando(false); carregar(); } }}>
          <div className="modal" role="dialog" aria-label="Conciliação bancária" style={{ maxWidth: 440 }}>
            <div className="modal-body fn-form fn-form-p fn-sheet-conc">
              <ConciliacaoBancaria compacto onFechar={() => { setConciliando(false); carregar(); }} />
            </div>
          </div>
        </div>
      )}

      {nova && <ContaFormSheet conta={null} onFechar={() => setNova(false)} onSalva={() => { setNova(false); carregar(); }} />}

      {transferindo && contas && (
        <TransferirEntreContasModal contas={contas} aoFechar={() => setTransferindo(false)}
          aoTransferir={() => { setTransferindo(false); carregar(); }} />
      )}
    </div>
  );
}
