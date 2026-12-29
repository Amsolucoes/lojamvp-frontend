import { ShoppingCart, Package, TrendingUp, AlertTriangle, Clock, Store, Wallet, Filter, Users2, Home, ArrowUpRight, ArrowDownRight, CreditCard } from 'lucide-react';
import { BarraFixaMobile } from '../components/BarraFixaMobile';
import { useApp } from '../context/AppContext';
import { Venda, ItemVenda } from '../types';
import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { DashboardFinanceiro } from './DashboardFinanceiro';
import { FinanceiroMobile } from './financeiro/FinanceiroMobile';
import { FinanceiroNovoMobile } from './financeiro/novo/FinanceiroNovoMobile';
import { useFinanceiroNovo } from '../hooks/useFinanceiroNovo';
import { useIsMobile } from '../hooks/useIsMobile';
import { DashboardCorretora } from './DashboardCorretora';
import { DashboardTurmas } from './DashboardTurmas';
import { DashboardChacara } from './DashboardChacara';
import './Dashboard.css';

function fmt(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

const LABEL_PAG: Record<string, string> = {
  dinheiro: 'Dinheiro', pix: 'Pix', credito: 'Crédito', debito: 'Débito', carteira: 'Carteira (a receber)',
};
const COR_PAG: Record<string, string> = {
  dinheiro: 'var(--green)', pix: 'var(--blue)', credito: 'var(--accent)', debito: 'var(--yellow)', carteira: 'var(--red)',
};
const PALETA_ORIGEM = ['var(--green)', 'var(--blue)', 'var(--accent)', 'var(--yellow)', 'var(--text-3)'];

// Lê formasPagamento seja string JSON ou array já parseado
function parseFormas(fp: any): any[] {
  if (!fp) return [];
  if (Array.isArray(fp)) return fp;
  try { return JSON.parse(fp); } catch { return []; }
}

export function Dashboard() {
  const { temProdutos, temServicos, temTurmas, temFinanceiro, temCorretora, temChacaraReservas } = useApp();
  const isMobile = useIsMobile();
  const [financeiroNovo] = useFinanceiroNovo();

  const abasDisponiveis = [
    ...(temProdutos || temServicos ? [{ chave: 'loja' as const, label: 'Loja', Icon: Store }] : []),
    ...(temTurmas && !temProdutos && !temServicos ? [{ chave: 'turmas' as const, label: 'Turmas', Icon: Users2 }] : []),
    ...(temCorretora ? [{ chave: 'corretora' as const, label: 'Corretora', Icon: Filter }] : []),
    ...(temChacaraReservas && !temProdutos && !temServicos ? [{ chave: 'chacara' as const, label: 'Chácara', Icon: Home }] : []),
    ...(temFinanceiro ? [{ chave: 'financeiro' as const, label: 'Financeiro', Icon: Wallet }] : []),
  ];

  const [abaDash, setAbaDash] = useState(abasDisponiveis[0]?.chave ?? 'loja');

  useEffect(() => {
    if (abasDisponiveis.length > 0 && !abasDisponiveis.some(a => a.chave === abaDash)) {
      setAbaDash(abasDisponiveis[0].chave);
    }
  }, [temProdutos, temServicos, temTurmas, temCorretora, temFinanceiro, temChacaraReservas]);

  // Só existe 1 dashboard aplicável — renderiza direto, sem abas
  if (abasDisponiveis.length <= 1) {
    const unica = abasDisponiveis[0]?.chave ?? 'loja';
    if (unica === 'financeiro') return isMobile ? (financeiroNovo ? <FinanceiroNovoMobile /> : <FinanceiroMobile />) : <DashboardFinanceiro />;
    if (unica === 'corretora') return <DashboardCorretora />;
    if (unica === 'turmas') return <DashboardTurmas />;
    if (unica === 'chacara') return <DashboardChacara />;
    return <DashboardLoja />;
  }

  return (
    <div className="page">
      {/* No celular as abas (Loja / Financeiro...) ficam presas no topo enquanto o dashboard rola */}
      <BarraFixaMobile>
        <div className="planos-tabs" style={{ marginBottom: 20 }}>
          {abasDisponiveis.map(a => (
            <button key={a.chave} className={`planos-tab${abaDash === a.chave ? ' ativo' : ''}`} onClick={() => setAbaDash(a.chave)}>
              <a.Icon size={15} /> {a.label}
            </button>
          ))}
        </div>
      </BarraFixaMobile>
      {abaDash === 'loja' && <DashboardLoja />}
      {abaDash === 'financeiro' && <DashboardFinanceiro />}
      {abaDash === 'corretora' && <DashboardCorretora />}
      {abaDash === 'turmas' && <DashboardTurmas />}
      {abaDash === 'chacara' && <DashboardChacara />}
    </div>
  );
}

interface MovimentoCaixa {
  id: string;
  tipo: 'entrada' | 'saida';
  valor: number;
  data: string;
  origemNome: string | null;
  observacao: string | null;
}

function DashboardLoja() {
  const { produtos, clientes, vendas, temServicos } = useApp();
  const [movimentos, setMovimentos] = useState<MovimentoCaixa[]>([]);

  useEffect(() => {
    api.get<MovimentoCaixa[]>('/api/movimentos-caixa').then(setMovimentos).catch(() => {});
  }, []);

  const agora = new Date();
  const hoje = agora.toDateString();
  const ontemDate = new Date(agora); ontemDate.setDate(agora.getDate() - 1);
  const ontem = ontemDate.toDateString();

  const vendasHoje = vendas.filter(v => new Date(v.criadaEm).toDateString() === hoje);
  const totalHoje = vendasHoje.reduce((s, v) => s + v.totalFinal, 0);
  const vendasOntem = vendas.filter(v => new Date(v.criadaEm).toDateString() === ontem);
  const totalOntem = vendasOntem.reduce((s, v) => s + v.totalFinal, 0);
  const temComparacaoOntem = vendasOntem.length > 0;
  const variacaoVsOntem = temComparacaoOntem ? ((totalHoje - totalOntem) / totalOntem) * 100 : 0;
  const ticketMedioHoje = vendasHoje.length > 0 ? totalHoje / vendasHoje.length : 0;

  // Mesmo dia da semana passada — comparação mais justa que "vs ontem"
  // quando o dia da semana tem perfil de venda diferente (ex: sábado vs domingo).
  const semanaPassadaDate = new Date(agora); semanaPassadaDate.setDate(agora.getDate() - 7);
  const semanaPassada = semanaPassadaDate.toDateString();
  const vendasSemanaPassadaMesmoDia = vendas.filter(v => new Date(v.criadaEm).toDateString() === semanaPassada);
  const totalSemanaPassadaMesmoDia = vendasSemanaPassadaMesmoDia.reduce((s, v) => s + v.totalFinal, 0);
  const temComparacaoSemanaPassada = vendasSemanaPassadaMesmoDia.length > 0;
  const variacaoVsSemanaPassada = temComparacaoSemanaPassada
    ? ((totalHoje - totalSemanaPassadaMesmoDia) / totalSemanaPassadaMesmoDia) * 100 : 0;

  const movimentosHoje = movimentos.filter(m => new Date(m.data).toDateString() === hoje);
  const entradasManuaisHoje = movimentosHoje.filter(m => m.tipo === 'entrada').reduce((s, m) => s + m.valor, 0);
  const sangriasHoje = movimentosHoje.filter(m => m.tipo === 'saida').reduce((s, m) => s + m.valor, 0);
  const ajusteCaixaHoje = entradasManuaisHoje - sangriasHoje;
  const alertasEstoque = produtos.filter(p => p.ativo && p.estoque <= p.estoqueMinimo);
  const produtosAtivos = produtos.filter(p => p.ativo).length;

  // Vendas no mês — compara com o mesmo número de dias do mês passado (mês
  // corrido inteiro vs um recorte parcial não seria uma comparação justa).
  const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);
  const vendasMes = vendas.filter(v => new Date(v.criadaEm) >= inicioMes);
  const totalMes = vendasMes.reduce((s, v) => s + v.totalFinal, 0);
  const inicioMesPassado = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);
  const fimMesPassadoMesmoPeriodo = new Date(agora.getFullYear(), agora.getMonth() - 1, agora.getDate(), 23, 59, 59);
  const vendasMesPassadoMesmoPeriodo = vendas.filter(v => {
    const d = new Date(v.criadaEm);
    return d >= inicioMesPassado && d <= fimMesPassadoMesmoPeriodo;
  });
  const totalMesPassadoMesmoPeriodo = vendasMesPassadoMesmoPeriodo.reduce((s, v) => s + v.totalFinal, 0);
  const temComparacaoMes = totalMesPassadoMesmoPeriodo > 0;
  const variacaoVsMesPassado = temComparacaoMes
    ? ((totalMes - totalMesPassadoMesmoPeriodo) / totalMesPassadoMesmoPeriodo) * 100 : 0;

  // Janela dos últimos 7 dias (hoje incluso) — usada no gráfico, em "clientes
  // novos" e nos "mais vendidos da semana", todos com o mesmo recorte.
  const inicioSemana = new Date(agora); inicioSemana.setDate(agora.getDate() - 6); inicioSemana.setHours(0, 0, 0, 0);
  const clientesNovosSemana = clientes.filter(c => new Date(c.criadoEm) >= inicioSemana).length;

  const ultimos7Dias = Array.from({ length: 7 }, (_, i) => {
    const dia = new Date(agora); dia.setDate(agora.getDate() - (6 - i));
    const diaStr = dia.toDateString();
    const valor = vendas.filter(v => new Date(v.criadaEm).toDateString() === diaStr).reduce((s, v) => s + v.totalFinal, 0);
    return { label: dia.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''), valor, isHoje: diaStr === hoje };
  });
  const maxSemana = Math.max(...ultimos7Dias.map(d => d.valor), 1);
  const totalSemana = ultimos7Dias.reduce((s, d) => s + d.valor, 0);
  const diasComVendaSemana = ultimos7Dias.filter(d => d.valor > 0).length;
  const mediaDiariaSemana = diasComVendaSemana > 0 ? totalSemana / diasComVendaSemana : 0;
  const melhorDiaSemana = [...ultimos7Dias].sort((a, b) => b.valor - a.valor)[0];

  const vendasSemana = vendas.filter(v => new Date(v.criadaEm) >= inicioSemana);
  const ticketMedio7d = vendasSemana.length > 0 ? totalSemana / vendasSemana.length : 0;

  // Formas de pagamento — usa hoje normalmente, mas cai pros últimos 7 dias
  // quando ainda não houve venda hoje (evita card vazio logo cedo no dia).
  const usarFormasSemana = totalHoje <= 0;
  const vendasParaFormas = usarFormasSemana ? vendasSemana : vendasHoje;
  const totalFormas = usarFormasSemana ? totalSemana : totalHoje;
  const totalPorForma: Record<string, number> = {};
  vendasParaFormas.forEach(v => {
    const formas = parseFormas(v.formasPagamento);
    if (formas.length > 0) {
      formas.forEach((f: any) => { totalPorForma[f.forma] = (totalPorForma[f.forma] ?? 0) + f.valor; });
    } else {
      totalPorForma[v.formaPagamento] = (totalPorForma[v.formaPagamento] ?? 0) + v.totalFinal;
    }
  });
  const formasPagamentoPeriodo = Object.entries(totalPorForma)
    .map(([forma, valor]) => ({ forma, valor }))
    .sort((a, b) => b.valor - a.valor);

  // Vendas por origem (ex: Site, Loja física) — só aparece se a loja usa
  // o campo de origem; senão a lista sai vazia e o card correspondente some.
  const nomesOrigemSemana = [...new Set(vendasSemana.map(v => v.origemNome).filter(Boolean))] as string[];
  const porOrigemSemana = nomesOrigemSemana.map(nome => {
    const vs = vendasSemana.filter(v => v.origemNome === nome);
    return { origem: nome, qtd: vs.length, valor: vs.reduce((s, v) => s + v.totalFinal, 0) };
  }).sort((a, b) => b.valor - a.valor);
  const totalOrigemSemana = porOrigemSemana.reduce((s, o) => s + o.valor, 0);

  const itensSemana = vendasSemana.flatMap((v: Venda) => v.itens.filter((i: ItemVenda) => !i.cancelado));
  const topSemana = [...produtos]
    .map(p => ({ produto: p, qtd: itensSemana.filter((i: ItemVenda) => i.produtoId === p.id).reduce((s: number, i: ItemVenda) => s + i.quantidade, 0) }))
    .filter(x => x.qtd > 0)
    .sort((a, b) => b.qtd - a.qtd)
    .slice(0, 5);

  const [situacao, setSituacao] = useState<any>(null);
  const [assinantes, setAssinantes] = useState<any[]>([]);

  useEffect(() => {
    api.get('/api/loja/situacao').then(setSituacao).catch(() => {});
  }, []);

  useEffect(() => {
    if (temServicos) {
      api.get<any[]>('/api/planos/assinantes').then(setAssinantes).catch(() => {});
    }
  }, [temServicos]);

  const receitaRecorrente = assinantes.reduce((s, a) => s + (a.valor ?? 0), 0);

  return (
    <div className="page">
      {situacao && (situacao.fase === 'trial' || situacao.fase === 'carencia') && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '14px 18px', borderRadius: 12, marginBottom: 16,
          background: situacao.fase === 'carencia' ? 'rgba(239,68,68,0.1)' : 'rgba(99,102,241,0.1)',
          border: `1px solid ${situacao.fase === 'carencia' ? 'rgba(239,68,68,0.3)' : 'rgba(99,102,241,0.3)'}`,
          flexWrap: 'wrap',
        }}>
          <Clock size={18} style={{ color: situacao.fase === 'carencia' ? 'var(--red)' : 'var(--blue, #6366f1)', flexShrink: 0 }} />
          <div style={{ fontSize: 14, lineHeight: 1.5, flex: 1, minWidth: 200 }}>
            {situacao.fase === 'trial' ? (
              situacao.diasRestantes > 0 ? (
                <>Seu período de teste termina em <strong>{situacao.diasRestantes} {situacao.diasRestantes === 1 ? 'dia' : 'dias'}</strong>. Assine para continuar usando sem interrupções.</>
              ) : (
                <>Seu teste termina <strong>hoje</strong>. Faça o pagamento para continuar.</>
              )
            ) : (
              <>Sua fatura está vencida. Você tem <strong>{situacao.diasRestantes} {situacao.diasRestantes === 1 ? 'dia' : 'dias'}</strong> para pagar antes do bloqueio.</>
            )}
          </div>
            <button
            onClick={() => window.open('https://admin.aldevsoftware.com.br', '_blank')}
            style={{
              background: situacao.fase === 'carencia' ? 'var(--red)' : 'var(--blue, #6366f1)',
              color: '#fff', padding: '9px 16px', borderRadius: 8, border: 'none', cursor: 'pointer',
              fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap',
            }}
          >
            {situacao.fase === 'carencia' ? 'Pagar agora' : 'Ver assinatura'}
          </button>
        </div>
      )}
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">
            {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
      </div>

      <div className="dash-stats">
        <div className="stat-card">
          <div className="stat-label">Vendas hoje</div>
          <div className="stat-value">{fmt(totalHoje)}</div>
          <div className="stat-sub">
            {vendasHoje.length} transação(ões)
            {temComparacaoOntem && (
              <span style={{ marginLeft: 8, color: variacaoVsOntem >= 0 ? 'var(--green)' : 'var(--red)', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                {variacaoVsOntem >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                {Math.abs(variacaoVsOntem).toFixed(0)}% vs ontem
              </span>
            )}
            {temComparacaoSemanaPassada && (
              <span style={{ marginLeft: 8, color: variacaoVsSemanaPassada >= 0 ? 'var(--green)' : 'var(--red)', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                {variacaoVsSemanaPassada >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                {Math.abs(variacaoVsSemanaPassada).toFixed(0)}% vs sem. passada
              </span>
            )}
          </div>
          {ajusteCaixaHoje !== 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)', fontSize: 12 }}>
              <span style={{ color: 'var(--text-3)' }}>Total do dia</span>
              <strong>{fmt(totalHoje + ajusteCaixaHoje)}</strong>
            </div>
          )}
        </div>
        <div className="stat-card">
          <div className="stat-label">Vendas no mês</div>
          <div className="stat-value">{fmt(totalMes)}</div>
          <div className="stat-sub">
            {vendasMes.length} transação(ões)
            {temComparacaoMes && (
              <span style={{ marginLeft: 8, color: variacaoVsMesPassado >= 0 ? 'var(--green)' : 'var(--red)', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                {variacaoVsMesPassado >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                {Math.abs(variacaoVsMesPassado).toFixed(0)}% vs mês passado
              </span>
            )}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Ticket médio</div>
          <div className="stat-value">{fmt(ticketMedioHoje)}</div>
          <div className="stat-sub">por venda hoje</div>
          {vendasSemana.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)', fontSize: 12 }}>
              <span style={{ color: 'var(--text-3)' }}>Média 7 dias</span>
              <strong>{fmt(ticketMedio7d)}</strong>
            </div>
          )}
        </div>
        <div className="stat-card">
          <div className="stat-label">Produtos ativos</div>
          <div className="stat-value">{produtosAtivos}</div>
          <div className="stat-sub">no catálogo</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Clientes cadastrados</div>
          <div className="stat-value">{clientes.length}</div>
          <div className="stat-sub">
            total
            {clientesNovosSemana > 0 && <span style={{ color: 'var(--accent)', marginLeft: 6 }}>· +{clientesNovosSemana} esta semana</span>}
          </div>
        </div>
        <div className="stat-card" style={alertasEstoque.length > 0 ? { borderColor: 'rgba(251,191,36,0.3)' } : {}}>
          <div className="stat-label">Alertas de estoque</div>
          <div className="stat-value" style={alertasEstoque.length > 0 ? { color: 'var(--yellow)' } : {}}>
            {alertasEstoque.length}
          </div>
          <div className="stat-sub">produto(s) com estoque baixo</div>
        </div>
        {temServicos && (
          <div className="stat-card">
            <div className="stat-label">Assinantes</div>
            <div className="stat-value">{assinantes.length}</div>
            <div className="stat-sub">{fmt(receitaRecorrente)}/mês recorrente</div>
          </div>
        )}
        {(entradasManuaisHoje > 0 || sangriasHoje > 0) && (
          <div className="stat-card" style={ajusteCaixaHoje < 0 ? { borderColor: 'rgba(248,113,113,0.3)' } : {}}>
            <div className="stat-label">↕️ Ajustes de caixa hoje</div>
            <div className="stat-value" style={{ fontSize: 20, color: ajusteCaixaHoje >= 0 ? 'var(--green)' : 'var(--red)' }}>
              {ajusteCaixaHoje >= 0 ? '+' : ''}{fmt(ajusteCaixaHoje)}
            </div>
            <div className="stat-sub">
              {entradasManuaisHoje > 0 && `+${fmt(entradasManuaisHoje)} entrada`}
              {entradasManuaisHoje > 0 && sangriasHoje > 0 && ' · '}
              {sangriasHoje > 0 && `-${fmt(sangriasHoje)} sangria`}
            </div>
          </div>
        )}
      </div>

      <div className="card dash-week-card">
        <div className="dash-card-header">
          <div className="dash-card-title"><TrendingUp size={15} /> Vendas — últimos 7 dias</div>
          {totalSemana > 0 && (
            <div className="dash-week-summary">
              <div className="dash-week-summary-total">{fmt(totalSemana)}</div>
              <div className="dash-week-summary-sub">
                média {fmt(mediaDiariaSemana)}/dia
                {melhorDiaSemana.valor > 0 && ` · melhor dia: ${melhorDiaSemana.label}`}
              </div>
            </div>
          )}
        </div>
        <div className="dash-week-chart">
          {ultimos7Dias.map((d, i) => (
            <div key={i} className={`dash-week-col${d.isHoje ? ' hoje' : ''}`}>
              <div className="dash-week-bar-wrap">
                {d.valor > 0 && <span className="dash-week-tip">{fmt(d.valor)}</span>}
                <div className="dash-week-bar" style={{ height: `${Math.max(d.valor > 0 ? 4 : 2, (d.valor / maxSemana) * 100)}%` }} />
              </div>
              <span className="dash-week-label">{d.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="dash-grid">
        {/* Vendas recentes */}
        <div className="card">
          <div className="dash-card-header">
            <div className="dash-card-title"><ShoppingCart size={15} /> Vendas recentes</div>
          </div>
          {vendas.length === 0 ? (
            <div className="empty" style={{ padding: '30px 0' }}>
              <p>Nenhuma venda registrada ainda.</p>
            </div>
          ) : (
            <>
              {/* Tabela — desktop */}
              <div className="table-wrap dash-table-desktop">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th><th>Cliente</th><th>Total</th><th>Pagamento</th><th>Data</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...vendas].reverse().slice(0, 8).map(v => (
                      <tr key={v.id}>
                        <td><span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--text-3)' }}>#{v.id.slice(-6)}</span></td>
                        <td>{v.nomeCliente || <span style={{ color: 'var(--text-3)' }}>—</span>}</td>
                        <td style={{ color: 'var(--green)', fontWeight: 500 }}>{fmt(v.totalFinal)}</td>
                        <td>
                          {v.formasPagamento ? (
                            JSON.parse(v.formasPagamento).map((f: any) => (
                              <div key={f.forma} style={{ fontSize: 11 }}>
                                <span className={`badge badge-${f.forma === 'pix' ? 'blue' : f.forma === 'dinheiro' ? 'green' : 'accent'}`}>
                                  {f.forma}
                                </span>
                                <span style={{ color: 'var(--text-3)', marginLeft: 4 }}>{fmt(f.valor)}</span>
                              </div>
                            ))
                          ) : (
                            <span className={`badge badge-${v.formaPagamento === 'pix' ? 'blue' : v.formaPagamento === 'dinheiro' ? 'green' : 'accent'}`}>
                              {v.formaPagamento}
                            </span>
                          )}
                        </td>
                        <td style={{ color: 'var(--text-3)' }}>
                          {new Date(v.criadaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Cards — mobile */}
              <div className="dash-vendas-mobile">
                {[...vendas].reverse().slice(0, 8).map(v => (
                  <div key={v.id} className="dash-venda-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--text-3)' }}>#{v.id.slice(-6)}</span>
                      <span style={{ color: 'var(--green)', fontWeight: 600 }}>{fmt(v.totalFinal)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                      <span style={{ fontSize: 13, color: 'var(--text-2)' }}>{v.nomeCliente || '—'}</span>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span className={`badge badge-${v.formaPagamento === 'pix' ? 'blue' : v.formaPagamento === 'dinheiro' ? 'green' : 'accent'}`}>
                          {v.formaPagamento}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-3)' }}>
                          {new Date(v.criadaEm).toLocaleTimeString('pt-BR', { day: '2-digit', month: '2-digit' })}{' '}
                          {new Date(v.criadaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Alertas de estoque */}
        {alertasEstoque.length > 0 && (
          <div className="card dash-alerts">
            <div className="dash-card-header">
              <div className="dash-card-title" style={{ color: 'var(--yellow)' }}>
                <AlertTriangle size={15} /> Estoque baixo
              </div>
            </div>
            <div className="dash-alerts-scroll">
              {alertasEstoque.map(p => (
                <div key={p.id} className="alert-row">
                  <span>{p.nome}</span>
                  <span className="badge badge-yellow">{p.estoque} un.</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="dash-grid-secundario">
        <div className="card">
          <div className="dash-card-header">
            <div className="dash-card-title">
              <CreditCard size={15} /> Formas de pagamento {usarFormasSemana ? '— 7 dias' : 'hoje'}
            </div>
          </div>
          {formasPagamentoPeriodo.length === 0 || totalFormas <= 0 ? (
            <div className="empty" style={{ padding: '20px 0' }}><p>Nenhuma venda nos últimos 7 dias ainda.</p></div>
          ) : (
            <>
              <div style={{ display: 'flex', height: 10, borderRadius: 6, overflow: 'hidden', marginBottom: 12 }}>
                {formasPagamentoPeriodo.map(f => (
                  <div key={f.forma} style={{ width: `${(f.valor / totalFormas) * 100}%`, background: COR_PAG[f.forma] ?? 'var(--text-3)' }} />
                ))}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {formasPagamentoPeriodo.map(f => (
                  <div key={f.forma} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: COR_PAG[f.forma] ?? 'var(--text-3)' }} />
                      {LABEL_PAG[f.forma] ?? f.forma}
                    </span>
                    <span style={{ color: 'var(--text-3)' }}>{((f.valor / totalFormas) * 100).toFixed(0)}% · {fmt(f.valor)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="card">
          <div className="dash-card-header">
            <div className="dash-card-title"><TrendingUp size={15} /> Mais vendidos esta semana</div>
          </div>
          {topSemana.length === 0 ? (
            <div className="empty" style={{ padding: '20px 0' }}><p>Sem vendas nos últimos 7 dias.</p></div>
          ) : topSemana.map((x, i: number) => (
            <div key={x.produto.id} className="top-row">
              <span className="top-rank">#{i + 1}</span>
              <span className="top-nome">{x.produto.nome}</span>
              <span className="top-qtd">{x.qtd} un.</span>
            </div>
          ))}
        </div>
        {porOrigemSemana.length > 0 && (
          <div className="card" style={{ gridColumn: '1 / -1' }}>
            <div className="dash-card-header">
              <div className="dash-card-title"><Store size={15} /> Vendas por origem — 7 dias</div>
            </div>
            <div style={{ display: 'flex', height: 10, borderRadius: 6, overflow: 'hidden', marginBottom: 12 }}>
              {porOrigemSemana.map((o, i) => (
                <div key={o.origem} style={{ width: `${(o.valor / totalOrigemSemana) * 100}%`, background: PALETA_ORIGEM[i % PALETA_ORIGEM.length] }} />
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 24px' }}>
              {porOrigemSemana.map((o, i) => (
                <div key={o.origem} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, minWidth: 180, flex: 1 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: PALETA_ORIGEM[i % PALETA_ORIGEM.length] }} />
                    {o.origem}
                    <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>({o.qtd})</span>
                  </span>
                  <span style={{ color: 'var(--text-3)' }}>{((o.valor / totalOrigemSemana) * 100).toFixed(0)}% · {fmt(o.valor)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="dash-fab-spacer" />
    </div>
  );
}
