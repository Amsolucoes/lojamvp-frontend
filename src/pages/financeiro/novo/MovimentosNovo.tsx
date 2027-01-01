import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, CheckSquare, ChevronDown, FileText, List, Search, Square } from 'lucide-react';
import { api } from '../../../services/api';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import { useApp } from '../../../context/AppContext';
import { useToast } from '../../../context/ToastContext';
import { dataLocalISO } from '../../../utils/data';
import { MESES_NOME } from '../../../utils/resumoMes';
import { PagarLoteModal } from '../PagarLoteModal';
import {
  alternarSelecao, idsSelecionaveis, paraItemDoLote, podeSelecionar, selecionadasVisiveis, totalDasSelecionadas,
} from '../../../utils/selecaoMovimentos';
import { imprimirMovimentos } from '../../../utils/relatorioMovimentos';
import { AcoesMovimentoSheet } from './AcoesMovimentoSheet';
import { PagarFaturaSheet } from './PagarFaturaSheet';
import { ehFaturaPagavel, referenciaDaFatura, subtituloDoPagamento } from '../../../utils/faturaMovimento';
import type { ModoPagamento } from '../../../utils/cartoesNovo';
import { CalendarioMovimentos } from './CalendarioMovimentos';
import { fmtSinal, ItemMovimentoNovo, type ApoioVisual } from './ItemMovimentoNovo';
import { LinhaArrastavel } from './LinhaArrastavel';
import { ehEditavel } from '../../../utils/acoesMovimento';
import {
  agruparPorDia, deLinhaPagar, deLinhaReceber, filtrarMovimentos, ROTULO_SITUACAO, rotuloDia,
  totaisMovimentos, type FiltroSituacaoMov, type FiltroTipoMov, type Movimento,
} from '../../../utils/movimentosNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const ABAS: ReadonlyArray<{ key: FiltroTipoMov; label: string }> = [
  { key: 'todas', label: 'Todas' }, { key: 'despesas', label: 'Despesas' }, { key: 'receitas', label: 'Receitas' },
];

interface Props {
  mes: number; // 0-11
  ano: number;
  tipoInicial?: FiltroTipoMov;
  situacaoInicial?: FiltroSituacaoMov;
  selecionarInicial?: boolean;   // abre já escolhendo contas para pagar de uma vez
  versao?: number;               // sobe quando algo foi lançado lá fora: busca de novo
  onTipo?: (tipo: FiltroTipoMov) => void;   // avisa a tela de fora qual aba está aberta
}

const OK_FATURA: Record<ModoPagamento, string> = { total: 'Fatura paga!', parcial: 'Pagamento parcial registrado!', parcelado: 'Fatura parcelada!' };

// Aba Movimentos do novo financeiro: contas a pagar e a receber do mês numa lista só, por dia.
export function MovimentosNovo({ mes, ano, tipoInicial = 'todas', situacaoInicial = 'tudo', selecionarInicial = false, versao: versaoExterna = 0, onTipo }: Props) {
  const { sucesso, erro: avisarErro } = useToast();
  const { nomeLoja } = useApp();
  const [calendario, setCalendario] = useState(false);
  const [movimentos, setMovimentos] = useState<Movimento[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [tipo, setTipo] = useState<FiltroTipoMov>(tipoInicial);
  const [situacao, setSituacao] = useState<FiltroSituacaoMov>(situacaoInicial);
  const [menuAberto, setMenuAberto] = useState(false);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState<Movimento | null>(null);
  const [excluindo, setExcluindo] = useState<Movimento | null>(null);
  const [selecionando, setSelecionando] = useState(selecionarInicial);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [pagamento, setPagamento] = useState<{ movs: Movimento[]; contas: { id: string; nome: string; ativa: boolean }[] } | null>(null);
  const [apoio, setApoio] = useState<ApoioVisual>({ icones: {}, bancoDaConta: {} });
  const [faturaAPagar, setFaturaAPagar] = useState<{ m: Movimento; contas: { id: string; nome: string }[]; contaInicial: string } | null>(null);
  const [pagandoFatura, setPagandoFatura] = useState(false);
  const [versao, setVersao] = useState(0);   // sobe depois de dar baixa/editar/excluir, para buscar de novo

  useEffect(() => { setTipo(tipoInicial); setSituacao(situacaoInicial); }, [tipoInicial, situacaoInicial]);

  // Ícone das categorias e banco de cada conta: só enfeite, se falhar a lista continua igual.
  useEffect(() => {
    let vivo = true;
    Promise.all([
      api.get<{ id: string; icone?: string | null }[]>('/api/financeiro/categorias'),
      api.get<{ id: string; banco?: string | null }[]>('/api/financeiro/contas'),
    ]).then(([cats, contas]) => {
      if (!vivo) return;
      setApoio({
        icones: Object.fromEntries(cats.filter(c => c.icone).map(c => [c.id, c.icone as string])),
        bancoDaConta: Object.fromEntries(contas.filter(c => c.banco).map(c => [c.id, c.banco as string])),
      });
    }).catch(() => undefined);
    return () => { vivo = false; };
  }, []);

  useEffect(() => {
    let vivo = true;
    setCarregando(true); setErro(false);
    const de = new Date(ano, mes, 1).toISOString();
    const ate = new Date(ano, mes + 1, 0).toISOString();
    Promise.all([
      api.get<Parameters<typeof deLinhaPagar>[0][]>(`/api/financeiro/pagar-unificado?ano=${ano}&mes=${mes + 1}&modo=agrupado&incluirFaturasPagas=true&pelaDataDoPagamento=true`),
      api.get<Parameters<typeof deLinhaReceber>[0][]>(`/api/financeiro/receber-unificado?de=${de}&ate=${ate}&pelaDataDoPagamento=true`),
    ])
      .then(([pagar, receber]) => { if (vivo) setMovimentos([...pagar.map(deLinhaPagar), ...receber.map(deLinhaReceber)]); })
      .catch(() => { if (vivo) setErro(true); })
      .finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, [mes, ano, versao, versaoExterna]);

  const hoje = dataLocalISO();
  const lista = useMemo(() => filtrarMovimentos(movimentos, { tipo, situacao, busca }, hoje), [movimentos, tipo, situacao, busca, hoje]);
  const grupos = useMemo(() => agruparPorDia(lista), [lista]);
  const totais = totaisMovimentos(lista);
  const marcadas = useMemo(() => selecionadasVisiveis(selecionadas, lista), [selecionadas, lista]);

  function gerarPdf() {
    if (lista.length === 0) { avisarErro('Não há movimentos para imprimir neste período.'); return; }
    const filtros: string[] = [];
    if (tipo !== 'todas') filtros.push(tipo === 'despesas' ? 'Só despesas' : 'Só receitas');
    if (situacao !== 'tudo') filtros.push(`Situação: ${ROTULO_SITUACAO[situacao]}`);
    if (busca.trim()) filtros.push(`Busca: "${busca.trim()}"`);
    imprimirMovimentos({ loja: nomeLoja ?? '', periodo: `${MESES_NOME[mes].toLowerCase()} de ${ano}`, filtros, movimentos: lista, hoje });
  }

  function alternarSelecionar() { setSelecionando(v => !v); setSelecionadas(new Set()); setAberto(null); }

  async function abrirPagamento(movs: Movimento[]) {
    try {
      const contas = await api.get<{ id: string; nome: string; ativa: boolean }[]>('/api/financeiro/contas');
      setPagamento({ movs, contas });
    } catch { avisarErro('Não consegui carregar as contas.'); }
  }
  // A fatura do cartão se paga direto daqui (mesma janela da aba Cartões); as demais contas abrem os detalhes.
  async function abrirFatura(m: Movimento) {
    try {
      const [contas, cartoes] = await Promise.all([
        api.get<{ id: string; nome: string; ativa: boolean }[]>('/api/financeiro/contas'),
        api.get<{ id: string; contaBancariaId?: string | null }[]>('/api/financeiro/cartoes'),
      ]);
      setFaturaAPagar({ m, contas: contas.filter(c => c.ativa), contaInicial: cartoes.find(c => c.id === m.cartaoId)?.contaBancariaId ?? '' });
    } catch { avisarErro('Não consegui abrir o pagamento da fatura.'); }
  }
  const abrir = (m: Movimento) => { if (ehFaturaPagavel(m)) void abrirFatura(m); else setAberto(m); };
  // "Dar baixa": a fatura e a despesa abrem direto o pagamento; o resto (receita, venda a prazo) abre os detalhes.
  const darBaixa = (m: Movimento) => { if (ehFaturaPagavel(m)) void abrirFatura(m); else if (podeSelecionar(m)) void abrirPagamento([m]); else setAberto(m); };

  async function pagarFatura(corpo: Record<string, unknown>, modo: ModoPagamento) {
    if (!faturaAPagar) return;
    const { m } = faturaAPagar;
    const { ano, mes } = referenciaDaFatura(m);
    setPagandoFatura(true);
    try {
      await api.post(`/api/financeiro/cartoes/${m.cartaoId}/fatura/pagamento?ano=${ano}&mes=${mes}`, corpo);
      sucesso(OK_FATURA[modo]);
      setFaturaAPagar(null);
      setVersao(v => v + 1);
    } catch (e) { avisarErro((e as Error).message || 'Não foi possível pagar a fatura.'); }
    finally { setPagandoFatura(false); }
  }
  const doMes = totaisMovimentos(movimentos);

  return (
    <div className="fn-movs">
      <div className="fn-previsto" aria-label="Previsto do mês">
        <span>Entradas <strong className="fn-verde"><NumeroAnimado valor={doMes.entradas} /></strong></span>
        <span>Saídas <strong className="fn-verm"><NumeroAnimado valor={doMes.saidas} /></strong></span>
      </div>

      <div className="fn-barra">
        <div className="fn-abas" role="tablist" aria-label="Tipo de movimento">
          {ABAS.map(a => (
            <button key={a.key} type="button" role="tab" aria-selected={tipo === a.key}
              className={`fn-aba fn-aba-${a.key}${tipo === a.key ? ' on' : ''}`} onClick={() => { setTipo(a.key); onTipo?.(a.key); }}>{a.label}</button>
          ))}
        </div>
        <div className="fn-filtros">
          <div className="fn-pilula-box">
            <button type="button" className="fn-pilula" aria-haspopup="listbox" aria-expanded={menuAberto} onClick={() => setMenuAberto(v => !v)}>
              {ROTULO_SITUACAO[situacao]} <ChevronDown size={14} />
            </button>
            {menuAberto && (
              <ul className="fn-menu" role="listbox" aria-label="Situação">
                {(Object.keys(ROTULO_SITUACAO) as FiltroSituacaoMov[]).map(s => (
                  <li key={s} role="option" aria-selected={s === situacao}>
                    <button type="button" onClick={() => { setSituacao(s); setMenuAberto(false); }}>
                      {ROTULO_SITUACAO[s]} {s === situacao && <Check size={14} />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="fn-filtros-botoes">
            <button type="button" className={`fn-topo-botao${calendario ? ' on' : ''}`} aria-label={calendario ? 'Ver em lista' : 'Ver no calendário'} aria-pressed={calendario}
              onClick={() => { setCalendario(v => !v); setSelecionando(false); setSelecionadas(new Set()); }}>{calendario ? <List size={16} /> : <CalendarDays size={16} />}</button>
            <button type="button" className="fn-topo-botao" aria-label="Gerar PDF" onClick={gerarPdf}><FileText size={16} /></button>
            {!calendario && (
              <button type="button" className={`fn-topo-botao${selecionando ? ' on' : ''}`} aria-label="Selecionar contas para pagar" aria-pressed={selecionando}
                onClick={alternarSelecionar}><CheckSquare size={16} /></button>
            )}
            <button type="button" className={`fn-topo-botao${buscaAberta || busca ? ' on' : ''}`} aria-label="Buscar" aria-pressed={buscaAberta}
              onClick={() => setBuscaAberta(v => !v)}><Search size={16} /></button>
          </div>
        </div>
        {(buscaAberta || busca) && (
          <input type="search" className="fn-busca" placeholder="Buscar por descrição, categoria ou observação" aria-label="Buscar nos movimentos"
            value={busca} onChange={e => setBusca(e.target.value)} />
        )}
        <div className="fn-resumo-lista">
          <span>{lista.length} {lista.length === 1 ? 'movimento' : 'movimentos'}</span>
          <span>Entradas <b className="fn-verde"><NumeroAnimado valor={totais.entradas} /></b> · Saídas <b className="fn-verm"><NumeroAnimado valor={totais.saidas} /></b></span>
        </div>
      </div>

      {carregando && movimentos.length > 0 && (
        <div className="fn-atualizando" role="status"><div className="layout-spinner" /> Atualizando…</div>
      )}
      {carregando && movimentos.length === 0 ? (
        <div className="fn-carregando"><div className="layout-spinner" /></div>
      ) : erro ? (
        <p className="fn-aviso-erro" role="alert">Não consegui carregar os movimentos deste mês.</p>
      ) : calendario ? (
        <CalendarioMovimentos ano={ano} mes={mes} movimentos={lista} hoje={hoje} apoio={apoio} onAbrir={abrir} />
      ) : grupos.length === 0 ? (
        <p className="fn-vazio">Nenhum movimento {busca || situacao !== 'tudo' || tipo !== 'todas' ? 'com esses filtros' : 'neste mês'}.</p>
      ) : (
        grupos.map(g => (
          <section key={g.data} className="fn-dia" aria-label={rotuloDia(g.data)}>
            <div className="fn-dia-cab"><span>{rotuloDia(g.data)}</span><span>{fmtSinal(g.saldo)}</span></div>
            {g.itens.map(m => (
              <LinhaArrastavel key={m.id} acao={!selecionando && ehEditavel(m) ? { rotulo: 'Excluir', onAcionar: () => setExcluindo(m) } : null}>
                <ItemMovimentoNovo m={m} hoje={hoje} apoio={apoio} apagada={selecionando && !podeSelecionar(m)}
                  ariaPressed={selecionando && podeSelecionar(m) ? selecionadas.has(m.id) : undefined}
                  marca={selecionando && podeSelecionar(m) ? (selecionadas.has(m.id) ? <CheckSquare size={20} className="fn-marca on" /> : <Square size={20} className="fn-marca" />) : undefined}
                  onDarBaixa={selecionando ? undefined : () => darBaixa(m)}
                  onClick={() => { if (!selecionando) abrir(m); else if (podeSelecionar(m)) setSelecionadas(sel => alternarSelecao(sel, m.id)); }} />
              </LinhaArrastavel>
            ))}
          </section>
        ))
      )}
      {selecionando && (
        <div className="fn-barra-lote" role="region" aria-label="Pagar várias contas">
          <div className="fn-barra-lote-texto">
            <strong>{marcadas.length === 0 ? 'Toque nas contas' : `${marcadas.length} ${marcadas.length === 1 ? 'conta' : 'contas'}`}</strong>
            <span>{marcadas.length === 0 ? 'para pagar de uma vez' : fmt(totalDasSelecionadas(marcadas))}</span>
          </div>
          <button type="button" className="btn-secondary" onClick={() => setSelecionadas(idsSelecionaveis(lista))}>Todas</button>
          <button type="button" className="btn-primary" disabled={marcadas.length === 0} onClick={() => void abrirPagamento(marcadas)}>Pagar</button>
          <button type="button" className="btn-ghost" onClick={alternarSelecionar}>Cancelar</button>
        </div>
      )}
      {aberto && (
        <AcoesMovimentoSheet movimento={aberto} onFechar={() => setAberto(null)} onMudou={() => { setAberto(null); setVersao(v => v + 1); }}
          onPagarComAjustes={m => { setAberto(null); void abrirPagamento([m]); }} />
      )}
      {excluindo && (
        <AcoesMovimentoSheet movimento={excluindo} passoInicial="excluir" onFechar={() => setExcluindo(null)} onMudou={() => { setExcluindo(null); setVersao(v => v + 1); }} />
      )}
      {faturaAPagar && (
        <PagarFaturaSheet restante={faturaAPagar.m.valor} subtitulo={subtituloDoPagamento(faturaAPagar.m.cartaoNome ?? 'Cartão', faturaAPagar.m.data, hoje)}
          contaInicial={faturaAPagar.contaInicial} contas={faturaAPagar.contas} salvando={pagandoFatura}
          onConfirmar={(corpo, modo) => void pagarFatura(corpo, modo)} onFechar={() => setFaturaAPagar(null)} />
      )}
      {pagamento && (
        <PagarLoteModal itens={pagamento.movs.map(paraItemDoLote)} contas={pagamento.contas} permitirCartao={pagamento.movs.length > 1 || pagamento.movs[0].modo === 'avulsa'}
          onEditado={() => setVersao(v => v + 1)} onClose={() => setPagamento(null)}
          onConcluido={msg => { setPagamento(null); setSelecionando(false); setSelecionadas(new Set()); setVersao(v => v + 1); sucesso(msg); }} />
      )}
    </div>
  );
}
