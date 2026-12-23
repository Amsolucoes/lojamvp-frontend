import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RotateCcw, Search } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { Paginacao } from '../../components/Paginacao';
import { dadosParaRecriarProduto, textoDoCancelamento } from '../../utils/vendasCanceladas';
import './VendasExcluidas.css';

interface ItemExcluido {
  id: string; produtoId: string | null; nomeProduto: string; codigoBarras: string | null;
  quantidade: number; precoUnitario: number; subtotal: number; ehServico: boolean;
  cancelado: boolean; canceladoEm: string | null; canceladoPorNome: string | null;
  produtoExiste: boolean; podeRestaurar: boolean; motivoNaoRestaura: string | null;
}
interface VendaExcluida {
  id: string; situacao: 'excluida' | 'item_cancelado'; criadaEm: string; nomeCliente: string | null;
  total: number; desconto: number; totalFinal: number; formaPagamento: string; formasPagamento: string | null;
  excluidaEm: string | null; excluidaPorNome: string | null;
  podeRestaurar: boolean; motivoNaoRestaura: string | null; itens: ItemExcluido[];
}
interface Pagina { itens: VendaExcluida[]; total: number; pagina: number; tamanho: number }

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const LABEL_PAG: Record<string, string> = { dinheiro: 'Dinheiro', pix: 'Pix', credito: 'Crédito', debito: 'Débito', carteira: 'Carteira' };

function formasTexto(v: VendaExcluida): string {
  try {
    const lista = v.formasPagamento ? JSON.parse(v.formasPagamento) as { forma: string; valor: number }[] : [];
    if (lista.length > 0) return lista.map(f => `${LABEL_PAG[f.forma] ?? f.forma} ${fmt(f.valor)}`).join(' + ');
  } catch { /* usa a forma principal */ }
  return LABEL_PAG[v.formaPagamento] ?? v.formaPagamento;
}

// Fluxo de Caixa → Vendas excluídas: vendas excluídas e vendas com item cancelado, com filtro de período (data da venda) e pesquisa por produto,
// código de barras ou descrição. Restaurar refaz a baixa de estoque e o lançamento no caixa; se o produto não existe mais, dá para recriá-lo.
export function VendasExcluidas() {
  const { recarregar } = useApp();
  const { sucesso, erro, info } = useToast();
  const navigate = useNavigate();
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState({ de: '', ate: '', busca: '' });   // o que de fato foi aplicado (só muda ao clicar em Filtrar)
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(10);
  const [dados, setDados] = useState<Pagina | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [restaurando, setRestaurando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const q = new URLSearchParams({ pagina: String(pagina), tamanho: String(porPagina) });
      if (filtro.de) q.set('de', filtro.de);
      if (filtro.ate) q.set('ate', filtro.ate);
      if (filtro.busca.trim()) q.set('busca', filtro.busca.trim());
      setDados(await api.get<Pagina>(`/api/vendas/excluidas?${q.toString()}`));
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setCarregando(false);
    }
  }, [pagina, porPagina, filtro, erro]);

  useEffect(() => { void carregar(); }, [carregar]);

  function aplicarFiltro() { setPagina(1); setFiltro({ de, ate, busca }); }
  function limparFiltro() { setDe(''); setAte(''); setBusca(''); setPagina(1); setFiltro({ de: '', ate: '', busca: '' }); }

  async function restaurar(chave: string, url: string) {
    setRestaurando(chave);
    try {
      const r = await api.post<{ mensagem: string }>(url, {});
      sucesso(r.mensagem);
      await recarregar(true);
      await carregar();
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setRestaurando(null);
    }
  }

  function recriarProduto(item: ItemExcluido) {
    info('Salve o produto e depois volte aqui em "Vendas excluídas" e clique em Restaurar.');
    navigate('/produtos', { state: { novoProduto: dadosParaRecriarProduto(item) } });
  }

  const lista = dados?.itens ?? [];

  return (
    <div>
      <div className="vx-filtros">
        <label>De<input type="date" value={de} onChange={e => setDe(e.target.value)} /></label>
        <label>Até<input type="date" value={ate} onChange={e => setAte(e.target.value)} /></label>
        <label className="vx-busca">Produto, código ou descrição
          <input type="search" placeholder="Ex.: camisa, 7891234 ou 'algodão'" value={busca}
            onChange={e => setBusca(e.target.value)} onKeyDown={e => e.key === 'Enter' && aplicarFiltro()} />
        </label>
        <button className="btn-primary" onClick={aplicarFiltro}><Search size={13} style={{ verticalAlign: -2 }} /> Filtrar</button>
        {(filtro.de || filtro.ate || filtro.busca) && <button className="btn-ghost" onClick={limparFiltro}>Limpar</button>}
      </div>
      <p style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 12 }}>
        O período filtra pela <strong>data da venda</strong>. Aqui ficam as vendas que foram excluídas e as vendas que tiveram algum item cancelado.
      </p>

      {carregando && !dados && <p style={{ color: 'var(--text-3)' }}>Carregando…</p>}
      {dados && lista.length === 0 && (
        <div className="empty" style={{ padding: '40px 0' }}><p>Nenhuma venda excluída ou com item cancelado{filtro.busca || filtro.de || filtro.ate ? ' para este filtro' : ''}.</p></div>
      )}

      {lista.map(v => {
        const faltando = v.itens.filter(i => !i.cancelado && !i.ehServico && !i.produtoExiste);
        return (
          <div key={v.id} className="vx-card">
            <div className="vx-topo">
              <div>
                <strong>{new Date(v.criadaEm).toLocaleDateString('pt-BR')}</strong> · {v.nomeCliente || 'Sem cliente'} · venda #{v.id.slice(0, 8)}
                {' '}<span className={`badge ${v.situacao === 'excluida' ? 'badge-red' : 'badge-yellow'}`}>{v.situacao === 'excluida' ? 'Venda excluída' : 'Item cancelado'}</span>
              </div>
              <div style={{ fontWeight: 700 }}>{fmt(v.totalFinal)}</div>
            </div>
            <div className="vx-sub">
              {formasTexto(v)}
              {v.situacao === 'excluida' && v.excluidaEm && ` · excluída em ${fmtDataHora(v.excluidaEm)}${v.excluidaPorNome ? ` por ${v.excluidaPorNome}` : ''}`}
            </div>

            <div className="vx-itens">
              {v.itens.map(i => (
                <div key={i.id} className={`vx-item${i.cancelado ? ' item-venda-cancelado' : ''}`}>
                  <span className="vx-item-nome item-venda-nome">
                    {i.nomeProduto} ×{i.quantidade.toLocaleString('pt-BR')} · {fmt(i.subtotal)}
                    {i.codigoBarras && <span style={{ color: 'var(--text-3)', fontSize: 11 }}> · cód. {i.codigoBarras}</span>}
                  </span>
                  {i.cancelado && <><span className="badge badge-red" style={{ fontSize: 10 }}>Cancelado</span><span className="item-venda-quem">{textoDoCancelamento(i)}</span></>}
                  {i.cancelado && v.situacao === 'item_cancelado' && (
                    <>
                      <button className="btn-secondary" disabled={!i.podeRestaurar || restaurando !== null}
                        title={i.motivoNaoRestaura ?? 'Voltar este item para a venda'}
                        onClick={() => restaurar(i.id, `/api/vendas/${v.id}/itens/${i.id}/restaurar`)}>
                        <RotateCcw size={12} style={{ verticalAlign: -2 }} /> {restaurando === i.id ? 'Restaurando…' : 'Restaurar item'}
                      </button>
                      {!i.produtoExiste && <button className="btn-ghost" onClick={() => recriarProduto(i)}>Recriar produto</button>}
                    </>
                  )}
                </div>
              ))}
            </div>

            {v.situacao === 'item_cancelado' && v.itens.some(i => i.cancelado && i.motivoNaoRestaura) && (
              <div className="vx-motivo">{v.itens.find(i => i.cancelado && i.motivoNaoRestaura)?.motivoNaoRestaura}</div>
            )}

            {v.situacao === 'excluida' && (
              <>
                {v.motivoNaoRestaura && <div className="vx-motivo">{v.motivoNaoRestaura}</div>}
                <div className="vx-acoes">
                  <button className="btn-primary" disabled={!v.podeRestaurar || restaurando !== null}
                    title={v.motivoNaoRestaura ?? 'Voltar a venda com estoque e caixa como estavam'}
                    onClick={() => restaurar(v.id, `/api/vendas/${v.id}/restaurar`)}>
                    <RotateCcw size={13} style={{ verticalAlign: -2 }} /> {restaurando === v.id ? 'Restaurando…' : 'Restaurar venda'}
                  </button>
                  {faltando.map(i => (
                    <button key={i.id} className="btn-secondary" onClick={() => recriarProduto(i)}>Recriar produto "{dadosParaRecriarProduto(i).nome}"</button>
                  ))}
                </div>
              </>
            )}
          </div>
        );
      })}

      {dados && dados.total > 0 && (
        <Paginacao paginaAtual={pagina} totalItens={dados.total} porPagina={porPagina}
          onMudarPagina={setPagina} onMudarPorPagina={setPorPagina} opcoesPorPagina={[10, 25, 50]} />
      )}
    </div>
  );
}
