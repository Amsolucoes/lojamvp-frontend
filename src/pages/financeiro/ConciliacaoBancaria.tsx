import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../services/api';
import { BarraFixa } from '../../components/BarraFixa';
import { Paginacao } from '../../components/Paginacao';
import { SkeletonLista } from '../../components/Skeleton';
import { useToast } from '../../context/ToastContext';
import { useRolarAoTrocarPagina } from '../../hooks/useRolarAoTrocarPagina';
import {
  acaoDaLinha, contagemDasAbas, contasParaTransferencia, diaDaLinha, escolhaDaLinha, montarPedidoDoLote, montarPlano, montarQueryLinhas, pedidoDeTransferencia, periodoAtual, periodoRapido,
  planoPadraoDaLinha, resumoDasLinhas, resumoDoLote, valorBr, type PeriodoRapido,
  type Candidato, type CartaoSimples, type CategoriaSimples, type FiltrosLinhas, type LancamentoResumo, type LinhaExtrato, type ResultadoLote, type SituacaoLinha,
} from '../../utils/conciliacao';
import { ConfirmarLoteExtratoModal } from './ConfirmarLoteExtratoModal';
import { CriarLancamentoExtratoModal } from './CriarLancamentoExtratoModal';
import { EscolherLancamentoModal } from './EscolherLancamentoModal';
import { ImportadorExtrato, type ContaDoExtrato } from './ImportadorExtrato';
import { PagarFaturaExtratoModal } from './PagarFaturaExtratoModal';
import { TransferenciaExtratoModal } from './TransferenciaExtratoModal';
import { LinhaExtratoItem, type EscolhaMostrada } from './LinhaExtratoItem';
import { LinhaExtratoCompacta } from './LinhaExtratoCompacta';
import './ConciliacaoBancaria.css';

interface Dados { itens: LinhaExtrato[]; total: number; totaisPorSituacao: Partial<Record<SituacaoLinha, number>> }
type Modal = { tipo: 'criar' | 'outra' | 'ja' | 'fatura' | 'transferencia'; linha: LinhaExtrato } | { tipo: 'lote' } | null;
type Detalhe = { descricao: string; valor: number; vencimento: string };

const TAMANHOS = [20, 50, 100];
const FILTROS_INICIAIS: FiltrosLinhas = { status: 'pendente', contaId: '', busca: '', de: '', ate: '', pagina: 1, tamanho: 20 };

// Conciliação bancária: importa o extrato (OFX, CSV ou Excel) da conta e deixa o usuário CONFIRMAR, linha a linha ou em lote, com quê cada movimentação se parece.
// A tela só sugere; nada é pago, criado, ligado ou ignorado sem um clique do usuário.
export function ConciliacaoBancaria({ compacto = false, onFechar }: Readonly<{ compacto?: boolean; onFechar?: () => void }>) {
  const { sucesso, erro, aviso } = useToast();
  const [contas, setContas] = useState<(ContaDoExtrato & { banco?: string | null })[]>([]);
  const [categorias, setCategorias] = useState<CategoriaSimples[] | null>(null);
  const [cartoes, setCartoes] = useState<CartaoSimples[] | null>(null);
  const [filtros, setFiltros] = useState<FiltrosLinhas>(FILTROS_INICIAIS);
  const [buscaDigitada, setBuscaDigitada] = useState('');
  const [dados, setDados] = useState<Dados | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [escolhas, setEscolhas] = useState<Record<string, string>>({});
  const [detalhes, setDetalhes] = useState<Record<string, Detalhe>>({});
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [recarregar, setRecarregar] = useState(0);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);   // só faz diferença no celular, onde a barra presa precisa ser baixa
  const [planos, setPlanos] = useState<Record<string, string>>({});          // celular: o que fazer com cada linha (escolhido na lista)
  const [categoriaDaLinha, setCategoriaDaLinha] = useState<Record<string, string>>({});
  const [importadorAberto, setImportadorAberto] = useState(false);   // celular: o importador só aparece quando não há linhas ou ao tocar em "Outro arquivo"
  const listaRef = useRef<HTMLDivElement>(null);
  useRolarAoTrocarPagina(filtros.pagina, listaRef);

  useEffect(() => {
    api.get<(ContaDoExtrato & { banco?: string | null })[]>('/api/financeiro/contas').then(setContas).catch(() => {});
  }, []);

  // No celular a categoria de cada lançamento novo é escolhida na própria linha: já traz a lista.
  useEffect(() => {
    if (compacto) api.get<CategoriaSimples[]>('/api/financeiro/categorias').then(setCategorias).catch(() => setCategorias([]));
  }, [compacto]);

  // A busca por texto espera o usuário parar de digitar
  useEffect(() => {
    const t = setTimeout(() => setFiltros(f => (f.busca === buscaDigitada ? f : { ...f, busca: buscaDigitada, pagina: 1 })), 400);
    return () => clearTimeout(t);
  }, [buscaDigitada]);

  useEffect(() => {
    let atual = true;
    setCarregando(true);
    api.get<Dados>(`/api/financeiro/extrato/linhas?${montarQueryLinhas(filtros)}`)
      .then(r => {
        if (!atual) return;
        setDados(r);
        setErroLista(null);
        const ids = new Set(r.itens.map(l => l.id));
        setSelecionadas(s => new Set([...s].filter(id => ids.has(id))));
      })
      .catch(e => { if (atual) setErroLista((e as Error).message); })
      .finally(() => { if (atual) setCarregando(false); });
    return () => { atual = false; };
  }, [filtros, recarregar]);

  const atualizar = useCallback(() => setRecarregar(n => n + 1), []);
  const linhas = dados?.itens ?? [];
  const nomeDaConta = useMemo(() => Object.fromEntries(contas.map(c => [c.id, c.nome])), [contas]);

  function mudarFiltro(parte: Partial<FiltrosLinhas>) {
    setFiltros(f => ({ ...f, ...parte, pagina: parte.pagina ?? 1 }));
    if (!('pagina' in parte)) setSelecionadas(new Set());
  }

  function escolhaMostrada(l: LinhaExtrato): EscolhaMostrada | null {
    const id = escolhaDaLinha(l, escolhas);
    if (!id) return null;
    const c = l.sugestao?.candidatos.find(x => x.lancamentoId === id);
    if (c) return { lancamentoId: id, descricao: c.descricao, valor: c.valor, vencimento: c.vencimento, motivo: c.motivo, valorDiferente: c.valorDiferente, doUsuario: false };
    const d = detalhes[id];
    return d ? { lancamentoId: id, ...d, doUsuario: true } : null;
  }

  async function executar(chave: string, chamada: () => Promise<unknown>, mensagem: string) {
    if (ocupada) return;
    setOcupada(chave);
    try {
      await chamada();
      sucesso(mensagem);
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setOcupada(null);
      setModal(null);
      atualizar();   // sempre recarrega: se deu erro, a linha pode ter mudado em outra tela
    }
  }

  const rota = (l: LinhaExtrato, acao: string) => `/api/financeiro/extrato/linhas/${l.id}/${acao}`;

  const confirmar = (l: LinhaExtrato) => {
    const lancamentoId = escolhaDaLinha(l, escolhas);
    if (lancamentoId) executar(l.id, () => api.post(rota(l, 'conciliar'), { lancamentoId }), 'Linha confirmada: o lançamento foi marcado como pago/recebido.');
  };
  const criar = (l: LinhaExtrato, d: { categoriaId: string | null; descricao: string; data: string }) =>
    executar(l.id, () => api.post(rota(l, 'criar-lancamento'), d), 'Lançamento criado.');
  const jaLancado = (l: LinhaExtrato, lancamentoId: string) =>
    executar(l.id, () => api.post(rota(l, 'ja-lancado'), { lancamentoId }), 'Linha ligada ao lançamento que já existia.');
  const pagarFatura = (l: LinhaExtrato, pedido: object) =>
    executar(l.id, () => api.post(rota(l, 'pagar-fatura'), pedido), 'Pagamento ligado à fatura do cartão.');
  const transferir = (l: LinhaExtrato, pedido: object) =>
    executar(l.id, () => api.post(rota(l, 'transferencia'), pedido), 'Transferência registrada.');
  const ignorar = (l: LinhaExtrato) => executar(l.id, () => api.post(rota(l, 'ignorar'), {}), 'Linha ignorada.');
  const desfazer = (l: LinhaExtrato) => executar(l.id, () => api.post(rota(l, 'desfazer'), {}), 'Decisão desfeita: a linha voltou para pendente.');

  function escolherOutra(l: LinhaExtrato, lanc: LancamentoResumo) {
    setEscolhas(e => ({ ...e, [l.id]: lanc.id }));
    setPlanos(p => ({ ...p, [l.id]: 'm' }));
    setDetalhes(d => ({ ...d, [lanc.id]: { descricao: lanc.descricao, valor: lanc.valor, vencimento: lanc.vencimento } }));
    setModal(null);
  }

  function usarCandidato(l: LinhaExtrato, c: Candidato) {
    setEscolhas(e => ({ ...e, [l.id]: c.lancamentoId }));
  }

  async function abrirCriar(l: LinhaExtrato) {
    setModal({ tipo: 'criar', linha: l });
    if (categorias) return;
    try { setCategorias(await api.get<CategoriaSimples[]>('/api/financeiro/categorias')); } catch { setCategorias([]); }
  }

  async function abrirFatura(l: LinhaExtrato) {
    setModal({ tipo: 'fatura', linha: l });
    if (cartoes) return;
    try { setCartoes(await api.get<CartaoSimples[]>('/api/financeiro/cartoes')); } catch { setCartoes([]); }
  }

  const pedido = useMemo(() => montarPedidoDoLote(linhas, selecionadas, escolhas), [linhas, selecionadas, escolhas]);

  async function confirmarLote() {
    if (ocupada || pedido.itens.length === 0) return;
    setOcupada('lote');
    try {
      const r = await api.post<ResultadoLote>('/api/financeiro/extrato/linhas/conciliar-lote', { itens: pedido.itens });
      const resumo = resumoDoLote(r);
      if (resumo.tipo === 'sucesso') sucesso(resumo.texto); else if (resumo.tipo === 'aviso') aviso(resumo.texto); else erro(resumo.texto);
      setSelecionadas(new Set());
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setOcupada(null);
      setModal(null);
      atualizar();
    }
  }

  const ativasContas = contas.filter(c => c.ativa);
  const outrasContasDa = (l: LinhaExtrato) => contasParaTransferencia(ativasContas, l.contaBancariaId).map(c => ({ id: c.id, nome: c.nome }));
  const planoDa = (l: LinhaExtrato) => planos[l.id] ?? planoPadraoDaLinha(l, escolhas, outrasContasDa(l).map(c => c.id));

  // Celular: a lista de cada linha só marca o que fazer; o que vale é o "Aplicar conciliação", que faz tudo de uma vez.
  function mudarPlano(l: LinhaExtrato, valor: string) {
    if (valor === 'x:outra') { setModal({ tipo: 'outra', linha: l }); return; }
    if (valor === 'x:fatura') { void abrirFatura(l); return; }
    if (valor === 'x:ja') { if (l.sugestao?.jaLancado) void jaLancado(l, l.sugestao.jaLancado.lancamentoId); else setModal({ tipo: 'ja', linha: l }); return; }
    if (valor.startsWith('m:')) { setEscolhas(e => ({ ...e, [l.id]: valor.slice(2) })); setPlanos(p => ({ ...p, [l.id]: 'm' })); return; }
    setPlanos(p => ({ ...p, [l.id]: valor }));
  }

  async function aplicarConciliacao() {
    if (ocupada) return;
    const plano = montarPlano(linhas, planoDa, escolhas, categoriaDaLinha);
    const quantas = plano.conciliar.length + plano.criar.length + plano.transferir.length + plano.ignorar.length;
    if (quantas === 0) { aviso('Nada para aplicar: escolha o que fazer com cada linha pendente.'); return; }
    if (plano.semCategoria > 0) { aviso(`${plano.semCategoria} ${plano.semCategoria === 1 ? 'despesa nova está' : 'despesas novas estão'} sem categoria. Escolha a categoria de cada uma.`); return; }
    setOcupada('lote');
    let feitas = 0, falhas = 0;
    let primeiroErro: string | null = null;
    const tentar = async (chamada: () => Promise<unknown>) => {
      try { await chamada(); feitas++; } catch (e) { falhas++; primeiroErro ??= (e as Error).message; }
    };
    if (plano.conciliar.length > 0) {
      try {
        const r = await api.post<ResultadoLote>('/api/financeiro/extrato/linhas/conciliar-lote', { itens: plano.conciliar });
        feitas += r.conciliadas; falhas += r.falhas;
      } catch (e) { falhas += plano.conciliar.length; primeiroErro ??= (e as Error).message; }
    }
    for (const c of plano.criar) await tentar(() => api.post(rota(c.linha, 'criar-lancamento'), { categoriaId: c.categoriaId, descricao: c.linha.descricao.trim(), data: diaDaLinha(c.linha) }));
    for (const t of plano.transferir) {
      const existente = t.linha.sugestao?.transferenciaExistente;
      await tentar(() => api.post(rota(t.linha, 'transferencia'), pedidoDeTransferencia(t.contaOutraId, existente, !!existente)));
    }
    for (const l of plano.ignorar) await tentar(() => api.post(rota(l, 'ignorar'), {}));
    if (falhas === 0) sucesso(`${feitas} ${feitas === 1 ? 'linha aplicada' : 'linhas aplicadas'}.`);
    else if (feitas > 0) aviso(`${feitas} ${feitas === 1 ? 'linha aplicada' : 'linhas aplicadas'}, mas ${falhas} não ${falhas === 1 ? 'deu' : 'deram'} certo: ${primeiroErro}`);
    else erro(primeiroErro ?? 'Não foi possível aplicar a conciliação.');
    setOcupada(null);
    setPlanos({});
    setCategoriaDaLinha({});
    atualizar();
  }

  const itensDoLote = pedido.itens.flatMap(i => {
    const linha = linhas.find(l => l.id === i.linhaId);
    const info = linha && (linha.sugestao?.candidatos.find(c => c.lancamentoId === i.lancamentoId) ?? detalhes[i.lancamentoId]);
    return linha && info ? [{ linha, descricaoLancamento: info.descricao, valorLancamento: info.valor }] : [];
  });

  const abas = contagemDasAbas(dados?.totaisPorSituacao);
  const resumo = resumoDasLinhas(linhas, planoDa, dados?.totaisPorSituacao?.ignorada ?? 0);
  const totalGeral = abas.reduce((soma, a) => soma + a.qtd, 0);
  const semExtrato = dados !== null && totalGeral === 0;   // nada importado ainda
  const mostrarImportador = !compacto || importadorAberto || semExtrato;
  const ativas = contas.filter(c => c.ativa);
  const total = dados?.total ?? 0;
  const filtrosAtivos = (filtros.contaId ? 1 : 0) + (filtros.de || filtros.ate ? 1 : 0);

  const Barra = compacto ? 'div' : BarraFixa;
  const propsBarra = compacto ? { className: 'fm-barra-lista' } : { classe: 'conc-barra' };

  return (
    <div className={compacto ? 'conc-compacto' : 'page fin-page conc-page'}>
      {!compacto && (
        <div className="page-header" style={{ marginBottom: 14 }}>
          <div>
            <h1 className="page-title">Conciliação bancária</h1>
            <p className="page-subtitle">Importe o extrato do banco e confirme, uma a uma, o que bate com o seu Financeiro.</p>
          </div>
        </div>
      )}

      {compacto && (
        <div className="conc-cc-cab">
          <div className="conc-cc-titulo">
            <h2>Conciliação bancária</h2>
            {onFechar && <button type="button" className="fn-editar-link" onClick={onFechar}>Fechar</button>}
          </div>
          <p className="conc-cc-sub">
            {mostrarImportador
              ? 'Importe o extrato do banco em Excel, CSV ou OFX. O sistema confere com o que você já lançou e mostra o que falta.'
              : `${total} ${total === 1 ? 'linha' : 'linhas'} no extrato`}
          </p>
          {!mostrarImportador && dados && (
            <>
              <div className="conc-cc-chips" aria-label="Resumo das linhas">
                <span className="m">✓ {resumo.conciliar} conciliar</span>
                <span className="n">＋ {resumo.novos} novos</span>
                <span className="t">⇄ {resumo.transferencias} transferências</span>
                <span>⊘ {resumo.ignorar} ignorar</span>
              </div>
              <p className="conc-cc-totais">No extrato: entradas <b className="entrada">{valorBr(resumo.entradas)}</b> · saídas <b className="saida">{valorBr(resumo.saidas)}</b></p>
            </>
          )}
        </div>
      )}

      {compacto && importadorAberto && !semExtrato && (
        <button type="button" className="fn-editar-link conc-cc-voltar" onClick={() => setImportadorAberto(false)}>‹ Voltar às linhas</button>
      )}
      {mostrarImportador && <ImportadorExtrato contas={contas} onImportado={(_, contaId) => { setFiltros(f => ({ ...f, status: 'pendente', contaId: f.contaId ? contaId : '', pagina: 1 })); setImportadorAberto(false); atualizar(); }} />}

      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {!(compacto && mostrarImportador) && <Barra {...(propsBarra as any)}>
        <div className="conc-abas" role="tablist" aria-label="Situação das linhas">
          {abas.map(a => (
            <button key={a.chave} role="tab" aria-selected={filtros.status === a.chave}
              className={`fm-pill${filtros.status === a.chave ? ' active' : ''}`} onClick={() => mudarFiltro({ status: a.chave })}>
              {a.rotulo} ({a.qtd})
            </button>
          ))}
        </div>
        <div className="conc-filtros">
          <input className="conc-busca" placeholder="Buscar por descrição ou valor…" aria-label="Buscar no extrato" value={buscaDigitada} onChange={e => setBuscaDigitada(e.target.value)} />
          <button type="button" className="btn-secondary conc-btn-filtros" aria-expanded={filtrosAbertos} onClick={() => setFiltrosAbertos(a => !a)}>
            Filtros{filtrosAtivos > 0 ? ` (${filtrosAtivos})` : ''}
          </button>
          <div className={`conc-filtros-extra${filtrosAbertos ? '' : ' fechado'}`}>
            {ativas.length > 1 && (
              <select aria-label="Filtrar por conta" value={filtros.contaId} onChange={e => mudarFiltro({ contaId: e.target.value })}>
                <option value="">Todas as contas</option>
                {ativas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            )}
            <select aria-label="Período" value={periodoAtual(filtros.de, filtros.ate)}
              onChange={e => { const v = e.target.value as PeriodoRapido; if (v !== 'personalizado') mudarFiltro(periodoRapido(v)); }}>
              <option value="tudo">Todo o período</option>
              <option value="mes">Este mês</option>
              <option value="30dias">Últimos 30 dias</option>
              {periodoAtual(filtros.de, filtros.ate) === 'personalizado' && <option value="personalizado">Personalizado</option>}
            </select>
            <label className="conc-data-filtro">De <input type="date" aria-label="Data inicial" value={filtros.de} onChange={e => mudarFiltro({ de: e.target.value })} /></label>
            <label className="conc-data-filtro">Até <input type="date" aria-label="Data final" value={filtros.ate} onChange={e => mudarFiltro({ ate: e.target.value })} /></label>
          </div>
        </div>
        {selecionadas.size > 0 && (
          <div className="conc-selecao">
            <span>{selecionadas.size} {selecionadas.size === 1 ? 'selecionada' : 'selecionadas'}</span>
            <button className="btn-primary" disabled={!!ocupada} onClick={() => setModal({ tipo: 'lote' })}>Confirmar selecionadas</button>
            <button className="btn-ghost" onClick={() => setSelecionadas(new Set())}>Limpar</button>
          </div>
        )}
      </Barra>}

      {!(compacto && mostrarImportador) && <div ref={listaRef} className="conc-lista">
        {carregando && !dados ? (
          <SkeletonLista linhas={4} altura={96} />
        ) : erroLista ? (
          <div className="card conc-vazio-card" role="alert">
            <p>{erroLista}</p>
            <button className="btn-secondary" onClick={atualizar}>Tentar de novo</button>
          </div>
        ) : linhas.length === 0 ? (
          <div className="card conc-vazio-card">
            <p>{vazioTexto(filtros)}</p>
          </div>
        ) : (
          <div className={carregando ? 'conc-carregando' : undefined} aria-busy={carregando}>
            {linhas.map(l => compacto ? (
              <LinhaExtratoCompacta key={l.id} linha={l} plano={planoDa(l)} acao={acaoDaLinha(l, planoDa(l))} escolha={escolhaMostrada(l)}
                alternativas={(l.sugestao?.candidatos ?? []).filter(c => c.lancamentoId !== escolhaDaLinha(l, escolhas))} outrasContas={outrasContasDa(l)}
                categorias={categorias ?? []} categoriaId={categoriaDaLinha[l.id] ?? ''} ocupada={!!ocupada}
                onPlano={v => mudarPlano(l, v)} onCategoria={id => setCategoriaDaLinha(c => ({ ...c, [l.id]: id }))} onDesfazer={() => desfazer(l)} />
            ) : (
              <LinhaExtratoItem key={l.id} linha={l} escolha={escolhaMostrada(l)} selecionada={selecionadas.has(l.id)} ocupada={!!ocupada}
                onSelecionar={m => setSelecionadas(s => { const n = new Set(s); if (m) n.add(l.id); else n.delete(l.id); return n; })}
                onConfirmar={() => confirmar(l)} onUsarCandidato={c => usarCandidato(l, c)} onOutra={() => setModal({ tipo: 'outra', linha: l })}
                onCriar={() => abrirCriar(l)} onFatura={() => abrirFatura(l)} onTransferencia={() => setModal({ tipo: 'transferencia', linha: l })}
                onJaLancado={() => (l.sugestao?.jaLancado ? jaLancado(l, l.sugestao.jaLancado.lancamentoId) : setModal({ tipo: 'ja', linha: l }))}
                onIgnorar={() => ignorar(l)} onDesfazer={() => desfazer(l)} />
            ))}
          </div>
        )}
      </div>}

      {total > 0 && !(compacto && mostrarImportador) && (
        <Paginacao paginaAtual={filtros.pagina} totalItens={total} porPagina={filtros.tamanho} opcoesPorPagina={TAMANHOS}
          onMudarPagina={p => mudarFiltro({ pagina: p })} onMudarPorPagina={n => setFiltros(f => ({ ...f, tamanho: n, pagina: 1 }))} />
      )}

      {compacto && !mostrarImportador && (
        <div className="conc-cc-barra">
          <button type="button" className="btn-secondary" onClick={() => setImportadorAberto(true)}>‹ Outro arquivo</button>
          <button type="button" className="btn-primary" disabled={!!ocupada} onClick={aplicarConciliacao}>Aplicar conciliação</button>
        </div>
      )}

      {modal?.tipo === 'criar' && (
        <CriarLancamentoExtratoModal linha={modal.linha} categorias={categorias ?? []} contaNome={nomeDaConta[modal.linha.contaBancariaId] ?? 'da importação'}
          salvando={ocupada === modal.linha.id} onFechar={() => setModal(null)} onConfirmar={d => criar(modal.linha, d)} />
      )}
      {modal?.tipo === 'fatura' && cartoes && (
        <PagarFaturaExtratoModal linha={modal.linha} cartoes={cartoes} cartaoInicialId={modal.linha.sugestao?.cartaoSugeridoId ?? null}
          contaNome={nomeDaConta[modal.linha.contaBancariaId] ?? 'da importação'} salvando={ocupada === modal.linha.id}
          onFechar={() => setModal(null)} onConfirmar={p => pagarFatura(modal.linha, p)} />
      )}
      {modal?.tipo === 'transferencia' && (
        <TransferenciaExtratoModal linha={modal.linha} contas={contas} contaNome={nomeDaConta[modal.linha.contaBancariaId] ?? 'da importação'}
          salvando={ocupada === modal.linha.id} onFechar={() => setModal(null)} onConfirmar={p => transferir(modal.linha, p)} />
      )}
      {modal?.tipo === 'outra' && (
        <EscolherLancamentoModal linha={modal.linha} pagos={false} onFechar={() => setModal(null)} onEscolher={lanc => escolherOutra(modal.linha, lanc)} />
      )}
      {modal?.tipo === 'ja' && (
        <EscolherLancamentoModal linha={modal.linha} pagos onFechar={() => setModal(null)} onEscolher={lanc => jaLancado(modal.linha, lanc.id)} />
      )}
      {modal?.tipo === 'lote' && (
        <ConfirmarLoteExtratoModal itens={itensDoLote} semEscolha={pedido.semEscolha.length} enviando={ocupada === 'lote'} onFechar={() => setModal(null)} onConfirmar={confirmarLote} />
      )}
    </div>
  );
}

function vazioTexto(f: FiltrosLinhas): string {
  if (f.busca || f.de || f.ate || f.contaId) return 'Nenhuma linha encontrada com esses filtros.';
  switch (f.status) {
    case 'pendente': return 'Nenhuma linha pendente. Importe um extrato acima para começar.';
    case 'conciliada': return 'Nenhuma linha conciliada ainda.';
    case 'criada': return 'Nenhuma linha virou lançamento ainda.';
    default: return 'Nenhuma linha ignorada.';
  }
}
