import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarraFixa } from '../../components/BarraFixa';
import { ChevronLeft, ChevronRight, ArrowLeft, TrendingUp, TrendingDown } from 'lucide-react';
import { api } from '../../services/api';
import { destinoVoltarFinanceiro } from '../../utils/navegacao';
import { BankBadge } from '../../utils/bancos';
import { ComparativoCategorias } from './ComparativoCategorias';
import { DetalheCategoriaModal } from './DetalheCategoriaModal';
import './BalancoMensal.css';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

interface ItemCategoria { nome: string; icone: string; valor: number; valorCartao?: number; valorAvulso?: number; }
interface Balanco {
  receitas: ItemCategoria[];
  despesas: ItemCategoria[];
  despesasDesmembradas?: ItemCategoria[];
  totalReceitas: number;
  totalDespesas: number;
  saldo: number;
}
interface Conta {
  id: string; nome: string; saldoAtual: number; banco?: string | null; ativa: boolean;
}

// Paleta consistente por categoria (rotação simples)
const CORES = ['#8b5cf6', '#f59e0b', '#ef4444', '#10b981', '#3b82f6', '#ec4899', '#f97316', '#06b6d4'];
function corPara(nome: string) {
  let hash = 0;
  for (let i = 0; i < nome.length; i++) hash = nome.charCodeAt(i) + ((hash << 5) - hash);
  return CORES[Math.abs(hash) % CORES.length];
}

export function BalancoMensal() {
  const navigate = useNavigate();
  const hoje = new Date();
  const [mesRef, setMesRef] = useState(hoje.getMonth());
  const [anoRef, setAnoRef] = useState(hoje.getFullYear());
  const [aba, setAba] = useState<'categoria' | 'desmembrado' | 'conta'>('categoria');
  const [balanco, setBalanco] = useState<Balanco | null>(null);
  const [contas, setContas] = useState<Conta[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [detalhe, setDetalhe] = useState<{ nome: string; mes: number; ano: number } | null>(null);

  useEffect(() => {
    setCarregando(true);
    api.get<Balanco>(`/api/financeiro/balanco-por-categoria?ano=${anoRef}&mes=${mesRef + 1}`)
      .then(setBalanco).catch(() => setBalanco(null)).finally(() => setCarregando(false));
  }, [anoRef, mesRef]);

  useEffect(() => {
    api.get<Conta[]>('/api/financeiro/contas').then(setContas).catch(() => {});
  }, []);

  useEffect(() => {
    function aoReceberPullToRefresh() {
      api.get<Balanco>(`/api/financeiro/balanco-por-categoria?ano=${anoRef}&mes=${mesRef + 1}`)
        .then(setBalanco).catch(() => setBalanco(null));
      api.get<Conta[]>('/api/financeiro/contas').then(setContas).catch(() => {});
    }
    window.addEventListener('pullToRefresh', aoReceberPullToRefresh);
    return () => window.removeEventListener('pullToRefresh', aoReceberPullToRefresh);
  }, [anoRef, mesRef]);

  function navMes(delta: number) {
    let nm = mesRef + delta, na = anoRef;
    if (nm < 0) { nm = 11; na--; }
    if (nm > 11) { nm = 0; na++; }
    setMesRef(nm); setAnoRef(na);
  }

  const despesasExibidas = aba === 'desmembrado' && balanco?.despesasDesmembradas ? balanco.despesasDesmembradas : (balanco?.despesas ?? []);
  const saldoTotalContas = contas.filter(c => c.ativa).reduce((s, c) => s + c.saldoAtual, 0);

  function irParaCategoria(tipo: 'pagar' | 'receber', nome: string) {
    const categoria = nome === 'Mensalidade/Assinatura' ? '__plano__' : nome;
    navigate(`/financeiro?aba=${tipo}&mes=${mesRef + 1}&ano=${anoRef}&categoria=${encodeURIComponent(categoria)}`);
  }

  // O card de resumo fica dentro da barra fixa do topo (junto do título, do mês e das abas)
  const resumoCard = aba !== 'conta' && !carregando && balanco ? (
            <div className="card balanco-resumo-fixo" style={{ textAlign: 'center', marginBottom: 20, padding: 20 }}>
              <div style={{ fontSize: 13, color: 'var(--text-3)' }}>Balanço</div>
              <div style={{ fontSize: 32, fontWeight: 700, color: balanco.saldo >= 0 ? 'var(--green)' : 'var(--red)', margin: '6px 0 16px' }}>
                {balanco.saldo >= 0 ? '+' : '-'}{fmt(Math.abs(balanco.saldo))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 32 }}>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)', display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                    <TrendingUp size={13} /> Receitas
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--green)' }}>{fmt(balanco.totalReceitas)}</div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-3)', display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                    <TrendingDown size={13} /> Despesas
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 600, color: 'var(--red)' }}>{fmt(balanco.totalDespesas)}</div>
                </div>
              </div>
            </div>
  ) : null;

  return (
    <div className="page" style={{ paddingBottom: 40 }}>
      <BarraFixa>
      <div className="balanco-topo">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
        <button className="btn-ghost" onClick={() => navigate(destinoVoltarFinanceiro())} style={{ padding: 8 }}>
          <ArrowLeft size={18} />
        </button>
        <h1 className="page-title" style={{ margin: 0 }}>Balanço mensal</h1>
      </div>

      {/* Navegação de mês */}
      <div className="balanco-mes" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, margin: '16px 0' }}>
        <button className="btn-secondary" onClick={() => navMes(-1)} style={{ padding: '6px 10px' }}><ChevronLeft size={16} /></button>
        <span style={{ fontWeight: 600, fontSize: 16, textTransform: 'capitalize', minWidth: 140, textAlign: 'center' }}>
          {MESES[mesRef]} {anoRef}
        </span>
        <button className="btn-secondary" onClick={() => navMes(1)} style={{ padding: '6px 10px' }}><ChevronRight size={16} /></button>
      </div>

      </div>

      {/* Toggle categoria / desmembrado por cartão / conta */}
      <div className="cx-tipo-toggle balanco-abas" style={{ marginBottom: 20, maxWidth: 560, marginLeft: 'auto', marginRight: 'auto' }}>
        <button className={aba === 'categoria' ? 'active' : ''} onClick={() => setAba('categoria')}>Balanço por categoria</button>
        <button className={aba === 'desmembrado' ? 'active' : ''} onClick={() => setAba('desmembrado')} title="Mostra as compras do cartão dentro de cada categoria">Desmembrado por cartão</button>
        <button className={aba === 'conta' ? 'active' : ''} onClick={() => setAba('conta')}>Saldo por conta</button>
      </div>
      {resumoCard}
      </BarraFixa>

      {aba !== 'conta' ? (
        carregando ? (
          <div className="empty" style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}><div className="layout-spinner" /></div>
        ) : !balanco ? (
          <div className="empty"><p>Não foi possível carregar o balanço.</p></div>
        ) : (
          <>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
              <ComparativoCategorias ano={anoRef} mes={mesRef + 1} desmembrar={aba === 'desmembrado'} onSelecionar={(nome, mes, ano) => setDetalhe({ nome, mes, ano })} />
            </div>

            {/* Categorias lado a lado */}
            <div className="balanco-cat-grid">
              <div>
                {balanco.receitas.length === 0 && <p style={{ fontSize: 13, color: 'var(--text-3)' }}>Sem receitas no mês.</p>}
                {balanco.receitas.map(r => (
                  <div key={r.nome} onClick={() => irParaCategoria('receber', r.nome)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, cursor: 'pointer' }}>
                    <div style={{
                      width: 36, height: 36, borderRadius: '50%', background: corPara(r.nome) + '33',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0,
                    }}>{r.icone}</div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, color: 'var(--text-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.nome}</div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--green)' }}>{fmt(r.valor)}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div>
                {despesasExibidas.length === 0 && <p style={{ fontSize: 13, color: 'var(--text-3)' }}>Sem despesas no mês.</p>}
                {despesasExibidas.map(d => (
                  <div key={d.nome} onClick={() => (aba === 'desmembrado' || d.nome === 'Cartão de Crédito' || d.nome === 'Financiamento de fatura') ? setDetalhe({ nome: d.nome, mes: mesRef + 1, ano: anoRef }) : irParaCategoria('pagar', d.nome)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, cursor: 'pointer' }}>
                    <div style={{
                      width: 36, height: 36, borderRadius: '50%', background: corPara(d.nome) + '33',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0,
                    }}>{d.icone}</div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, color: 'var(--text-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.nome}</div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--red)' }}>{fmt(d.valor)}</div>
                      {aba === 'desmembrado' && (d.valorCartao ?? 0) > 0 && (
                        <div style={{ fontSize: 11, color: 'var(--text-3)' }}>
                          💳 {fmt(d.valorCartao ?? 0)}{(d.valorAvulso ?? 0) > 0 && ` · avulso ${fmt(d.valorAvulso ?? 0)}`}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {detalhe && <DetalheCategoriaModal ano={detalhe.ano} mes={detalhe.mes} categoria={detalhe.nome} desmembrar={aba === 'desmembrado'} onClose={() => setDetalhe(null)} />}
          </>
        )
      ) : (
        <div className="card">
          {contas.filter(c => c.ativa).length === 0 ? (
            <div className="empty"><p>Nenhuma conta ativa cadastrada.</p></div>
          ) : (
            <>
              {contas.filter(c => c.ativa).map(c => (
                <div key={c.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <BankBadge bancoId={c.banco} />
                    <span style={{ fontSize: 14 }}>{c.nome}</span>
                  </div>
                  <strong style={{ color: c.saldoAtual >= 0 ? 'var(--green)' : 'var(--red)' }}>{fmt(c.saldoAtual)}</strong>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 14, marginTop: 4 }}>
                <span style={{ fontWeight: 600 }}>Total</span>
                <strong style={{ color: saldoTotalContas >= 0 ? 'var(--green)' : 'var(--red)' }}>{fmt(saldoTotalContas)}</strong>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}