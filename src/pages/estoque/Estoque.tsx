import { useState, useEffect } from 'react';
import { totalVariacoes } from '../../utils/estoque';
import { sufixoUnidade } from '../../utils/unidade';
import { Search, Plus, Minus, AlertTriangle, ArrowUp, ArrowDown, RefreshCw, X, Boxes } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Produto } from '../../types';
import './Estoque.css';
import { api } from '@/services/api';
import { useToast } from '../../context/ToastContext';

type AbaEstoque = 'visao-geral' | 'movimentos';

type TipoMov = 'entrada' | 'saida' | 'ajuste';

interface ModalAjuste {
  produto: Produto;
  tipo: TipoMov;
  variacaoId?: string;
  variacaoLabel?: string;
  variacaoEstoque?: number;
}

const TITULO_MOV: Record<TipoMov, string> = { entrada: 'Registrar entrada', saida: 'Registrar saída', ajuste: 'Ajustar estoque' };

function fmt(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function fmtQtd(p: any, valor?: number): string {
  const v = valor ?? p.estoque ?? 0;
  if (p.tipoVenda === 'fracionado') {
    return `${v.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${p.unidadeMedida}`;
  }
  return `${v} ${sufixoUnidade(p.tipoVenda, v)}`;
}

export function Estoque() {
  const { produtos: todosProdutos, movimentos, ajustarEstoque, recarregar } = useApp();
  const produtos = todosProdutos.filter(p => p.tipoVenda !== 'kit'); // o kit não tem estoque próprio: o estoque dele é o dos itens
  const { erro: toastErro, sucesso } = useToast();
  const [aba, setAba]             = useState<AbaEstoque>('visao-geral');
  const [busca, setBusca]         = useState('');
  const [filtro, setFiltro]       = useState<'todos' | 'baixo' | 'zerado' | 'falta'>('todos');
  const [modal, setModal]         = useState<ModalAjuste | null>(null);
  const [qtdAjuste, setQtdAjuste] = useState('');
  const [obsAjuste, setObsAjuste] = useState('');
  const [modalVariacao, setModalVariacao] = useState<{ produto: Produto; tipo: TipoMov } | null>(null);
  const [salvandoMov, setSalvandoMov] = useState(false);
  const [filtroMov, setFiltroMov] = useState<'todos' | 'entrada' | 'saida' | 'ajuste'>('todos');
  const [buscaMov, setBuscaMov] = useState('');

    // Paginação visão geral
  const [pagVisao, setPagVisao] = useState(1);
  const [porPagVisao, setPorPagVisao] = useState(10);
  // Paginação movimentos
  const [pagMov, setPagMov] = useState(1);
  const [porPagMov, setPorPagMov] = useState(10);

  const prodsFiltrados = produtos.filter(p => {
    // Busca pelo nome ou pelo código de barras (do produto ou de alguma variação), com ou sem estoque
    const termo = busca.trim();
    const buscaOk = p.nome.toLowerCase().includes(termo.toLowerCase())
      || (p.codigoBarras?.includes(termo) ?? false)
      || ((p.variacoes ?? []).some(v => v.codigoBarras?.includes(termo)));
    const status = statusEstoque(p);

    if (filtro === 'baixo')  return buscaOk && status === 'baixo';
    if (filtro === 'zerado') return buscaOk && status === 'zerado';
    if (filtro === 'falta')  return buscaOk && faltaItemNaGrade(p);
    return buscaOk;
  });

  const alertas = produtos.filter(p => p.ativo && statusEstoque(p) === 'baixo').length;
  const zerados = produtos.filter(p => p.ativo && statusEstoque(p) === 'zerado').length;
  const comItemZerado = produtos.filter(p => p.ativo && faltaItemNaGrade(p)).length;

  const ativos = produtos.filter(p => p.ativo);
  const totalUnidades = ativos.filter(p => p.tipoVenda !== 'fracionado').reduce((s, p) => s + p.estoque, 0);
  const valorEstoque = ativos.reduce((s, p) => s + p.estoque * p.precoCusto, 0);

  // Agrupa fracionados por unidade de medida (kg, g, L, ml)
  const totaisFracionados = ativos
    .filter(p => p.tipoVenda === 'fracionado')
    .reduce((acc, p) => {
      const u = p.unidadeMedida ?? '';
      acc[u] = (acc[u] ?? 0) + p.estoque;
      return acc;
    }, {} as Record<string, number>);

  const textoFracionados = Object.entries(totaisFracionados)
    .map(([u, v]) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${u}`)
    .join(' · ');

  // Entrada, saída e ajuste: produto com grade escolhe antes a variação (tamanho/cor); sem grade vai direto
  function abrirMovimento(p: Produto, tipo: TipoMov) {
    const vars = (p as any).variacoes?.filter((v: any) => v.ativo);
    if (vars?.length > 0) {
      setModalVariacao({ produto: p, tipo });
    } else {
      setModal({ produto: p, tipo });
      setQtdAjuste(tipo === 'ajuste' ? String(p.estoque) : '');
      setObsAjuste('');
    }
  }
  const abrirEntrada = (p: Produto) => abrirMovimento(p, 'entrada');
  const abrirSaida = (p: Produto) => abrirMovimento(p, 'saida');
  const abrirAjuste = (p: Produto) => abrirMovimento(p, 'ajuste');

  // Estoque do que está sendo movimentado: da variação escolhida ou do produto
  const estoqueBase = (m: ModalAjuste) => m.variacaoId ? (m.variacaoEstoque ?? 0) : m.produto.estoque;

  async function confirmarAjuste() {
    if (!modal || !qtdAjuste || salvandoMov) return;
    const qtd = parseFloat(qtdAjuste.replace(',', '.'));
    if (isNaN(qtd) || qtd < 0) return;
    if (modal.tipo !== 'ajuste' && qtd === 0) { toastErro('Informe uma quantidade maior que zero.'); return; }
    if (modal.tipo === 'saida' && qtd > estoqueBase(modal)) {
      toastErro(`A saída é maior que o estoque atual (${estoqueBase(modal)}).`);
      return;
    }

    setSalvandoMov(true);
    try {
      if (modal.variacaoId) {
        await api.post('/api/estoque/ajuste-variacao', {
          produtoId: modal.produto.id,
          variacaoId: modal.variacaoId,
          quantidade: qtd,
          tipo: modal.tipo,
          observacao: obsAjuste.trim() || null,
        });
        await recarregar();
      } else {
        await ajustarEstoque(modal.produto.id, qtd, modal.tipo, obsAjuste.trim() || undefined);
      }
      sucesso(modal.tipo === 'entrada' ? 'Entrada registrada.' : modal.tipo === 'saida' ? 'Saída registrada.' : 'Estoque ajustado.');
      setModal(null);
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setSalvandoMov(false);
    }
  }

  function fmtQtdMov(m: any): string {
    const prod = produtos.find(p => p.id === m.produtoId);
    if (prod?.tipoVenda === 'fracionado') {
      return `${m.quantidade.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${prod.unidadeMedida}`;
    }
    return `${m.quantidade}`;
  }

  // Produto com grade: "zerado" só quando TODOS os tamanhos/cores estão zerados;
  // "baixo" quando algum item está acima de zero mas no mínimo ou abaixo.
  function statusEstoque(p: Produto): 'zerado' | 'baixo' | 'ok' {
    const vars = (p as any).variacoes?.filter((v: any) => v.ativo);
    if (vars?.length > 0) {
      if (totalVariacoes(vars) === 0) return 'zerado';
      if (vars.some((v: any) => v.estoque > 0 && v.estoque <= v.estoqueMinimo)) return 'baixo';
      return 'ok';
    }
    if (p.estoque === 0)              return 'zerado';
    if (p.estoque <= p.estoqueMinimo) return 'baixo';
    return 'ok';
  }

  // Grade com algum tamanho/cor zerado, mas o produto ainda tem estoque nos outros
  function faltaItemNaGrade(p: Produto): boolean {
    const vars = (p as any).variacoes?.filter((v: any) => v.ativo);
    return vars?.length > 0 && totalVariacoes(vars) > 0 && vars.some((v: any) => v.estoque === 0);
  }

  // Selos do produto na lista (pode ter mais de um: ex. "Baixo" e "Falta item")
  function selosStatus(p: Produto) {
    const status = statusEstoque(p);
    const falta = faltaItemNaGrade(p);
    return (
      <>
        {status === 'zerado' && <span className="badge badge-red">Zerado</span>}
        {status === 'baixo'  && <span className="badge badge-yellow"><AlertTriangle size={10} /> Baixo</span>}
        {falta && <span className="badge badge-yellow" title="Algum tamanho/cor da grade está zerado, mas o produto ainda tem estoque"><AlertTriangle size={10} /> Falta item</span>}
        {status === 'ok' && !falta && <span className="badge badge-green">OK</span>}
      </>
    );
  }

  const movOrdenados = [...movimentos]
    .reverse()
    .filter(m => filtroMov === 'todos' || m.tipo === filtroMov)
    .filter(m => m.nomeProduto.toLowerCase().includes(buscaMov.toLowerCase()));

  // Paginação — visão geral
  const totalPagVisao = Math.max(1, Math.ceil(prodsFiltrados.length / porPagVisao));
  const pagVisaoSegura = Math.min(pagVisao, totalPagVisao);
  const prodsPaginados = prodsFiltrados.slice((pagVisaoSegura - 1) * porPagVisao, pagVisaoSegura * porPagVisao);

  // Paginação — movimentos
  const totalPagMov = Math.max(1, Math.ceil(movOrdenados.length / porPagMov));
  const pagMovSegura = Math.min(pagMov, totalPagMov);
  const movPaginados = movOrdenados.slice((pagMovSegura - 1) * porPagMov, pagMovSegura * porPagMov);

  useEffect(() => { setPagVisao(1); }, [busca, filtro, porPagVisao]);
  useEffect(() => { setPagMov(1); }, [filtroMov, buscaMov, porPagMov]);
  
  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Estoque</h1>
          <p className="page-subtitle">Controle de entradas, saídas e ajustes</p>
        </div>
      </div>

      {/* Stats */}
      <div className="est-stats">
        <div className="stat-card">
          <div className="stat-label">Total de itens</div>
          <div className="stat-value">
            {totalUnidades}<span style={{ fontSize: 14, fontWeight: 400, color: 'var(--text-3)' }}> un.</span>
            {textoFracionados && (
              <div style={{ fontSize: 'inherit', fontWeight: 'inherit' }}>{textoFracionados}</div>
            )}
          </div>
          <div className="stat-sub">em estoque</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Valor em estoque</div>
          <div className="stat-value" style={{ fontSize: 20 }}>{fmt(valorEstoque)}</div>
          <div className="stat-sub">pelo preço de custo</div>
        </div>
        <div className="stat-card" style={alertas > 0 ? { borderColor: 'rgba(251,191,36,0.3)' } : {}}>
          <div className="stat-label">Estoque baixo</div>
          <div className="stat-value" style={{ color: alertas > 0 ? 'var(--yellow)' : undefined }}>
            {alertas}
          </div>
          <div className="stat-sub">produto(s) abaixo do mínimo</div>
        </div>
        <div className="stat-card" style={zerados > 0 ? { borderColor: 'rgba(248,113,113,0.3)' } : {}}>
          <div className="stat-label">Sem estoque</div>
          <div className="stat-value" style={{ color: zerados > 0 ? 'var(--red)' : undefined }}>
            {zerados}
          </div>
          <div className="stat-sub">produto(s) com tudo zerado</div>
        </div>
      </div>

      {/* Abas */}
      <div className="est-abas">
        <button className={`est-aba${aba === 'visao-geral' ? ' active' : ''}`} onClick={() => setAba('visao-geral')}>
          <Boxes size={14} /> Visão geral
        </button>
        <button className={`est-aba${aba === 'movimentos' ? ' active' : ''}`} onClick={() => setAba('movimentos')}>
          <RefreshCw size={14} /> Histórico de movimentos
          <span className="est-aba-count">{movimentos.length}</span>
        </button>
      </div>

      {/* Visão geral */}
      {aba === 'visao-geral' && (
        <>
          <div className="est-filters">
            <div className="search-wrap" style={{ maxWidth: 300 }}>
              <Search size={14} className="search-icon" />
              <input className="search-input" placeholder="Nome ou código de barras..."
                value={busca} onChange={e => setBusca(e.target.value)} />
            </div>
            <div className="cat-tabs">
              <button className={`cat-tab${filtro === 'todos' ? ' active' : ''}`} onClick={() => setFiltro('todos')}>Todos</button>
              <button className={`cat-tab${filtro === 'baixo' ? ' active' : ''}`} onClick={() => setFiltro('baixo')}>
                Estoque baixo {alertas > 0 && <span className="est-badge-warn">{alertas}</span>}
              </button>
              <button className={`cat-tab${filtro === 'zerado' ? ' active' : ''}`} onClick={() => setFiltro('zerado')}>
                Zerados {zerados > 0 && <span className="est-badge-red">{zerados}</span>}
              </button>
              <button className={`cat-tab${filtro === 'falta' ? ' active' : ''}`} onClick={() => setFiltro('falta')}
                title="Produtos com algum tamanho/cor da grade zerado, mas que ainda têm estoque nos outros">
                Item da grade zerado {comItemZerado > 0 && <span className="est-badge-warn">{comItemZerado}</span>}
              </button>
            </div>
          </div>

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {prodsFiltrados.length === 0 ? (
              <div className="empty" style={{ padding: '40px 0' }}><Boxes size={28} /><p>Nenhum produto encontrado.</p></div>
            ) : (
              <>
                {/* Tabela — desktop */}
                <div className="table-wrap est-table-desktop">
                  <table>
                    <thead>
                      <tr><th>Produto</th><th>Categoria</th><th>Estoque atual</th><th>Mínimo</th><th>Valor (custo)</th><th>Status</th><th>Ações</th></tr>
                    </thead>
                    <tbody>
                      {prodsPaginados.map(p => {
                        const status = statusEstoque(p);
                        return (
                          <tr key={p.id}>
                            <td><div style={{ fontWeight: 500 }}>{p.nome}</div></td>
                            <td><span className="badge badge-accent" style={{ fontSize: 11 }}>{p.categoria}</span></td>
                            <td>
                              {(p as any).variacoes?.length > 0 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                  {(p as any).variacoes.map((v: any) => (
                                    <span key={v.id} style={{ fontSize: 11, color: v.estoque <= v.estoqueMinimo ? 'var(--red)' : 'var(--green)' }}>
                                      {[v.tamanho, v.cor].filter(Boolean).join('/')} — {v.estoque} un.
                                    </span>
                                  ))}
                                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-1)', borderTop: '1px solid var(--border)', paddingTop: 2, marginTop: 2 }}>
                                    Total — {totalVariacoes((p as any).variacoes)} un.
                                  </span>
                                </div>
                              ) : (
                                <div className="est-qtd-cell">
                                  <div className="est-bar-wrap">
                                    <div className={`est-bar est-bar-${status}`}
                                      style={{ width: `${Math.min(100, (p.estoque / Math.max(p.estoqueMinimo * 3, 1)) * 100)}%` }} />
                                  </div>
                                  <span className={`est-qtd est-qtd-${status}`}>{fmtQtd(p)}</span>
                                </div>
                              )}
                            </td>
                            <td style={{ color: 'var(--text-3)', fontSize: 13 }}>{fmtQtd(p, p.estoqueMinimo)}</td>
                            <td style={{ color: 'var(--text-2)', fontSize: 13 }}>{fmt(p.estoque * p.precoCusto)}</td>
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>{selosStatus(p)}</div>
                            </td>
                            <td>
                              <div className="est-acoes">
                                <button className="btn-secondary est-btn-acao" onClick={() => abrirEntrada(p)}><ArrowDown size={13} style={{ color: 'var(--green)' }} /> Entrada</button>
                                <button className="btn-secondary est-btn-acao" onClick={() => abrirSaida(p)}><ArrowUp size={13} style={{ color: 'var(--red)' }} /> Saída</button>
                                <button className="btn-ghost est-btn-acao" onClick={() => abrirAjuste(p)}><RefreshCw size={12} /> Ajustar</button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Cards — mobile */}
                <div className="est-cards-mobile">
                  {prodsPaginados.map(p => {
                    const status = statusEstoque(p);
                    return (
                      <div key={p.id} className="est-card-mobile">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <div style={{ fontWeight: 500 }}>{p.nome}</div>
                            <span className="badge badge-accent" style={{ fontSize: 10, marginTop: 4 }}>{p.categoria}</span>
                          </div>
                          <div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>{selosStatus(p)}</div>
                          </div>
                        </div>
                        <div style={{ marginTop: 10 }}>
                          {(p as any).variacoes?.length > 0 ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {(p as any).variacoes.map((v: any) => (
                                <span key={v.id} style={{ fontSize: 11, background: 'var(--bg-3)', border: '1px solid var(--border)', borderRadius: 4, padding: '2px 6px', color: v.estoque <= v.estoqueMinimo ? 'var(--red)' : 'var(--green)' }}>
                                  {[v.tamanho, v.cor].filter(Boolean).join('/')} — {v.estoque}un
                                </span>
                              ))}
                              <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 6px', color: 'var(--text-1)' }}>
                                Total: {totalVariacoes((p as any).variacoes)}un
                              </span>
                            </div>
                          ) : (
                            <div className="est-qtd-cell">
                              <div className="est-bar-wrap">
                                <div className={`est-bar est-bar-${status}`}
                                  style={{ width: `${Math.min(100, (p.estoque / Math.max(p.estoqueMinimo * 3, 1)) * 100)}%` }} />
                              </div>
                              <span className={`est-qtd est-qtd-${status}`}>{fmtQtd(p)}</span>
                            </div>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                          <button className="btn-secondary est-btn-acao" style={{ flex: 1 }} onClick={() => abrirEntrada(p)}>
                            <ArrowDown size={13} style={{ color: 'var(--green)' }} /> Entrada
                          </button>
                          <button className="btn-secondary est-btn-acao" style={{ flex: 1 }} onClick={() => abrirSaida(p)}>
                            <ArrowUp size={13} style={{ color: 'var(--red)' }} /> Saída
                          </button>
                          <button className="btn-ghost est-btn-acao" style={{ flex: 1 }} onClick={() => abrirAjuste(p)}>
                            <RefreshCw size={12} /> Ajustar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          {prodsFiltrados.length > 0 && (
            <div className="prod-paginacao">
              <div className="prod-pag-info">
                Mostrando {(pagVisaoSegura - 1) * porPagVisao + 1}–{Math.min(pagVisaoSegura * porPagVisao, prodsFiltrados.length)} de {prodsFiltrados.length}
              </div>
              <div className="prod-pag-controles">
                <select value={porPagVisao} onChange={e => setPorPagVisao(+e.target.value)} className="prod-pag-select">
                  <option value={5}>5 por página</option>
                  <option value={10}>10 por página</option>
                  <option value={20}>20 por página</option>
                  <option value={50}>50 por página</option>
                </select>
                <div className="prod-pag-botoes">
                  <button className="btn-secondary" disabled={pagVisaoSegura <= 1} onClick={() => setPagVisao(p => Math.max(1, p - 1))}>Anterior</button>
                  <span className="prod-pag-atual">{pagVisaoSegura} / {totalPagVisao}</span>
                  <button className="btn-secondary" disabled={pagVisaoSegura >= totalPagVisao} onClick={() => setPagVisao(p => Math.min(totalPagVisao, p + 1))}>Próxima</button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Histórico */}
      {aba === 'movimentos' && (
        <>
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {/* Busca + Filtro de tipo */}
          <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="search-wrap" style={{ maxWidth: 260 }}>
              <Search size={14} className="search-icon" />
              <input className="search-input" placeholder="Buscar produto..."
                value={buscaMov} onChange={e => setBuscaMov(e.target.value)} />
            </div>
            {[
              { value: 'todos',   label: 'Todos'    },
              { value: 'entrada', label: '↓ Entradas' },
              { value: 'saida',   label: '↑ Saídas'   },
              { value: 'ajuste',  label: '⟳ Ajustes'  },
            ].map(f => (
              <button key={f.value}
                className={`cat-tab${filtroMov === f.value ? ' active' : ''}`}
                onClick={() => setFiltroMov(f.value as any)}>
                {f.label}
              </button>
            ))}
          </div>

          {movOrdenados.length === 0 ? (
            <div className="empty" style={{ padding: '40px 0' }}>
              <RefreshCw size={28} /><p>Nenhum movimento encontrado.</p>
            </div>
          ) : (
            <>
              {/* Tabela — desktop */}
              <div className="table-wrap est-table-desktop">
                <table>
                  <thead>
                    <tr><th>Data / Hora</th><th>Produto</th><th>Tipo</th><th>Quantidade</th><th>Observação</th></tr>
                  </thead>
                  <tbody>
                    {movPaginados.map(m => (
                      <tr key={m.id}>
                        <td style={{ color: 'var(--text-3)', fontSize: 12, whiteSpace: 'nowrap' }}>
                          {new Date(m.criadoEm).toLocaleDateString('pt-BR')}{' '}
                          {new Date(m.criadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td style={{ fontWeight: 500 }}>{m.nomeProduto}</td>
                        <td>
                          {m.tipo === 'entrada' && <span className="badge badge-green"><ArrowDown size={10} /> Entrada</span>}
                          {m.tipo === 'saida'   && <span className="badge badge-red"><ArrowUp size={10} /> Saída</span>}
                          {m.tipo === 'ajuste'  && <span className="badge badge-blue"><RefreshCw size={10} /> Ajuste</span>}
                        </td>
                        <td><span className={`est-mov-qtd ${m.tipo === 'saida' ? 'saida' : 'entrada'}`}>{m.tipo === 'saida' ? '−' : '+'}{fmtQtdMov(m)}</span></td>
                        <td style={{ color: 'var(--text-3)', fontSize: 12 }}>{m.observacao || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Cards — mobile */}
              <div className="est-cards-mobile">
                {movPaginados.map(m => (
                  <div key={m.id} className="est-card-mobile">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontWeight: 500, fontSize: 13 }}>{m.nomeProduto}</div>
                      <span className={`est-mov-qtd ${m.tipo === 'saida' ? 'saida' : 'entrada'}`}>
                        {m.tipo === 'saida' ? '−' : '+'}{fmtQtdMov(m)}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                      <div>
                        {m.tipo === 'entrada' && <span className="badge badge-green"><ArrowDown size={10} /> Entrada</span>}
                        {m.tipo === 'saida'   && <span className="badge badge-red"><ArrowUp size={10} /> Saída</span>}
                        {m.tipo === 'ajuste'  && <span className="badge badge-blue"><RefreshCw size={10} /> Ajuste</span>}
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--text-3)' }}>
                        {new Date(m.criadoEm).toLocaleDateString('pt-BR')}{' '}
                        {new Date(m.criadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    {m.observacao && <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>{m.observacao}</div>}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

         {movOrdenados.length > 0 && (
            <div className="prod-paginacao">
              <div className="prod-pag-info">
                Mostrando {(pagMovSegura - 1) * porPagMov + 1}–{Math.min(pagMovSegura * porPagMov, movOrdenados.length)} de {movOrdenados.length}
              </div>
              <div className="prod-pag-controles">
                <select value={porPagMov} onChange={e => setPorPagMov(+e.target.value)} className="prod-pag-select">
                  <option value={5}>5 por página</option>
                  <option value={10}>10 por página</option>
                  <option value={20}>20 por página</option>
                  <option value={50}>50 por página</option>
                </select>
                <div className="prod-pag-botoes">
                  <button className="btn-secondary" disabled={pagMovSegura <= 1} onClick={() => setPagMov(p => Math.max(1, p - 1))}>Anterior</button>
                  <span className="prod-pag-atual">{pagMovSegura} / {totalPagMov}</span>
                  <button className="btn-secondary" disabled={pagMovSegura >= totalPagMov} onClick={() => setPagMov(p => Math.min(totalPagMov, p + 1))}>Próxima</button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal seleção de variação (entrada, saída ou ajuste) */}
      {modalVariacao && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalVariacao(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>
                {modalVariacao.tipo === 'entrada' && <ArrowDown size={16} style={{ color: 'var(--green)', verticalAlign: -2 }} />}
                {modalVariacao.tipo === 'saida' && <ArrowUp size={16} style={{ color: 'var(--red)', verticalAlign: -2 }} />}
                {modalVariacao.tipo === 'ajuste' && <RefreshCw size={16} style={{ color: 'var(--blue)', verticalAlign: -2 }} />}
                {' '}{TITULO_MOV[modalVariacao.tipo]}
              </h2>
              <button className="btn-ghost" onClick={() => setModalVariacao(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 14 }}>
                <strong>{modalVariacao.produto.nome}</strong> — Escolha o tamanho/cor:
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(modalVariacao.produto as any).variacoes
                  ?.filter((v: any) => v.ativo)
                  .map((v: any) => {
                    const label = [v.tamanho, v.cor].filter(Boolean).join(' / ');
                    return (
                      <button key={v.id} className="btn-secondary"
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px' }}
                        onClick={() => {
                          setModal({
                            produto: modalVariacao.produto,
                            tipo: modalVariacao.tipo,
                            variacaoId: v.id,
                            variacaoLabel: label,
                            variacaoEstoque: v.estoque,
                          });
                          setQtdAjuste(modalVariacao.tipo === 'ajuste' ? String(v.estoque) : '');
                          setObsAjuste('');
                          setModalVariacao(null);
                        }}>
                        <span style={{ fontWeight: 500 }}>{label || 'Sem tamanho/cor'}</span>
                        <span className={`badge ${v.estoque <= v.estoqueMinimo ? 'badge-yellow' : 'badge-green'}`}>
                          {v.estoque} un.
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal entrada / saída / ajuste */}
      {modal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>
                {modal.tipo === 'entrada' && <><ArrowDown size={16} style={{ color: 'var(--green)', verticalAlign: -2 }} /> {TITULO_MOV.entrada}</>}
                {modal.tipo === 'saida' && <><ArrowUp size={16} style={{ color: 'var(--red)', verticalAlign: -2 }} /> {TITULO_MOV.saida}</>}
                {modal.tipo === 'ajuste' && <><RefreshCw size={16} style={{ color: 'var(--blue)', verticalAlign: -2 }} /> {TITULO_MOV.ajuste}</>}
              </h2>
              <button className="btn-ghost" onClick={() => setModal(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              {/* Info produto */}
              <div className="est-modal-prod">
                <div className="est-modal-prod-nome">
                  {modal.produto.nome}
                  {modal.variacaoLabel && <span style={{ color: 'var(--text-2)', fontWeight: 500 }}> — {modal.variacaoLabel}</span>}
                </div>
                <div className="est-modal-prod-info">
                  <span>{modal.variacaoId ? 'Estoque desta variação' : 'Estoque atual'}: <strong>{fmtQtd(modal.produto, estoqueBase(modal))}</strong></span>
                  {!modal.variacaoId && <span>Mínimo: <strong>{fmtQtd(modal.produto, modal.produto.estoqueMinimo)}</strong></span>}
                </div>
              </div>

              <div className="form-grid" style={{ gridTemplateColumns: '1fr', gap: 14, marginTop: 16 }}>
                <div className="form-group">
                  <label className="form-label">
                    {modal.tipo === 'entrada' ? 'Quantidade a adicionar' : modal.tipo === 'saida' ? 'Quantidade a retirar' : 'Novo estoque total'}
                    {modal.produto.tipoVenda === 'fracionado' ? ` (${modal.produto.unidadeMedida})` : ''}
                  </label>
                  {modal.produto.tipoVenda === 'fracionado' ? (
                    <input
                      type="text" inputMode="decimal"
                      value={qtdAjuste}
                      onChange={e => setQtdAjuste(e.target.value.replace(/[^\d.,]/g, ''))}
                      placeholder="0,000"
                      style={{ textAlign: 'center', fontWeight: 600, fontSize: 18 }}
                    />
                  ) : (
                    <div className="est-qtd-input-wrap">
                      <button className="cx-qtd-btn" onClick={() => setQtdAjuste(q => String(Math.max(0, parseInt(q || '0') - 1)))}>
                        <Minus size={13} />
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={qtdAjuste}
                        onChange={e => setQtdAjuste(e.target.value)}
                        style={{ textAlign: 'center', fontWeight: 600, fontSize: 18 }}
                      />
                      <button className="cx-qtd-btn" onClick={() => setQtdAjuste(q => String(parseInt(q || '0') + 1))}>
                        <Plus size={13} />
                      </button>
                    </div>
                  )}
                  {modal.tipo === 'entrada' && qtdAjuste && parseFloat(qtdAjuste.replace(',', '.')) > 0 && (
                    <div style={{ fontSize: 12, color: 'var(--green)', marginTop: 6 }}>
                      Novo total: {fmtQtd(modal.produto, estoqueBase(modal) + parseFloat(qtdAjuste.replace(',', '.')))}
                    </div>
                  )}
                  {modal.tipo === 'saida' && qtdAjuste && parseFloat(qtdAjuste.replace(',', '.')) > 0 && (
                    parseFloat(qtdAjuste.replace(',', '.')) > estoqueBase(modal) ? (
                      <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 6 }}>
                        Maior que o estoque atual ({fmtQtd(modal.produto, estoqueBase(modal))}).
                      </div>
                    ) : (
                      <div style={{ fontSize: 12, color: 'var(--yellow)', marginTop: 6 }}>
                        Novo total: {fmtQtd(modal.produto, estoqueBase(modal) - parseFloat(qtdAjuste.replace(',', '.')))}
                      </div>
                    )
                  )}
                </div>
                <div className="form-group">
                  <label className="form-label">Observação <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                  <input
                    value={obsAjuste}
                    onChange={e => setObsAjuste(e.target.value)}
                    placeholder={modal.tipo === 'entrada' ? 'Ex: Compra de fornecedor' : modal.tipo === 'saida' ? 'Ex: Venda do dia 10/10 não lançada, produto com defeito' : 'Ex: Contagem física'}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModal(null)}>Cancelar</button>
              <button
                className="btn-primary"
                onClick={confirmarAjuste}
                disabled={salvandoMov || !qtdAjuste || parseFloat(qtdAjuste.replace(',', '.')) < 0 ||
                  (modal.tipo === 'saida' && parseFloat(qtdAjuste.replace(',', '.')) > estoqueBase(modal))}
              >
                {salvandoMov ? 'Salvando...' : modal.tipo === 'entrada' ? 'Registrar entrada' : modal.tipo === 'saida' ? 'Registrar saída' : 'Salvar ajuste'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
