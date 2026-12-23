import { useState, useEffect } from 'react';
import { BarChart2, TrendingUp, Package, ShoppingCart, Calendar, ArrowUpCircle, ArrowDownCircle, Printer, Globe, Store } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import './Relatorios.css';
import { useAuth } from '../../context/AuthContext';
import { BonificacoesRelatorio } from './BonificacoesRelatorio';
import { sufixoUnidade } from '../../utils/unidade';
import { dataLocalISO } from '../../utils/data';

function fmt(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

type Periodo = '7d' | '30d' | '90d' | 'tudo' | 'custom';

const PERIODOS: { value: Periodo; label: string }[] = [
  { value: '7d',   label: 'Últimos 7 dias'  },
  { value: '30d',  label: 'Últimos 30 dias' },
  { value: '90d',  label: 'Últimos 90 dias' },
  { value: 'tudo', label: 'Todo o período'  },
];

function diasAtras(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

// Extrai variação do nome do produto — Ex: "Camiseta Hering (M / Azul)" → "M / Azul"
function extrairVariacao(nomeProduto: string): { nome: string; variacao?: string } {
  const match = nomeProduto.match(/^(.+?)\s*\((.+)\)$/);
  if (match) return { nome: match[1].trim(), variacao: match[2].trim() };
  return { nome: nomeProduto };
}

const labelPag: Record<string, string> = {
  dinheiro: 'Dinheiro', pix: 'Pix', credito: 'Crédito', debito: 'Débito', carteira: 'Carteira (a receber)',
};

// Ícone do card de entrada de caixa, de acordo com a origem (Site, Loja física, etc.)
function iconeOrigem(nome: string) {
  const n = nome.toLowerCase();
  if (n.includes('site') || n.includes('online')) return Globe;
  if (n.includes('loja') || n.includes('física') || n.includes('fisica')) return Store;
  return ArrowUpCircle;
}

interface MovimentoCaixa {
  id: string;
  tipo: 'entrada' | 'saida';
  valor: number;
  data: string;
  origemNome: string | null;
  observacao: string | null;
}

export function Relatorios() {
  const { vendas, produtos, trocas } = useApp();
  const { usuario } = useAuth();
  const [movimentos, setMovimentos] = useState<MovimentoCaixa[]>([]);

  useEffect(() => {
    api.get<MovimentoCaixa[]>('/api/movimentos-caixa').then(setMovimentos).catch(() => {});
  }, []);

  function fmtQtdProd(produtoId: string, qtd: number): string {
    const prod = produtos.find(p => p.id === produtoId);
    if (prod?.tipoVenda === 'fracionado') {
      return `${qtd.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${prod.unidadeMedida}`;
    }
    return `${qtd} ${sufixoUnidade(prod?.tipoVenda, qtd)}`;
  }

  const [periodo, setPeriodo] = useState<Periodo>('30d');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');

  // Mesmo período dos relatórios, para o card de brindes
  const deBrindes = periodo === 'custom' ? dataInicio : periodo === 'tudo' ? '' : dataLocalISO(diasAtras(periodo === '7d' ? 7 : periodo === '30d' ? 30 : 90));
  const ateBrindes = periodo === 'custom' ? dataFim : '';

  const vendasFiltradas = vendas.filter(v => {
    const dataVenda = new Date(v.criadaEm);
    
    if (periodo === 'custom') {
      if (dataInicio && dataVenda < new Date(dataInicio + 'T00:00:00')) return false;
      if (dataFim && dataVenda > new Date(dataFim + 'T23:59:59')) return false;
      return true;
    }
    
    if (periodo === 'tudo') return true;
    const dias = periodo === '7d' ? 7 : periodo === '30d' ? 30 : 90;
    return dataVenda >= diasAtras(dias);
  });

  const totalVendido   = vendasFiltradas.reduce((s, v) => s + v.totalFinal, 0);
  const totalDesconto  = vendasFiltradas.reduce((s, v) => s + v.desconto, 0);
  const ticketMedio    = vendasFiltradas.length > 0 ? totalVendido / vendasFiltradas.length : 0;
  // Brinde (bonificação) não é venda: fica fora dos itens vendidos e do ranking; o custo dele aparece no card "Brindes dados"
  const itensVendidos = vendasFiltradas.flatMap(v => v.itens.filter(i => !i.bonificacao && !i.cancelado));   // item cancelado também não é venda
  const totalUnidadesVend = itensVendidos.reduce((s, i) => {
    const prod = produtos.find(p => p.id === i.produtoId);
    return prod?.tipoVenda === 'fracionado' ? s : s + i.quantidade;
  }, 0);
  const fracionadosVend = itensVendidos.reduce((acc, i) => {
    const prod = produtos.find(p => p.id === i.produtoId);
    if (prod?.tipoVenda === 'fracionado') {
      const u = prod.unidadeMedida ?? '';
      acc[u] = (acc[u] ?? 0) + i.quantidade;
    }
    return acc;
  }, {} as Record<string, number>);
  const textoFracVend = Object.entries(fracionadosVend)
    .map(([u, v]) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${u}`)
    .join(' · ');

  // Produtos mais vendidos — agrupado por nomeProduto (inclui variação)
  const rankItens = itensVendidos
    .reduce((acc, item) => {
      const key = item.nomeProduto;
      if (!acc[key]) acc[key] = { nomeProduto: item.nomeProduto, produtoId: item.produtoId, qtd: 0, receita: 0 };
      acc[key].qtd     += item.quantidade;
      acc[key].receita += item.subtotal;
      return acc;
    }, {} as Record<string, { nomeProduto: string; produtoId: string; qtd: number; receita: number }>);

  const rankProdutos = Object.values(rankItens)
    .sort((a, b) => b.qtd - a.qtd)
    .slice(0, 10);

  const maxQtd = rankProdutos[0]?.qtd || 1;

  // Vendas por forma de pagamento
  const porPagamento = ['dinheiro', 'pix', 'credito', 'debito', 'carteira'].map(fp => {
    const vs = vendasFiltradas.filter(v => v.formaPagamento === fp);
    return { forma: fp, qtd: vs.length, total: vs.reduce((s, v) => s + v.totalFinal, 0) };
  }).filter(x => x.qtd > 0).sort((a, b) => b.total - a.total);

  const maxPag = porPagamento[0]?.total || 1;

  // Vendas por categoria — dinâmico
  const categorias = [...new Set(produtos.map(p => p.categoria).filter(Boolean))];
  const porCategoria = categorias.map(cat => {
    const prods = produtos.filter(p => p.categoria === cat);
    const itens = itensVendidos.filter(i =>
      prods.some(p => p.id === i.produtoId)
    );
    const receita = itens.reduce((s, i) => s + i.subtotal, 0);

    // Separa unidades de fracionados (agrupado por unidade de medida)
    let unidades = 0;
    const fracionados: Record<string, number> = {};
    itens.forEach(i => {
      const prod = produtos.find(p => p.id === i.produtoId);
      if (prod?.tipoVenda === 'fracionado') {
        const u = prod.unidadeMedida ?? '';
        fracionados[u] = (fracionados[u] ?? 0) + i.quantidade;
      } else {
        unidades += i.quantidade;
      }
    });
    const textoQtd = [
      unidades > 0 ? `${unidades} un.` : '',
      ...Object.entries(fracionados).map(([u, v]) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${u}`),
    ].filter(Boolean).join(' · ');

    const qtd = itens.reduce((s, i) => s + i.quantidade, 0);
    return { categoria: cat, qtd, receita, textoQtd };
  }).filter(x => x.qtd > 0).sort((a, b) => b.receita - a.receita);

  const maxCat = porCategoria[0]?.receita || 1;

  const trocasFiltradas = (trocas ?? []).filter(t => {
    const dataTroca = new Date(t.criadaEm);
    if (periodo === 'custom') {
      if (dataInicio && dataTroca < new Date(dataInicio + 'T00:00:00')) return false;
      if (dataFim && dataTroca > new Date(dataFim + 'T23:59:59')) return false;
      return true;
    }
    if (periodo === 'tudo') return true;
    const dias = periodo === '7d' ? 7 : periodo === '30d' ? 30 : 90;
    return dataTroca >= diasAtras(dias);
  });

  const movimentosFiltrados = movimentos.filter(m => {
    const dataMov = new Date(m.data);
    if (periodo === 'custom') {
      if (dataInicio && dataMov < new Date(dataInicio + 'T00:00:00')) return false;
      if (dataFim && dataMov > new Date(dataFim + 'T23:59:59')) return false;
      return true;
    }
    if (periodo === 'tudo') return true;
    const dias = periodo === '7d' ? 7 : periodo === '30d' ? 30 : 90;
    return dataMov >= diasAtras(dias);
  });
  const totalEntradasMov = movimentosFiltrados.filter(m => m.tipo === 'entrada').reduce((s, m) => s + m.valor, 0);
  const totalSangriasMov = movimentosFiltrados.filter(m => m.tipo === 'saida').reduce((s, m) => s + m.valor, 0);
  const ajusteLiquido = totalEntradasMov - totalSangriasMov;

  // Entradas de caixa separadas por origem (Vendas do site, Vendas da loja, outras entradas...)
  const entradasMov = movimentosFiltrados.filter(m => m.tipo === 'entrada');
  const origensEntrada = [...new Set(entradasMov.map(m => m.origemNome || 'Outras entradas'))];
  const entradasPorOrigem = origensEntrada.map(origem => {
    const ms = entradasMov.filter(m => (m.origemNome || 'Outras entradas') === origem);
    return { origem, qtd: ms.length, total: ms.reduce((s, m) => s + m.valor, 0) };
  }).sort((a, b) => b.total - a.total);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Relatórios</h1>
          <p className="page-subtitle">Análise de vendas e desempenho</p>
        </div>
        <div className="rel-periodo-tabs no-print">
          {PERIODOS.map(p => (
            <button key={p.value} className={`cat-tab${periodo === p.value ? ' active' : ''}`}
              onClick={() => setPeriodo(p.value)}>
              {p.label}
            </button>
          ))}
          <button className={`cat-tab${periodo === 'custom' ? ' active' : ''}`}
            onClick={() => setPeriodo('custom')}>
            📅 Personalizado
          </button>
          <button className="cat-tab" onClick={() => window.print()}>
            <Printer size={13} style={{ verticalAlign: -2 }} /> Imprimir
          </button>
        </div>
      </div>

      {periodo === 'custom' && (
        <div className="card no-print" style={{ marginBottom: 16, padding: 16, display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Data início</label>
            <input type="date" value={dataInicio} onChange={e => setDataInicio(e.target.value)} />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Data fim</label>
            <input type="date" value={dataFim} onChange={e => setDataFim(e.target.value)} />
          </div>
          {(dataInicio || dataFim) && (
            <button className="btn-ghost" style={{ color: 'var(--red)' }}
              onClick={() => { setDataInicio(''); setDataFim(''); }}>
              Limpar
            </button>
          )}
        </div>
      )}

      {/* Cards de resumo */}
      <div className="rel-stats">
        <div className="stat-card">
          <div className="stat-label"><ShoppingCart size={12} style={{ verticalAlign: -1 }} /> Total vendido</div>
          <div className="stat-value">{fmt(totalVendido)}</div>
          <div className="stat-sub">{vendasFiltradas.length} venda(s)</div>
          {ajusteLiquido !== 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '2px 8px', marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)', fontSize: 12 }}>
              <span style={{ color: 'var(--text-3)' }}>Total do período</span>
              <strong>{fmt(totalVendido + ajusteLiquido)}</strong>
            </div>
          )}
        </div>
        <div className="stat-card">
          <div className="stat-label"><TrendingUp size={12} style={{ verticalAlign: -1 }} /> Ticket médio</div>
          <div className="stat-value" style={{ fontSize: 20 }}>{fmt(ticketMedio)}</div>
          <div className="stat-sub">por venda</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Package size={12} style={{ verticalAlign: -1 }} /> Itens vendidos</div>
          <div className="stat-value">
            {totalUnidadesVend}<span style={{ fontSize: 13, fontWeight: 400, color: 'var(--text-3)' }}> un.</span>
            {textoFracVend && <div style={{ fontSize: 'inherit' }}>{textoFracVend}</div>}
          </div>
          <div className="stat-sub">no período</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><Calendar size={12} style={{ verticalAlign: -1 }} /> Descontos</div>
          <div className="stat-value" style={{ fontSize: 20, color: 'var(--red)' }}>{fmt(totalDesconto)}</div>
          <div className="stat-sub">concedidos no período</div>
        </div>
        {entradasPorOrigem.map(e => {
          const Icone = iconeOrigem(e.origem);
          return (
            <div className="stat-card" key={e.origem}>
              <div className="stat-label"><Icone size={12} style={{ verticalAlign: -1 }} /> {e.origem}</div>
              <div className="stat-value" style={{ fontSize: 20, color: 'var(--green)' }}>+{fmt(e.total)}</div>
              <div className="stat-sub">{e.qtd} entrada(s)</div>
            </div>
          );
        })}
        {totalSangriasMov > 0 && (
          <div className="stat-card" style={{ borderColor: 'rgba(248,113,113,0.3)' }}>
            <div className="stat-label"><ArrowDownCircle size={12} style={{ verticalAlign: -1 }} /> Sangrias</div>
            <div className="stat-value" style={{ fontSize: 20, color: 'var(--red)' }}>-{fmt(totalSangriasMov)}</div>
            <div className="stat-sub">{movimentosFiltrados.filter(m => m.tipo === 'saida').length} saída(s)</div>
          </div>
        )}
      </div>

      {vendasFiltradas.length === 0 ? (
        <div className="card">
          <div className="empty" style={{ padding: '60px 0' }}>
            <BarChart2 size={36} />
            <p>Nenhuma venda no período selecionado.</p>
            <p style={{ fontSize: 12 }}>Registre vendas no módulo Caixa para ver os relatórios.</p>
          </div>
        </div>
      ) : (
        <div className="rel-grid">

          {/* Produtos mais vendidos */}
          <div className="card rel-card">
            <div className="rel-card-title"><TrendingUp size={15} /> Produtos mais vendidos</div>
            {rankProdutos.length === 0 ? (
              <div className="empty" style={{ padding: '30px 0' }}><p>Sem dados no período.</p></div>
            ) : rankProdutos.map((item, i) => {
              const { nome, variacao } = extrairVariacao(item.nomeProduto);
              return (
                <div key={item.nomeProduto} className="rel-bar-row">
                  <div className="rel-rank">#{i + 1}</div>
                  <div className="rel-bar-info">
                    <div className="rel-bar-label">
                      <span className="rel-nome">
                        {nome}
                        {variacao && <span className="badge badge-accent" style={{ fontSize: 10, marginLeft: 6 }}>{variacao}</span>}
                      </span>
                      <span className="rel-valor">{fmtQtdProd(item.produtoId, item.qtd)} · {fmt(item.receita)}</span>
                    </div>
                    <div className="rel-bar-wrap">
                      <div className="rel-bar rel-bar-accent" style={{ width: `${(item.qtd / maxQtd) * 100}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Coluna direita */}
          <div className="rel-col-right">

            {/* Por categoria */}
            <div className="card rel-card">
              <div className="rel-card-title"><Package size={15} /> Vendas por categoria</div>
              {porCategoria.length === 0 ? (
                <div className="empty" style={{ padding: '20px 0' }}><p>Sem dados.</p></div>
              ) : porCategoria.map(c => (
                <div key={c.categoria} className="rel-bar-row" style={{ marginBottom: 14 }}>
                  <div className="rel-bar-info">
                    <div className="rel-bar-label">
                      <span className="rel-nome">{c.categoria}</span>
                      <span className="rel-valor">{fmt(c.receita)}</span>
                    </div>
                    <div className="rel-bar-wrap">
                      <div className="rel-bar rel-bar-blue" style={{ width: `${(c.receita / maxCat) * 100}%` }} />
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>{c.textoQtd} vendido(s)</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Por forma de pagamento */}
            <div className="card rel-card">
              <div className="rel-card-title"><ShoppingCart size={15} /> Formas de pagamento</div>
              {porPagamento.map(p => (
                <div key={p.forma} className="rel-pag-row">
                  <div className="rel-pag-label">
                    <span>{labelPag[p.forma] ?? p.forma}</span>
                    <span className="badge badge-accent" style={{ fontSize: 11 }}>{p.qtd}x</span>
                  </div>
                  <div className="rel-bar-wrap" style={{ margin: '5px 0' }}>
                    <div className="rel-bar rel-bar-green" style={{ width: `${(p.total / maxPag) * 100}%` }} />
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--green)' }}>{fmt(p.total)}</div>
                </div>
              ))}
            </div>

            {/* Últimas vendas */}
            <div className="card rel-card">
              <div className="rel-card-title"><Calendar size={15} /> Últimas vendas</div>
              {/* Desktop */}
              <div className="table-wrap rel-table-desktop">
                <table>
                  <thead><tr><th>Data</th><th>Itens</th><th>Total</th></tr></thead>
                  <tbody>
                    {[...vendasFiltradas]
                      .sort((a, b) => new Date(b.criadaEm).getTime() - new Date(a.criadaEm).getTime())
                      .slice(0, 6).map(v => (
                        <tr key={v.id}>
                          <td style={{ fontSize: 12, color: 'var(--text-3)', whiteSpace: 'nowrap' }}>
                            {new Date(v.criadaEm).toLocaleDateString('pt-BR')}
                          </td>
                          <td style={{ fontSize: 11, color: 'var(--text-2)' }}>
                            {v.itens.map(i => {
                              const { nome, variacao } = extrairVariacao(i.nomeProduto);
                              return (
                                <div key={i.produtoId + (variacao ?? '')} className={i.cancelado ? 'item-venda-cancelado' : undefined}>
                                  <span className="item-venda-nome">{nome} {variacao && <span style={{ color: 'var(--accent)' }}>({variacao})</span>} ×{fmtQtdProd(i.produtoId, i.quantidade)}{i.bonificacao && ' 🎁 brinde'}</span>
                                  {i.cancelado && <span className="badge badge-red" style={{ marginLeft: 6, fontSize: 10 }}>Cancelado</span>}
                                </div>
                              );
                            })}
                          </td>
                          <td style={{ fontWeight: 600, color: 'var(--green)', fontSize: 13 }}>{fmt(v.totalFinal)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {/* Mobile */}
              <div className="rel-vendas-mobile">
                {[...vendasFiltradas]
                  .sort((a, b) => new Date(b.criadaEm).getTime() - new Date(a.criadaEm).getTime())
                  .slice(0, 6).map(v => (
                    <div key={v.id} className="rel-venda-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{new Date(v.criadaEm).toLocaleDateString('pt-BR')}</span>
                        <span style={{ fontWeight: 600, color: 'var(--green)' }}>{fmt(v.totalFinal)}</span>
                      </div>
                      <div style={{ marginTop: 4 }}>
                        {v.itens.map(i => {
                          const { nome, variacao } = extrairVariacao(i.nomeProduto);
                          return (
                            <div key={i.produtoId + (variacao ?? '')} className={i.cancelado ? 'item-venda-cancelado' : undefined} style={{ fontSize: 12, color: 'var(--text-2)' }}>
                              <span className="item-venda-nome">{nome} {variacao && <span style={{ color: 'var(--accent)' }}>({variacao})</span>} ×{fmtQtdProd(i.produtoId, i.quantidade)}{i.bonificacao && ' 🎁 brinde'}</span>
                              {i.cancelado && <span className="badge badge-red" style={{ marginLeft: 6, fontSize: 10 }}>Cancelado</span>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Entradas e sangrias */}
            {movimentosFiltrados.length > 0 && (
              <div className="card rel-card">
                <div className="rel-card-title">↕️ Entradas e sangrias</div>
                {[...movimentosFiltrados].sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime()).slice(0, 10).map(m => (
                  <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {m.tipo === 'entrada'
                        ? <ArrowUpCircle size={14} style={{ color: 'var(--green)' }} />
                        : <ArrowDownCircle size={14} style={{ color: 'var(--red)' }} />}
                      <div>
                        <div style={{ fontSize: 13 }}>{m.observacao || (m.tipo === 'entrada' ? 'Entrada' : 'Sangria')}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-3)' }}>
                          {new Date(m.data).toLocaleDateString('pt-BR')}{m.origemNome ? ` · ${m.origemNome}` : ''}
                        </div>
                      </div>
                    </div>
                    <span style={{ fontWeight: 600, fontSize: 13, color: m.tipo === 'entrada' ? 'var(--green)' : 'var(--red)' }}>
                      {m.tipo === 'entrada' ? '+' : '-'}{fmt(m.valor)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Últimas trocas */}
            {trocasFiltradas.length > 0 && (
              <div className="card rel-card">
                <div className="rel-card-title">🔄 Últimas trocas</div>
                {/* Desktop */}
                <div className="table-wrap rel-table-desktop">
                  <table>
                    <thead>
                      <tr><th>Data</th><th>Cliente</th><th>Diferença</th></tr>
                    </thead>
                    <tbody>
                      {trocasFiltradas.slice(0, 8).map(t => (
                        <tr key={t.id}>
                          <td style={{ fontSize: 12, color: 'var(--text-3)', whiteSpace: 'nowrap' }}>
                            {new Date(t.criadaEm).toLocaleDateString('pt-BR')}
                          </td>
                          <td style={{ fontSize: 12 }}>{t.nomeCliente}</td>
                          <td style={{ fontWeight: 600, fontSize: 13 }}>
                            {t.diferenca > 0 ? (
                              <span style={{ color: 'var(--red)' }}>Pagou {fmt(t.diferenca)}</span>
                            ) : t.diferenca < 0 ? (
                              <span style={{ color: 'var(--green)' }}>Crédito {fmt(t.creditoGerado)}</span>
                            ) : (
                              <span style={{ color: 'var(--text-3)' }}>Sem dif.</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {/* Mobile */}
                <div className="rel-vendas-mobile">
                  {trocasFiltradas.slice(0, 8).map(t => (
                    <div key={t.id} className="rel-venda-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{new Date(t.criadaEm).toLocaleDateString('pt-BR')}</span>
                        {t.diferenca > 0 ? <span style={{ color: 'var(--red)', fontWeight: 600 }}>Pagou {fmt(t.diferenca)}</span>
                          : t.diferenca < 0 ? <span style={{ color: 'var(--green)', fontWeight: 600 }}>Crédito {fmt(t.creditoGerado)}</span>
                          : <span style={{ color: 'var(--text-3)' }}>Sem dif.</span>}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 2 }}>{t.nomeCliente}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Brindes dados (bonificações): só o administrador vê o custo. Fica depois da coluna direita para não empurrá-la para baixo. */}
          {usuario?.role === 'admin' && (
            <div style={{ gridColumn: '1 / -1', minWidth: 0 }}><BonificacoesRelatorio de={deBrindes} ate={ateBrindes} /></div>
          )}
        </div>
      )}
    </div>
  );
}