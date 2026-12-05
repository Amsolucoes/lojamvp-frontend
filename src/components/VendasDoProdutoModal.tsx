import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Paginacao } from './Paginacao';
import { alternarSelecao, alternarTodasDaPagina, resumoDoLote, ResultadoLote } from '../utils/vendasCanceladas';
import './VendasDoProdutoModal.css';

interface VendaDoProduto {
  vendaId: string; criadaEm: string; nomeCliente: string | null; formaPagamento: string; totalFinal: number;
  itemId: string; nomeProduto: string; quantidade: number; precoUnitario: number; subtotal: number;
  itensAtivos: number; podeCancelarItem: boolean; motivoNaoCancelaItem: string | null;
}
interface Pagina { itens: VendaDoProduto[]; total: number; pagina: number; tamanho: number }
type Acao = 'excluir' | 'cancelar-item';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtData = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

// O produto tem vendas e por isso não pode ser excluído: aqui a pessoa resolve cada venda (excluir a venda inteira ou cancelar só o item
// dele), uma a uma ou em lote, e depois conclui a exclusão do produto. Tudo isso dá para desfazer em Fluxo de Caixa → Vendas excluídas.
export function VendasDoProdutoModal({ produtoId, produtoNome, onFechar, onResolvido, onExcluirProduto }: {
  produtoId: string;
  produtoNome: string;
  onFechar: () => void;
  onResolvido: () => void | Promise<void>;          // as vendas mudaram: quem chamou recarrega as listas
  onExcluirProduto: () => Promise<void>;           // conclui a exclusão do produto
}) {
  const { sucesso, erro, aviso } = useToast();
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(10);
  const [dados, setDados] = useState<Pagina | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [confirmar, setConfirmar] = useState<{ acao: Acao; ids: string[] } | null>(null);
  const [trabalhando, setTrabalhando] = useState(false);
  const [falhas, setFalhas] = useState<ResultadoLote[]>([]);

  const carregar = useCallback(async (p: number, tam: number) => {
    setCarregando(true);
    try {
      const r = await api.get<Pagina>(`/api/vendas/por-produto/${produtoId}?pagina=${p}&tamanho=${tam}`);
      // se a página ficou vazia (resolvemos a última venda dela), volta uma
      if (r.itens.length === 0 && r.total > 0 && p > 1) { setPagina(p - 1); return; }
      setDados(r);
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setCarregando(false);
    }
  }, [produtoId, erro]);

  useEffect(() => { void carregar(pagina, porPagina); }, [carregar, pagina, porPagina]);

  const idsDaPagina = (dados?.itens ?? []).map(i => i.vendaId);
  const totalVendas = dados?.total ?? 0;
  const todasDaPaginaMarcadas = idsDaPagina.length > 0 && idsDaPagina.every(id => selecionadas.has(id));

  // "Selecionar todas as N": busca os ids de todas as páginas (100 por vez)
  async function selecionarTodasAsVendas() {
    setTrabalhando(true);
    try {
      const todos = new Set<string>();
      for (let p = 1; todos.size < totalVendas && p <= 200; p++) {
        const r = await api.get<Pagina>(`/api/vendas/por-produto/${produtoId}?pagina=${p}&tamanho=100`);
        r.itens.forEach(i => todos.add(i.vendaId));
        if (r.itens.length === 0) break;
      }
      setSelecionadas(todos);
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setTrabalhando(false);
    }
  }

  async function executar() {
    if (!confirmar) return;
    const { acao, ids } = confirmar;
    setTrabalhando(true);
    setFalhas([]);
    try {
      // o servidor aceita até 200 vendas por vez: manda em blocos
      const resultados: ResultadoLote[] = [];
      for (let i = 0; i < ids.length; i += 200) {
        const bloco = ids.slice(i, i + 200);
        const r = await api.post<{ resultados: ResultadoLote[] }>(
          acao === 'excluir' ? '/api/vendas/lote/excluir' : '/api/vendas/lote/cancelar-item',
          acao === 'excluir' ? { vendaIds: bloco } : { vendaIds: bloco, produtoId });
        resultados.push(...r.resultados);
      }
      const resumo = resumoDoLote(resultados);
      if (resumo.falhas.length > 0) { setFalhas(resumo.falhas); aviso(resumo.texto); } else sucesso(resumo.texto);
      setSelecionadas(prev => { const nova = new Set(prev); resultados.filter(r => r.sucesso).forEach(r => nova.delete(r.vendaId)); return nova; });
      setConfirmar(null);
      await onResolvido();
      await carregar(pagina, porPagina);
    } catch (e) {
      erro((e as Error).message);
      setConfirmar(null);
    } finally {
      setTrabalhando(false);
    }
  }

  async function concluirExclusao() {
    setTrabalhando(true);
    try {
      await onExcluirProduto();
      sucesso(`"${produtoNome}" excluído com sucesso.`);
      onFechar();
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setTrabalhando(false);
    }
  }

  const qtdSel = selecionadas.size;
  const textoConfirmacao = confirmar && (confirmar.acao === 'excluir'
    ? `Excluir ${confirmar.ids.length === 1 ? 'esta venda' : `estas ${confirmar.ids.length} vendas`}? ${confirmar.ids.length === 1 ? 'Ela sai' : 'Elas saem'} do caixa e dos relatórios, o estoque volta e dá para restaurar depois em Fluxo de Caixa → Vendas excluídas.`
    : `Cancelar "${produtoNome}" ${confirmar.ids.length === 1 ? 'nesta venda' : `nestas ${confirmar.ids.length} vendas`}? A venda continua com os outros itens, o valor do item sai do total e do caixa e o estoque volta. Dá para desfazer em Vendas excluídas.`);

  return (
    <div className="modal-overlay" role="presentation" onClick={e => e.target === e.currentTarget && !trabalhando && onFechar()}
      onKeyDown={e => e.key === 'Escape' && !trabalhando && onFechar()}>
      <div className="modal vdp-modal-grande">
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>Vendas com "{produtoNome}"</h2>
          <button className="btn-ghost" onClick={onFechar} disabled={trabalhando}><X size={16} /></button>
        </div>
        <div className="modal-body">
          {totalVendas > 0 && (
            <p style={{ fontSize: 13, color: 'var(--text-2)', lineHeight: 1.6 }}>
              Este produto não pode ser excluído porque tem <strong>{totalVendas}</strong> venda(s). Para cada venda escolha: <strong>excluir a venda inteira</strong> ou <strong>cancelar só o item</strong> (a venda continua com os outros itens).
              Dá para desfazer depois, em <em>Fluxo de Caixa → Vendas excluídas</em>.
            </p>
          )}

          {carregando && !dados && <p style={{ color: 'var(--text-3)', marginTop: 12 }}>Carregando as vendas…</p>}

          {dados && totalVendas === 0 && (
            <div style={{ textAlign: 'center', padding: '24px 0' }}>
              <p style={{ fontSize: 14, color: 'var(--green)', fontWeight: 600 }}>Pronto! Nenhuma venda segura mais este produto.</p>
              <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 6 }}>Agora você já pode excluir "{produtoNome}".</p>
            </div>
          )}

          {dados && totalVendas > 0 && (
            <>
              <div className="vdp-barra">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                  <input type="checkbox" checked={todasDaPaginaMarcadas} onChange={() => setSelecionadas(s => alternarTodasDaPagina(s, idsDaPagina))} />
                  Selecionar todas desta página
                </label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  {totalVendas > idsDaPagina.length && qtdSel < totalVendas && (
                    <button className="btn-secondary" disabled={trabalhando} onClick={selecionarTodasAsVendas}>Selecionar as {totalVendas} vendas</button>
                  )}
                  {qtdSel > 0 && <button className="btn-ghost" onClick={() => setSelecionadas(new Set())}>Limpar seleção ({qtdSel})</button>}
                </div>
              </div>

              {qtdSel > 0 && (
                <div className="vdp-barra" style={{ background: 'var(--bg-3)', borderRadius: 8, padding: 10 }}>
                  <strong style={{ fontSize: 13 }}>{qtdSel} venda(s) selecionada(s)</strong>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn-secondary" disabled={trabalhando} onClick={() => setConfirmar({ acao: 'cancelar-item', ids: [...selecionadas] })}>Cancelar o item nas vendas selecionadas</button>
                    <button className="btn-danger" disabled={trabalhando} onClick={() => setConfirmar({ acao: 'excluir', ids: [...selecionadas] })}>Excluir vendas selecionadas</button>
                  </div>
                </div>
              )}

              <div className="vdp-lista vdp-rolagem">
                {dados.itens.map(v => (
                  <div key={v.itemId} className={`vdp-linha${selecionadas.has(v.vendaId) ? ' marcada' : ''}`}>
                    <input type="checkbox" checked={selecionadas.has(v.vendaId)} onChange={() => setSelecionadas(s => alternarSelecao(s, v.vendaId))} aria-label="Selecionar venda" />
                    <div className="vdp-info">
                      <div><strong>{fmtData(v.criadaEm)}</strong> · {v.nomeCliente || 'Sem cliente'} · venda #{v.vendaId.slice(0, 8)}</div>
                      <div className="vdp-sub">
                        {v.nomeProduto} ×{v.quantidade.toLocaleString('pt-BR')} · {fmt(v.precoUnitario)} = <strong>{fmt(v.subtotal)}</strong> · total da venda {fmt(v.totalFinal)} ({v.itensAtivos} item(s))
                      </div>
                    </div>
                    <div className="vdp-acoes">
                      <button className="btn-secondary" disabled={trabalhando || !v.podeCancelarItem}
                        title={v.motivoNaoCancelaItem ?? 'Cancela só este item; a venda continua'}
                        onClick={() => setConfirmar({ acao: 'cancelar-item', ids: [v.vendaId] })}>Cancelar item</button>
                      <button className="btn-danger" disabled={trabalhando} onClick={() => setConfirmar({ acao: 'excluir', ids: [v.vendaId] })}>Excluir venda</button>
                    </div>
                  </div>
                ))}
              </div>

              <Paginacao paginaAtual={pagina} totalItens={totalVendas} porPagina={porPagina}
                onMudarPagina={setPagina} onMudarPorPagina={setPorPagina} opcoesPorPagina={[10, 25, 50]} />
            </>
          )}

          {falhas.length > 0 && (
            <div className="vdp-erros">
              <strong>Estas vendas não puderam ser resolvidas:</strong>
              <ul>{falhas.map(f => <li key={f.vendaId}>venda #{f.vendaId.slice(0, 8)}: {f.mensagem}</li>)}</ul>
            </div>
          )}

          {confirmar && (
            <div className="vdp-erros" style={{ borderColor: 'var(--yellow)', color: 'var(--text-1)' }}>
              <p style={{ lineHeight: 1.6 }}>{textoConfirmacao}</p>
              <div style={{ display: 'flex', gap: 8, marginTop: 10, justifyContent: 'flex-end' }}>
                <button className="btn-secondary" disabled={trabalhando} onClick={() => setConfirmar(null)}>Voltar</button>
                <button className={confirmar.acao === 'excluir' ? 'btn-danger' : 'btn-primary'} disabled={trabalhando} onClick={executar}>
                  {trabalhando ? 'Aguarde…' : confirmar.acao === 'excluir' ? 'Sim, excluir' : 'Sim, cancelar o item'}
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onFechar} disabled={trabalhando}>Fechar</button>
          <button className="btn-danger" onClick={concluirExclusao} disabled={trabalhando || totalVendas > 0 || !dados}
            title={totalVendas > 0 ? 'Resolva todas as vendas primeiro' : 'Excluir o produto'}>Excluir o produto</button>
        </div>
      </div>
    </div>
  );
}
