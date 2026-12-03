import { useEffect, useRef, useState } from 'react';
import { useFiltrando } from '../../hooks/useFiltrando';
import { useNavigate } from 'react-router-dom';
import { LayoutDashboard, ArrowDownCircle, ArrowUpCircle, CreditCard, Wallet, Menu, X, LogOut, HelpCircle, Settings, Plus, Check, Trash2, ChevronLeft, ChevronRight, BarChart3, TrendingUp, TrendingDown, RotateCcw, Loader2, Bell, Printer, ListChecks } from 'lucide-react';
import { PagarLoteModal, rotuloForma } from './PagarLoteModal';
import { ParcelasModal } from './ParcelasModal';
import { ParcelarSaldoModal } from './ParcelarSaldoModal';
import { PrimeirosPassosFinanceiro } from './PrimeirosPassosFinanceiro';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { setMobileShellOverride } from '../../utils/mobileShellOverride';
import { usePullToRefresh } from '../../components/layout/Layout';
import { BandeiraBadge, SeletorBandeira } from '../../utils/bandeiras';
import { BankBadge, SeletorBanco } from '../../utils/bancos';
import { InputMoeda } from '../../components/InputMoeda';
import { AutocompleteInput } from '../../components/AutocompleteInput';
import { useToast } from '../../context/ToastContext';
import { useApp } from '../../context/AppContext';
import { imprimirLista } from '../../utils/imprimirLista';
import { ComparativoCategorias } from './ComparativoCategorias';
import { DetalheCategoriaModal } from './DetalheCategoriaModal';
import { PlanejamentoCard } from '../../components/PlanejamentoCard';
import { DetalheFatura, FaturaAninhada, faturaComPagamento, faturasSemLinha, agruparComFaturas, BarraCartoes, filtrarOrdenarCartoes, faturaFoiPaga, FaturaMes, OrdemCartoes } from './FaturasDoMes';
import { contemTexto, normalizarTexto, rotuloMesAno, erroCategoria } from '../../utils/texto';
import { SkeletonLista, EstadoVazio } from '../../components/Skeleton';
import './FinanceiroMobile.css';

const MESES_ABREV = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
function fmt(n: number) { return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
// Tipo do lançamento: avulsa | parcelada | fixa | cartao (compra/fatura no cartão) | plano (mensalidade)
type FiltroTipo = 'todos' | 'avulsa' | 'parcelada' | 'fixa' | 'cartao' | 'plano';
function passaTipo(l: { modo?: string | null; origem?: string | null }, tipo: FiltroTipo) {
  if (tipo === 'todos') return true;
  const origem = l.origem ?? '';
  if (tipo === 'cartao') return origem.startsWith('cartao');
  if (tipo === 'plano') return origem === 'plano';
  return !origem.startsWith('cartao') && origem !== 'plano' && l.modo === tipo;
}
// Fatura do cartão já quitada (paga ou financiada): some da lista e vira linha verde no card de totais
const faturaPagaCompleta = (f: FaturaMes) => f.status === 'pago' || f.status === 'financiada';

interface Conta { id: string; nome: string; saldoInicial: number; saldoAtual: number; ativa: boolean; banco?: string | null; limite: number; }
interface ResumoTipo { totalPago: number; qtdPago: number; totalPendente: number; qtdPendente: number; totalVencido: number; qtdVencido: number; }
interface Alerta { id: string; descricao: string; tipo: string; valor: number; vencimento: string; origem: string; }
interface LinhaPagar {
  id: string; descricao: string; observacao?: string | null;
  categoriaNome: string | null; categoriaId: string | null; contaBancariaId: string | null;
  modo: string; valor: number; vencimento: string; status: string; pagoEm: string | null; formaPagamento?: string | null;
  numeroParcela: number | null; totalParcelas: number | null;
  origem: string; cartaoId: string | null; cartaoNome: string | null;
}
interface LinhaReceber {
  id: string; descricao: string; observacao?: string | null;
  categoriaNome: string | null; categoriaId: string | null; contaBancariaId: string | null;
  modo: string; valor: number; vencimento: string; status: string; pagoEm: string | null;
  numeroParcela: number | null; totalParcelas: number | null;
  origem: string; // avulso | plano
}
interface Categoria { id: string; nome: string; tipo: string; icone: string | null; }
interface Cartao { id: string; nome: string; limite: number; diaFechamento: number; diaVencimento: number; contaBancariaId: string; ativo: boolean; taxaJurosMensal: number; bandeira?: string | null; }
interface ItemFaturaDetalhe { id: string; descricao: string; valor: number; dataCompra: string; categoriaNome: string | null; categoriaId: string | null; modo: string; observacao: string | null; numeroParcela: number | null; totalParcelas: number | null; ehJurosRotativo?: boolean; }
interface AntecipadoItem { id: string; valor: number; data: string; contaBancariaId: string; observacao: string | null; }
interface ItemCategoriaBalanco { nome: string; icone: string; valor: number; valorCartao?: number; valorAvulso?: number; }
interface Balanco { receitas: ItemCategoriaBalanco[]; despesas: ItemCategoriaBalanco[]; despesasDesmembradas?: ItemCategoriaBalanco[]; totalReceitas: number; totalDespesas: number; saldo: number; }

const CORES_BALANCO = ['#8b5cf6', '#f59e0b', '#ef4444', '#10b981', '#3b82f6', '#ec4899', '#f97316', '#06b6d4'];
const ICONES_CATEGORIA = ['🏷️','💵','💰','🤑','$','🏠','💧','💡','📶','📦','👤','🧾','💳','🛒','📁','🍽️','🚗','🎓','🏥','🎮'
    ,'✈️','🐾','🎁','📱','💊','⛽','🧹','🎬','📈','📉','🔧','🛠️','🎉','👶','💇','🐶'
    ,'🏢','🏭','🏦','📚','🖥️','🖨️','☎️','🚚','🧴','🪑','🛋️','🧯','🩺','💼','🎨','🧵','✂️','🔌','🔋','🚿'
    ,'🧼','🍔','☕','🍺','🍷','🎵','🎤','⚽','🏋️','🧘','🩹','🧠','⚖️','🌐','🔒','🧊','🧻','🪒','🚪','🌳'];

function corParaCategoria(nome: string) {
  let hash = 0;
  for (let i = 0; i < nome.length; i++) hash = nome.charCodeAt(i) + ((hash << 5) - hash);
  return CORES_BALANCO[Math.abs(hash) % CORES_BALANCO.length];
}

function ehVencido(l: { status: string; vencimento: string }) {
  if (!l.vencimento) return false;
  return l.status === 'pendente' && new Date(l.vencimento) < new Date(new Date().toDateString());
}
function agruparPorData<T extends { vencimento: string }>(lista: T[]) {
  const grupos: Record<string, T[]> = {};
  lista.forEach(l => {
    const chave = l.vencimento ? l.vencimento.slice(0, 10) : 'sem-data';
    if (!grupos[chave]) grupos[chave] = [];
    grupos[chave].push(l);
  });
  return Object.entries(grupos).sort(([a], [b]) => a.localeCompare(b));
}
function iconeCategoria(categorias: { nome: string; icone: string | null }[], nome: string | null) {
  if (!nome) return null;
  return categorias.find(c => c.nome === nome)?.icone ?? null;
}

const ABAS = [
  { key: 'visao', label: 'Visão geral', Icon: LayoutDashboard },
  { key: 'pagar', label: 'A Pagar', Icon: ArrowDownCircle },
  { key: 'receber', label: 'A Receber', Icon: ArrowUpCircle },
  { key: 'cartoes', label: 'Cartões', Icon: CreditCard },
  { key: 'contas', label: 'Contas', Icon: Wallet },
] as const;

export function FinanceiroMobile() {
  const navigate = useNavigate();
  const { usuario, logout } = useAuth();
  const { sucesso, erro } = useToast();
  const { nomeLoja } = useApp();
  const [menuAberto, setMenuAberto] = useState(false);
  const { pull, recarregando, setRef } = usePullToRefresh(() => {
    window.dispatchEvent(new Event('pullToRefresh'));
  });
  const [tela, setTela] = useState<'visao' | 'pagar' | 'receber' | 'cartoes' | 'contas'>('visao');
  const [linhasPagar, setLinhasPagar] = useState<LinhaPagar[]>([]);
  const [carregandoPagar, setCarregandoPagar] = useState(true);
  const [categoriasPagar, setCategoriasPagar] = useState<Categoria[]>([]);
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'pendente' | 'vencido' | 'pago'>('todos');
  const [contaFiltro, setContaFiltro] = useState('todas'); // id da conta bancária (banco), em Pagar e Receber
  const [catFiltro, setCatFiltro] = useState('todas');
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>('todos');
  const [filtroTipoReceber, setFiltroTipoReceber] = useState<FiltroTipo>('todos');
  const [buscaPagar, setBuscaPagar] = useState('');
  const [paginaLista, setPaginaLista] = useState(1);
  const listaPagarRef = useRef<HTMLParagraphElement>(null);
  function irParaPaginaPagar(pagina: number) {
    setPaginaLista(pagina);
    listaPagarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const [mesBalanco, setMesBalanco] = useState(new Date().getMonth());
  const [anoBalanco, setAnoBalanco] = useState(new Date().getFullYear());
  const [detalheCat, setDetalheCat] = useState<{ nome: string; mes: number; ano: number } | null>(null);
  const [abaBalanco, setAbaBalanco] = useState<'categoria' | 'desmembrado' | 'conta'>('categoria');
  const [balanco, setBalanco] = useState<Balanco | null>(null);
  const [carregandoBalanco, setCarregandoBalanco] = useState(true);

  const [mesPagar, setMesPagar] = useState(new Date().getMonth());
  const [anoPagar, setAnoPagar] = useState(new Date().getFullYear());
  const [periodoTipo, setPeriodoTipo] = useState<'mes' | 'personalizado'>('mes');
  const [periodoDe, setPeriodoDe] = useState(new Date().toISOString().slice(0, 10));
  const [periodoAte, setPeriodoAte] = useState(new Date().toISOString().slice(0, 10));
  const itensPorPagina = 20;
  const [processandoPagamento, setProcessandoPagamento] = useState<string | null>(null);
  // Pagar várias contas de uma vez
  const [selecionando, setSelecionando] = useState(false);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [modalLote, setModalLote] = useState(false);
  // "Pagar" de uma conta só: abre o mesmo modal do lote (conta/cartão + data) com um item
  const [itemPagar, setItemPagar] = useState<LinhaPagar | null>(null);
  // Gerenciar parcelas de um lançamento parcelado (empréstimo etc.)
  const [modalParcelas, setModalParcelas] = useState<{ id: string; titulo: string; origem: 'pagar' | 'receber' } | null>(null);
  const [parcelasAlteradas, setParcelasAlteradas] = useState(false);
  const elegivelLote = (l: LinhaPagar) => l.origem === 'avulso' && l.status === 'pendente';
  const itensLote = linhasPagar.filter(l => selecionados.has(l.id) && elegivelLote(l));
  const totalLote = itensLote.reduce((t, l) => t + l.valor, 0);
  function alternarSelecionado(id: string) {
    setSelecionados(atual => { const novo = new Set(atual); if (novo.has(id)) novo.delete(id); else novo.add(id); return novo; });
  }
  function sairDaSelecao() { setSelecionando(false); setSelecionados(new Set()); }
  const [confirmExcluir, setConfirmExcluir] = useState<LinhaPagar | null>(null);
  const [excluindoLinha, setExcluindoLinha] = useState(false);
  const [editandoLancamento, setEditandoLancamento] = useState<LinhaPagar | null>(null);
  const [formEdit, setFormEdit] = useState({ contaBancariaId: '', categoriaId: '', categoriaTexto: '', descricao: '', valor: '', vencimento: '', observacao: '' });
  const [salvandoEdit, setSalvandoEdit] = useState(false);
  const [escopoSalvando, setEscopoSalvando] = useState<'unica' | 'futuras' | 'todas' | null>(null);

  const [linhasReceber, setLinhasReceber] = useState<LinhaReceber[]>([]);
  const [carregandoReceber, setCarregandoReceber] = useState(true);
  const [categoriasReceber, setCategoriasReceber] = useState<Categoria[]>([]);
  const [filtroStatusReceber, setFiltroStatusReceber] = useState<'todos' | 'pendente' | 'pago'>('todos');
  const [catFiltroReceber, setCatFiltroReceber] = useState('todas');
  const [buscaReceber, setBuscaReceber] = useState('');
  const filtrandoPagar = useFiltrando([filtroStatus, catFiltro, buscaPagar, filtroTipo, contaFiltro]);
  const filtrandoReceber = useFiltrando([filtroStatusReceber, catFiltroReceber, buscaReceber, filtroTipoReceber, contaFiltro]);
  const [paginaListaReceber, setPaginaListaReceber] = useState(1);
  const listaReceberRef = useRef<HTMLParagraphElement>(null);
  function irParaPaginaReceber(pagina: number) {
    setPaginaListaReceber(pagina);
    listaReceberRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const [mesReceber, setMesReceber] = useState(new Date().getMonth());
  const [anoReceber, setAnoReceber] = useState(new Date().getFullYear());
  const [periodoTipoReceber, setPeriodoTipoReceber] = useState<'mes' | 'personalizado'>('mes');
  const [periodoDeReceber, setPeriodoDeReceber] = useState(new Date().toISOString().slice(0, 10));
  const [periodoAteReceber, setPeriodoAteReceber] = useState(new Date().toISOString().slice(0, 10));
  const [processandoRecebimento, setProcessandoRecebimento] = useState<string | null>(null);
  const [confirmExcluirReceber, setConfirmExcluirReceber] = useState<LinhaReceber | null>(null);
  const [excluindoReceber, setExcluindoReceber] = useState(false);
  const [editandoReceber, setEditandoReceber] = useState<LinhaReceber | null>(null);
  const [formEditReceber, setFormEditReceber] = useState({ contaBancariaId: '', categoriaId: '', categoriaTexto: '', descricao: '', valor: '', vencimento: '', observacao: '' });
  const [salvandoEditReceber, setSalvandoEditReceber] = useState(false);

  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  const seqCartoes = useRef(0);
  const [cartoesResumo, setCartoesResumo] = useState<Record<string, { usado: number; disponivel: number; qtdCompras: number; status: string }>>({});
  // Faturas de cartão do mês (pagas / parciais / parceladas) — telas de Cartões e Contas a Pagar
  const [faturasMesCartoes, setFaturasMesCartoes] = useState<FaturaMes[]>([]);
  const [faturasMesPagar, setFaturasMesPagar] = useState<FaturaMes[]>([]);
  const [faturasTick, setFaturasTick] = useState(0);
  const [faturasErro, setFaturasErro] = useState(false);
  // Resumo oficial do mês (mesmo cálculo do Resumo do ano e do Balanço) para os totais de Contas a pagar
  const [resumoPagarMes, setResumoPagarMes] = useState<any>(null);
  const [buscaCartao, setBuscaCartao] = useState('');
  const [ordemCartoes, setOrdemCartoes] = useState<OrdemCartoes>('asc');
  const [carregandoListaCartoes, setCarregandoListaCartoes] = useState(true);
  const [carregandoResumoCartoes, setCarregandoResumoCartoes] = useState(true);
  const [modalNovoCartao, setModalNovoCartao] = useState(false);
  const [formCartao, setFormCartao] = useState({ nome: '', limite: '', diaFechamento: '10', diaVencimento: '15', contaBancariaId: '', taxaJurosMensal: '', bandeira: '' });
  const [salvandoCartao, setSalvandoCartao] = useState(false);
  const [editandoCartao, setEditandoCartao] = useState<Cartao | null>(null);
  const [faturaAberta, setFaturaAberta] = useState<Cartao | null>(null);
  const [faturaDados, setFaturaDados] = useState<{
    vencimento: string; total: number; totalAntecipado?: number; restante?: number; status: string; itens: ItemFaturaDetalhe[]; antecipados?: AntecipadoItem[];
    parcelasFinanciamento?: {
      id: string; descricao: string; valor: number; vencimento: string; status: string;
      numeroParcela: number; totalParcelas: number; contaBancariaId: string; categoriaId: string | null;
      observacao: string | null; modo: string; mesOrigemFatura: number | null; anoOrigemFatura: number | null;
    }[];
  } | null>(null);
  const [carregandoFatura, setCarregandoFatura] = useState(false);
  const [faturaAno, setFaturaAno] = useState(new Date().getFullYear());
  const [faturaMes, setFaturaMes] = useState(new Date().getMonth() + 1);
  const [referenciasFatura, setReferenciasFatura] = useState<{ aberta: { ano: number; mes: number }; fechada: { ano: number; mes: number; total: number; status: string } } | null>(null);
  const [modalLancarCompra, setModalLancarCompra] = useState(false);
  const [descricoesRecentesCartao, setDescricoesRecentesCartao] = useState<string[]>([]);
  const [formCompra, setFormCompra] = useState({
    modo: 'avulsa' as 'avulsa' | 'parcelada' | 'fixa',
    descricao: '', valor: '', dataCompra: new Date().toISOString().slice(0, 10),
    categoriaId: '', categoriaTexto: '', totalParcelas: '2',
  });
  const [editandoItemCartao, setEditandoItemCartao] = useState<ItemFaturaDetalhe | null>(null);
  const [formEditItemCartao, setFormEditItemCartao] = useState({ descricao: '', valor: '', dataCompra: '', categoriaId: '', categoriaTexto: '' });
  const [confirmExcluirItemCartao, setConfirmExcluirItemCartao] = useState<ItemFaturaDetalhe | null>(null);
  const [parcelandoSaldo, setParcelandoSaldo] = useState<ItemFaturaDetalhe | null>(null);
  const [modalPagarFatura, setModalPagarFatura] = useState(false);
  const [formPagFatura, setFormPagFatura] = useState({
    modo: 'total' as 'total' | 'parcial' | 'parcelado', valorPago: '', totalParcelas: '3',
    valorEntrada: '', contaBancariaId: '', dataPagamento: new Date().toISOString().slice(0, 10),
    primeiraParcela: '',
  });
  const [modalAntecipado, setModalAntecipado] = useState(false);
  const [formAntecipado, setFormAntecipado] = useState({ valor: '', data: new Date().toISOString().slice(0, 10), contaBancariaId: '', observacao: '' });
  const [confirmExcluirAntecipado, setConfirmExcluirAntecipado] = useState<AntecipadoItem | null>(null);
  const [mostrarFormConta, setMostrarFormConta] = useState(false);
  const [editandoConta, setEditandoConta] = useState<Conta | null>(null);
  const [formConta, setFormConta] = useState({ nome: '', saldoInicial: '', banco: '', limite: '' });
  const [salvandoConta, setSalvandoConta] = useState(false);
  const [modalAjuste, setModalAjuste] = useState<Conta | null>(null);
  const [formAjuste, setFormAjuste] = useState({ tipo: 'entrada' as 'entrada' | 'saida' | 'ajuste', valor: '', novoSaldo: '', observacao: '' });
  const [modalTransferencia, setModalTransferencia] = useState(false);
  const [formTransf, setFormTransf] = useState({ contaOrigemId: '', contaDestinoId: '', valor: '', registrar: true, observacao: '' });
  const [modalNovoLanc, setModalNovoLanc] = useState<'pagar' | 'receber' | null>(null);
  const [descricoesRecentesLanc, setDescricoesRecentesLanc] = useState<string[]>([]);
  const [salvandoNovoLanc, setSalvandoNovoLanc] = useState(false);
  const [formNovoLanc, setFormNovoLanc] = useState({
    modo: 'avulsa' as 'avulsa' | 'parcelada' | 'fixa',
    contaBancariaId: '', categoriaId: '', categoriaTexto: '', descricao: '', valor: '', observacao: '',
    vencimento: new Date().toISOString().slice(0, 10),
    totalParcelas: '2', diaVencimento: '10',
    tipoParcelamento: 'quantidade' as 'quantidade' | 'dataFim',
    dataFim: new Date().toISOString().slice(0, 10),
    jaPago: false, dataInicio: new Date().toISOString().slice(0, 10), avisar: true,
  });
  useEffect(() => {
    setMobileShellOverride(true);
    return () => setMobileShellOverride(false);
  }, []);

  useEffect(() => {
    function aoReceberPullToRefresh() {
      if (tela === 'visao') {
        setCarregandoContas(true);
        Promise.all([
          api.get<Conta[]>('/api/financeiro/contas').then(setContas).catch(() => {}),
          api.get<any>(`/api/financeiro/resumo-mensal?ano=${anoRef}&mes=${new Date().getMonth() + 1}`).then(setResumo).catch(() => {}),
        ]).finally(() => setCarregandoContas(false));

        setCarregandoResumoAnual(true);
        api.get<any[]>(`/api/financeiro/resumo-anual?ano=${anoRef}`).then(setResumoAnual).catch(() => {}).finally(() => setCarregandoResumoAnual(false));

        setCarregandoAlertas(true);
        api.get<Alerta[]>('/api/financeiro/alertas-vencimento?dias=7').then(setAlertas).catch(() => {}).finally(() => setCarregandoAlertas(false));

        setCarregandoBalanco(true);
        api.get<Balanco>(`/api/financeiro/balanco-por-categoria?ano=${anoBalanco}&mes=${mesBalanco + 1}`)
          .then(setBalanco).catch(() => setBalanco(null)).finally(() => setCarregandoBalanco(false));
      } else if (tela === 'pagar') {
        recarregarPagar();
      } else if (tela === 'receber') {
        recarregarReceber();
      } else if (tela === 'cartoes') {
        carregarCartoes();
        if (faturaAberta) carregarFatura(faturaAberta.id, faturaAno, faturaMes);
      } else if (tela === 'contas') {
        recarregarContas();
      }
    }
    window.addEventListener('pullToRefresh', aoReceberPullToRefresh);
    return () => window.removeEventListener('pullToRefresh', aoReceberPullToRefresh);
  }, [tela, anoBalanco, mesBalanco, faturaAberta, faturaAno, faturaMes]);

  function periodoQueryPagar() {
    if (periodoTipo === 'personalizado') return `de=${periodoDe}&ate=${periodoAte}`;
    return `ano=${anoPagar}&mes=${mesPagar + 1}`;
  }

  function recarregarPagar() {
    setFaturasTick(t => t + 1);
    setCarregandoPagar(true);
    return api.get<LinhaPagar[]>(`/api/financeiro/pagar-unificado?${periodoQueryPagar()}&modo=agrupado`)
      .then(setLinhasPagar).catch(() => {}).finally(() => setCarregandoPagar(false));
  }

  useEffect(() => {
    if (tela === 'cartoes') {
      const agora = new Date();
      api.get<FaturaMes[]>(`/api/financeiro/faturas-do-mes?ano=${agora.getFullYear()}&mes=${agora.getMonth() + 1}`)
        .then(r => { setFaturasMesCartoes(r); setFaturasErro(false); })
        .catch(() => setFaturasErro(true));
    } else if (tela === 'pagar') {
      if (periodoTipo !== 'mes') { setFaturasMesPagar([]); setResumoPagarMes(null); return; }
      api.get<FaturaMes[]>(`/api/financeiro/faturas-do-mes?ano=${anoPagar}&mes=${mesPagar + 1}`)
        .then(setFaturasMesPagar).catch(() => {});
      api.get<any>(`/api/financeiro/resumo-mensal?ano=${anoPagar}&mes=${mesPagar + 1}`)
        .then(setResumoPagarMes).catch(() => setResumoPagarMes(null));
    }
  }, [tela, mesPagar, anoPagar, periodoTipo, faturasTick]);

  // ── Impressão (PDF) da lista atual, com período e filtros da tela ──
  function periodoTexto(tipo: 'mes' | 'personalizado', mes: number, ano: number, de: string, ate: string) {
    const dataBr = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR');
    return tipo === 'mes' ? `${MESES[mes]} de ${ano}` : `${dataBr(de)} a ${dataBr(ate)}`;
  }

  // Conta (banco) da linha: a própria conta do lançamento; nas linhas de cartão, a conta do cartão
  function passaConta(l: { contaBancariaId?: string | null; cartaoId?: string | null }) {
    if (contaFiltro === 'todas') return true;
    const contaId = l.contaBancariaId ?? cartoes.find(c => c.id === l.cartaoId)?.contaBancariaId ?? null;
    return contaId === contaFiltro;
  }

  function imprimirPagarMobile() {
    const lista = linhasPagar.filter(l => {
      const catOk = catFiltro === 'todas' || l.categoriaNome === catFiltro;
      const tipoOk = passaTipo(l, filtroTipo);
      const statusReal = ehVencido(l) ? 'vencido' : l.status;
      const statusOk = filtroStatus === 'todos' || statusReal === filtroStatus;
      const buscaOk = contemTexto(l.descricao, buscaPagar);
      return catOk && tipoOk && statusOk && buscaOk && passaConta(l);
    });
    if (lista.length === 0) { erro('Não há lançamentos para imprimir neste período.'); return; }

    const filtros: string[] = [];
    if (filtroTipo !== 'todos') filtros.push(`Tipo: ${filtroTipo}`);
    if (catFiltro !== 'todas') filtros.push(`Categoria: ${catFiltro}`);
    if (filtroStatus !== 'todos') filtros.push(`Status: ${filtroStatus}`);
    if (contaFiltro !== 'todas') filtros.push(`Conta: ${contas.find(c => c.id === contaFiltro)?.nome ?? ''}`);
    if (buscaPagar.trim()) filtros.push(`Busca: "${buscaPagar.trim()}"`);

    imprimirLista({
      tipo: 'pagar',
      loja: nomeLoja ?? '',
      periodo: periodoTexto(periodoTipo, mesPagar, anoPagar, periodoDe, periodoAte),
      filtros,
      linhas: lista.map(l => ({
        descricao: l.descricao + (l.numeroParcela && l.totalParcelas ? ` (${l.numeroParcela}/${l.totalParcelas})` : ''),
        categoria: l.categoriaNome,
        conta: l.cartaoNome ?? contas.find(c => c.id === l.contaBancariaId)?.nome ?? null,
        vencimento: l.vencimento,
        valor: l.valor,
        status: l.status,
      })),
    });
  }

  function imprimirReceberMobile() {
    const lista = linhasReceber.filter(l => {
      const catOk = catFiltroReceber === 'todas'
        ? true
        : catFiltroReceber === '__plano__'
        ? l.origem === 'plano'
        : l.origem === 'avulso' && l.categoriaNome === catFiltroReceber;
      const statusOk = filtroStatusReceber === 'todos' || l.status === filtroStatusReceber;
      const tipoOk = passaTipo(l, filtroTipoReceber);
      const buscaOk = contemTexto(l.descricao, buscaReceber);
      return catOk && tipoOk && statusOk && buscaOk && passaConta(l);
    });
    if (lista.length === 0) { erro('Não há lançamentos para imprimir neste período.'); return; }

    const filtros: string[] = [];
    if (catFiltroReceber !== 'todas') filtros.push(`Categoria: ${catFiltroReceber === '__plano__' ? 'Mensalidades (Planos)' : catFiltroReceber}`);
    if (filtroTipoReceber !== 'todos') filtros.push(`Tipo: ${filtroTipoReceber}`);
    if (filtroStatusReceber !== 'todos') filtros.push(`Status: ${filtroStatusReceber}`);
    if (contaFiltro !== 'todas') filtros.push(`Conta: ${contas.find(c => c.id === contaFiltro)?.nome ?? ''}`);
    if (buscaReceber.trim()) filtros.push(`Busca: "${buscaReceber.trim()}"`);

    imprimirLista({
      tipo: 'receber',
      loja: nomeLoja ?? '',
      periodo: periodoTexto(periodoTipoReceber, mesReceber, anoReceber, periodoDeReceber, periodoAteReceber),
      filtros,
      linhas: lista.map(l => ({
        descricao: l.descricao + (l.numeroParcela && l.totalParcelas ? ` (${l.numeroParcela}/${l.totalParcelas})` : ''),
        categoria: l.categoriaNome,
        conta: contas.find(c => c.id === l.contaBancariaId)?.nome ?? null,
        vencimento: l.vencimento,
        valor: l.valor,
        status: l.status,
      })),
    });
  }

  function navMesPagar(delta: number) {
    let nm = mesPagar + delta, na = anoPagar;
    if (nm < 0) { nm = 11; na--; }
    if (nm > 11) { nm = 0; na++; }
    setMesPagar(nm); setAnoPagar(na);
  }

  function periodoQueryReceber() {
    if (periodoTipoReceber === 'personalizado') {
      return { de: new Date(periodoDeReceber).toISOString(), ate: new Date(periodoAteReceber).toISOString() };
    }
    return { de: new Date(anoReceber, mesReceber, 1).toISOString(), ate: new Date(anoReceber, mesReceber + 1, 0).toISOString() };
  }

  function recarregarReceber() {
    setCarregandoReceber(true);
    const { de, ate } = periodoQueryReceber();
    return api.get<LinhaReceber[]>(`/api/financeiro/receber-unificado?de=${de}&ate=${ate}`)
      .then(setLinhasReceber).catch(() => {}).finally(() => setCarregandoReceber(false));
  }

  function navMesReceber(delta: number) {
    let nm = mesReceber + delta, na = anoReceber;
    if (nm < 0) { nm = 11; na--; }
    if (nm > 11) { nm = 0; na++; }
    setMesReceber(nm); setAnoReceber(na);
  }

  useEffect(() => {
    if (tela !== 'receber') return;
    recarregarReceber();
    api.get<Categoria[]>('/api/financeiro/categorias').then(cats => setCategoriasReceber(cats.filter(c => c.tipo === 'receber' || c.tipo === 'ambos'))).catch(() => {});
  }, [tela, mesReceber, anoReceber, periodoTipoReceber, periodoDeReceber, periodoAteReceber]);

  useEffect(() => { setPaginaListaReceber(1); }, [tela, filtroStatusReceber, catFiltroReceber, filtroTipoReceber, contaFiltro, buscaReceber, mesReceber, anoReceber, periodoTipoReceber, periodoDeReceber, periodoAteReceber]);

  async function marcarRecebimentoLocal(l: LinhaReceber, pago: boolean) {
    setProcessandoRecebimento(l.id);
    try {
      await api.post(`/api/financeiro/lancamentos/${l.id}/pagamento`, { pago });
      await recarregarReceber();
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setProcessandoRecebimento(null);
    }
  }

  function abrirEditarReceber(l: LinhaReceber) {
    setEditandoReceber(l);
    setFormEditReceber({
      contaBancariaId: l.contaBancariaId ?? '',
      categoriaId: l.categoriaId ?? '',
      categoriaTexto: l.categoriaNome ?? '',
      descricao: l.descricao,
      valor: String(l.valor),
      vencimento: l.vencimento ? l.vencimento.slice(0, 10) : '',
      observacao: l.observacao ?? '',
    });
  }

  async function salvarEdicaoReceber(modo: 'unica' | 'futuras' | 'todas') {
    setEscopoSalvando(modo);
    if (!editandoReceber) return;
    setSalvandoEditReceber(true);
    try {
      await api.put(`/api/financeiro/lancamentos/${editandoReceber.id}?modo=${modo}`, {
        descricao: formEditReceber.descricao.trim(),
        categoriaId: formEditReceber.categoriaId || null,
        contaBancariaId: formEditReceber.contaBancariaId,
        valor: parseFloat(formEditReceber.valor),
        vencimento: formEditReceber.vencimento,
        observacao: formEditReceber.observacao || null,
      });
      await recarregarReceber();
      setEditandoReceber(null);
    } catch (e) {
      erro((e as Error).message);
    } finally { setEscopoSalvando(null); setSalvandoEditReceber(false); }
  }

  async function excluirReceber(modo: 'unica' | 'todas' = 'unica') {
    if (!confirmExcluirReceber) return;
    setExcluindoReceber(true);
    try {
      await api.delete(`/api/financeiro/lancamentos/${confirmExcluirReceber.id}?modo=${modo}`);
      await recarregarReceber();
      setConfirmExcluirReceber(null);
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setExcluindoReceber(false);
    }
  }

  function carregarCartoes() {
    setFaturasTick(t => t + 1);
    setCarregandoListaCartoes(true);
    setCarregandoResumoCartoes(true);
    // Só a resposta da chamada MAIS RECENTE vale: uma chamada antiga e lenta (ex.: a de quando a tela abriu)
    // não pode chegar depois e sobrescrever o saldo já atualizado com a compra recém lançada
    const seq = ++seqCartoes.current;
    api.get<Cartao[]>('/api/financeiro/cartoes').then(l => { if (seq === seqCartoes.current) setCartoes(l); }).catch(() => {}).finally(() => { if (seq === seqCartoes.current) setCarregandoListaCartoes(false); });
    api.get<any[]>('/api/financeiro/cartoes-resumo').then(lista => {
      if (seq !== seqCartoes.current) return;
      const mapa: Record<string, any> = {};
      lista.forEach(c => { mapa[c.id] = { usado: c.usado, disponivel: c.disponivel, qtdCompras: c.qtdCompras, status: c.status }; });
      setCartoesResumo(mapa);
    }).catch(() => {}).finally(() => { if (seq === seqCartoes.current) setCarregandoResumoCartoes(false); });
  }

  // Fechar a fatura sempre atualiza o saldo dos cartões (qualquer compra/pagamento feito lá dentro)
  function fecharFatura() {
    setFaturaAberta(null);
    carregarCartoes();
  }

  useEffect(() => {
    if (tela !== 'cartoes') return;
    carregarCartoes();
    if (categoriasPagar.length === 0) {
      api.get<Categoria[]>('/api/financeiro/categorias').then(cats => setCategoriasPagar(cats.filter(c => c.tipo === 'pagar' || c.tipo === 'ambos'))).catch(() => {});
    }
  }, [tela]);

  function abrirEditarCartao(c: Cartao) {
    setEditandoCartao(c);
    setFormCartao({
      nome: c.nome, limite: String(c.limite),
      diaFechamento: String(c.diaFechamento), diaVencimento: String(c.diaVencimento),
      contaBancariaId: c.contaBancariaId, taxaJurosMensal: String(c.taxaJurosMensal ?? 0),
      bandeira: c.bandeira ?? '',
    });
    setModalNovoCartao(true);
  }

  async function salvarNovoCartao() {
    if (!formCartao.nome.trim() || !formCartao.contaBancariaId) return;
    setSalvandoCartao(true);
    try {
      const payload = {
        nome: formCartao.nome.trim(),
        limite: parseFloat(formCartao.limite) || 0,
        diaFechamento: parseInt(formCartao.diaFechamento) || 10,
        diaVencimento: parseInt(formCartao.diaVencimento) || 15,
        contaBancariaId: formCartao.contaBancariaId,
        taxaJurosMensal: parseFloat(formCartao.taxaJurosMensal) || 0,
        bandeira: formCartao.bandeira || null,
      };
      if (editandoCartao) await api.put(`/api/financeiro/cartoes/${editandoCartao.id}`, payload);
      else await api.post('/api/financeiro/cartoes', payload);
      setModalNovoCartao(false);
      setEditandoCartao(null);
      setFormCartao({ nome: '', limite: '', diaFechamento: '10', diaVencimento: '15', contaBancariaId: '', taxaJurosMensal: '', bandeira: '' });
      carregarCartoes();
    } catch (e) {
      erro((e as Error).message);
    } finally { setSalvandoCartao(false); }
  }

  async function carregarFatura(cartaoId: string, ano: number, mes: number) {
    setFaturaDados(null);
    setCarregandoFatura(true);
    try {
      const res = await api.get<any>(`/api/financeiro/cartoes/${cartaoId}/fatura?ano=${ano}&mes=${mes}`);
      setFaturaDados(res);
    } catch {
      setFaturaDados({ vencimento: '', total: 0, status: 'pendente', itens: [] });
    } finally {
      setCarregandoFatura(false);
    }
  }

  function abrirFatura(c: Cartao) {
    const agora = new Date();
    const ano = agora.getFullYear();
    const mes = agora.getMonth() + 1;
    setFaturaAberta(c);
    setFaturaAno(ano);
    setFaturaMes(mes);
    carregarFatura(c.id, ano, mes);
    api.get<any>(`/api/financeiro/cartoes/${c.id}/faturas-referencia`).then(setReferenciasFatura).catch(() => {});
  }

  function navFaturaMes(delta: number) {
    if (!faturaAberta) return;
    let novoMes = faturaMes + delta, novoAno = faturaAno;
    if (novoMes < 1) { novoMes = 12; novoAno--; }
    if (novoMes > 12) { novoMes = 1; novoAno++; }
    setFaturaMes(novoMes);
    setFaturaAno(novoAno);
    carregarFatura(faturaAberta.id, novoAno, novoMes);
  }

  function irParaReferenciaFatura(tipo: 'aberta' | 'fechada') {
    if (!faturaAberta || !referenciasFatura) return;
    const ref = referenciasFatura[tipo];
    setFaturaAno(ref.ano);
    setFaturaMes(ref.mes);
    carregarFatura(faturaAberta.id, ref.ano, ref.mes);
  }

  async function pagarFaturaSimples(pago: boolean) {
    if (!faturaAberta) return;
    try {
      await api.post(`/api/financeiro/cartoes/${faturaAberta.id}/fatura/pagamento?ano=${faturaAno}&mes=${faturaMes}`, { modo: pago ? 'total' : 'desfazer' });
      carregarFatura(faturaAberta.id, faturaAno, faturaMes);
      carregarCartoes();
    } catch {}
  }

  // Marca uma parcela de financiamento ESPECÍFICA como paga, sem mexer no resto da
  // fatura do mês — útil quando só uma parcela foi quitada à parte (negociação, etc.).
  async function marcarParcelaFinanciamentoPaga(id: string) {
    try {
      // absorvidaSemConta=true: não deve reduzir saldo de conta, já que o valor foi
      // resolvido por fora (negociação, etc.), não saiu de nenhuma conta rastreada aqui.
      await api.post(`/api/financeiro/lancamentos/${id}/pagamento`, { pago: true, absorvidaSemConta: true });
      if (faturaAberta) carregarFatura(faturaAberta.id, faturaAno, faturaMes);
      carregarCartoes();
      sucesso('Parcela marcada como quitada (sem afetar saldo de conta).');
    } catch (e) {
      erro((e as Error).message);
    }
  }

  // Reverte a marcação acima — volta a parcela pra pendente. Saldo se corrige sozinho.
  async function desfazerParcelaFinanciamento(id: string) {
    try {
      await api.post(`/api/financeiro/lancamentos/${id}/pagamento`, { pago: false });
      if (faturaAberta) carregarFatura(faturaAberta.id, faturaAno, faturaMes);
      carregarCartoes();
      sucesso('Parcela voltou para pendente.');
    } catch (e) {
      erro((e as Error).message);
    }
  }

  function abrirLancarCompra() {
    setFormCompra({ modo: 'avulsa', descricao: '', valor: '', dataCompra: new Date().toISOString().slice(0, 10), categoriaId: '', categoriaTexto: '', totalParcelas: '2' });
    setModalLancarCompra(true);
    api.get<string[]>('/api/financeiro/cartoes/lancamentos/descricoes').then(setDescricoesRecentesCartao).catch(() => {});
  }

  async function lancarCompra() {
    if (!faturaAberta) return;
    if (!formCompra.descricao.trim() || !formCompra.valor) return;
    const erroCat = erroCategoria(formCompra.categoriaId, formCompra.categoriaTexto);
    if (erroCat) { erro(erroCat); return; }
    try {
      if (formCompra.modo === 'avulsa') {
        await api.post(`/api/financeiro/cartoes/${faturaAberta.id}/lancamentos`, {
          descricao: formCompra.descricao.trim(), valor: parseFloat(formCompra.valor),
          dataCompra: formCompra.dataCompra, categoriaId: formCompra.categoriaId || null,
        });
      } else if (formCompra.modo === 'parcelada') {
        await api.post(`/api/financeiro/cartoes/${faturaAberta.id}/lancamentos/parcelado`, {
          descricao: formCompra.descricao.trim(), valorParcela: parseFloat(formCompra.valor),
          totalParcelas: parseInt(formCompra.totalParcelas) || 2,
          dataCompra: formCompra.dataCompra, categoriaId: formCompra.categoriaId || null,
        });
      } else {
        const diaEscolhido = formCompra.dataCompra ? parseInt(formCompra.dataCompra.split('-')[2]) : 1;
        await api.post(`/api/financeiro/cartoes/${faturaAberta.id}/fixos`, {
          descricao: formCompra.descricao.trim(), valor: parseFloat(formCompra.valor),
          categoriaId: formCompra.categoriaId || null, diaCompra: diaEscolhido,
        });
      }
      setModalLancarCompra(false);
      carregarFatura(faturaAberta.id, faturaAno, faturaMes);
      carregarCartoes();
    } catch (e) {
      erro((e as Error).message);
    }
  }

  function abrirEditarItemCartao(item: ItemFaturaDetalhe) {
    setEditandoItemCartao(item);
    setFormEditItemCartao({
      descricao: item.descricao.replace(/\s\(\d+\/\d+\)$/, ''),
      valor: String(item.valor),
      dataCompra: item.dataCompra.slice(0, 10),
      categoriaId: item.categoriaId ?? '',
      categoriaTexto: item.categoriaNome ?? '',
    });
  }

  async function salvarEdicaoItemCartao(modo: 'unica' | 'todas') {
    if (!editandoItemCartao || !faturaAberta) return;
    const erroCat = erroCategoria(formEditItemCartao.categoriaId, formEditItemCartao.categoriaTexto);
    if (erroCat) { erro(erroCat); return; }
    try {
      await api.put(`/api/financeiro/cartoes/lancamentos/${editandoItemCartao.id}?modo=${modo}`, {
        descricao: formEditItemCartao.descricao.trim(),
        valor: parseFloat(formEditItemCartao.valor),
        dataCompra: formEditItemCartao.dataCompra,
        categoriaId: formEditItemCartao.categoriaId || null,
      });
      setEditandoItemCartao(null);
      carregarFatura(faturaAberta.id, faturaAno, faturaMes);
    } catch (e) {
      erro((e as Error).message);
    }
  }

  async function excluirItemCartao(modo: 'unica' | 'todas') {
    if (!confirmExcluirItemCartao || !faturaAberta) return;
    try {
      await api.delete(`/api/financeiro/cartoes/lancamentos/${confirmExcluirItemCartao.id}?modo=${modo}`);
      setConfirmExcluirItemCartao(null);
      carregarFatura(faturaAberta.id, faturaAno, faturaMes);
      carregarCartoes();
    } catch (e) {
      erro((e as Error).message);
    }
  }

  async function pagarFaturaModal(modo: string, extra?: any) {
    if (!faturaAberta) return;
    try {
      await api.post(`/api/financeiro/cartoes/${faturaAberta.id}/fatura/pagamento?ano=${faturaAno}&mes=${faturaMes}`, { modo, ...extra });
      carregarFatura(faturaAberta.id, faturaAno, faturaMes);
      carregarCartoes();
      setModalPagarFatura(false);
      sucesso('Fatura atualizada!');
    } catch (e) {
      erro((e as Error).message);
    }
  }

  function abrirNovoAntecipado() {
    setFormAntecipado({ valor: '', data: new Date().toISOString().slice(0, 10), contaBancariaId: faturaAberta?.contaBancariaId ?? '', observacao: '' });
    setModalAntecipado(true);
  }

  async function lancarAntecipado() {
    if (!faturaAberta) return;
    if (!formAntecipado.valor || parseFloat(formAntecipado.valor) <= 0 || !formAntecipado.contaBancariaId) return;
    try {
      await api.post(`/api/financeiro/cartoes/${faturaAberta.id}/fatura/antecipado?ano=${faturaAno}&mes=${faturaMes}`, {
        valor: parseFloat(formAntecipado.valor), data: formAntecipado.data,
        contaBancariaId: formAntecipado.contaBancariaId, observacao: formAntecipado.observacao || null,
      });
      setModalAntecipado(false);
      carregarFatura(faturaAberta.id, faturaAno, faturaMes);
      carregarCartoes();
      sucesso('Pagamento antecipado registrado!');
    } catch (e) {
      erro((e as Error).message);
    }
  }

  async function excluirAntecipado() {
    if (!confirmExcluirAntecipado || !faturaAberta) return;
    try {
      await api.delete(`/api/financeiro/cartoes/fatura/antecipado/${confirmExcluirAntecipado.id}`);
      setConfirmExcluirAntecipado(null);
      carregarFatura(faturaAberta.id, faturaAno, faturaMes);
      carregarCartoes();
    } catch (e) {
      erro((e as Error).message);
    }
  }

  function recarregarContas() {
    return api.get<Conta[]>('/api/financeiro/contas').then(setContas).catch(() => {});
  }

  function abrirNovaConta() {
    setEditandoConta(null);
    setFormConta({ nome: '', saldoInicial: '', banco: '', limite: '' });
    setMostrarFormConta(true);
  }

  function abrirEditarConta(c: Conta) {
    setEditandoConta(c);
    setFormConta({ nome: c.nome, saldoInicial: String(c.saldoInicial), banco: c.banco ?? '', limite: String(c.limite ?? '') });
    setMostrarFormConta(true);
  }

  async function salvarConta() {
    if (!formConta.nome.trim()) return;
    setSalvandoConta(true);
    try {
      const payload = { nome: formConta.nome.trim(), saldoInicial: parseFloat(formConta.saldoInicial) || 0, banco: formConta.banco || null, limite: parseFloat(formConta.limite) || 0 };
      if (editandoConta) await api.put(`/api/financeiro/contas/${editandoConta.id}`, payload);
      else await api.post('/api/financeiro/contas', payload);
      setMostrarFormConta(false);
      setEditandoConta(null);
      recarregarContas();
    } catch (e) {
      erro((e as Error).message);
    } finally { setSalvandoConta(false); }
  }

  async function alternarConta(c: Conta) {
    try {
      await api.patch(`/api/financeiro/contas/${c.id}/ativo`, {});
      recarregarContas();
    } catch (e) {
      erro((e as Error).message);
    }
  }

  function abrirAjuste(c: Conta) {
    setModalAjuste(c);
    setFormAjuste({ tipo: 'entrada', valor: '', novoSaldo: String(c.saldoAtual), observacao: '' });
  }

  async function salvarAjuste() {
    if (!modalAjuste) return;
    try {
      await api.post(`/api/financeiro/contas/${modalAjuste.id}/ajuste`, {
        tipo: formAjuste.tipo,
        valor: formAjuste.tipo !== 'ajuste' ? parseFloat(formAjuste.valor) || 0 : null,
        novoSaldo: parseFloat(formAjuste.novoSaldo) || 0,
        observacao: formAjuste.observacao || null,
      });
      setModalAjuste(null);
      recarregarContas();
      sucesso('Saldo ajustado!');
    } catch (e) {
      erro((e as Error).message);
    }
  }

  async function salvarTransferencia() {
    if (!formTransf.contaOrigemId || !formTransf.contaDestinoId || formTransf.contaOrigemId === formTransf.contaDestinoId) return;
    if (!formTransf.valor || parseFloat(formTransf.valor) <= 0) return;
    try {
      await api.post('/api/financeiro/contas/transferencia', {
        contaOrigemId: formTransf.contaOrigemId,
        contaDestinoId: formTransf.contaDestinoId,
        valor: parseFloat(formTransf.valor),
        registrar: formTransf.registrar,
        observacao: formTransf.observacao || null,
      });
      setModalTransferencia(false);
      setFormTransf({ contaOrigemId: '', contaDestinoId: '', valor: '', registrar: true, observacao: '' });
      recarregarContas();
      sucesso('Transferência realizada!');
    } catch (e) {
      erro((e as Error).message);
    }
  }

  function abrirNovoLancamento(aba: 'pagar' | 'receber') {
    setFormNovoLanc({
      modo: 'avulsa', contaBancariaId: contas[0]?.id ?? '', categoriaId: '', categoriaTexto: '', descricao: '', valor: '', observacao: '',
      vencimento: new Date().toISOString().slice(0, 10), totalParcelas: '2', diaVencimento: '10',
      tipoParcelamento: 'quantidade', dataFim: new Date().toISOString().slice(0, 10),
      jaPago: false, dataInicio: new Date().toISOString().slice(0, 10), avisar: true,
    });
    setModalNovoLanc(aba);
    api.get<string[]>(`/api/financeiro/lancamentos/descricoes?tipo=${aba}`).then(setDescricoesRecentesLanc).catch(() => {});
  }

  async function salvarNovoLancamento() {
    if (!modalNovoLanc) return;
    if (!formNovoLanc.contaBancariaId || !formNovoLanc.descricao.trim() || !formNovoLanc.valor) return;
    if (modalNovoLanc === 'pagar') {
      const e = erroCategoria(formNovoLanc.categoriaId, formNovoLanc.categoriaTexto);
      if (e) { erro(e); return; }
    }
    setSalvandoNovoLanc(true);
    try {
      if (formNovoLanc.modo === 'avulsa') {
        await api.post('/api/financeiro/lancamentos/avulso', {
          contaBancariaId: formNovoLanc.contaBancariaId, tipo: modalNovoLanc,
          descricao: formNovoLanc.descricao.trim(), categoriaId: formNovoLanc.categoriaId || null,
          observacao: formNovoLanc.observacao || null, valor: parseFloat(formNovoLanc.valor), vencimento: formNovoLanc.vencimento,
          jaPago: formNovoLanc.jaPago, avisar: formNovoLanc.avisar,
        });
      } else if (formNovoLanc.modo === 'parcelada') {
        await api.post('/api/financeiro/lancamentos/parcelado', {
          contaBancariaId: formNovoLanc.contaBancariaId, tipo: modalNovoLanc,
          descricao: formNovoLanc.descricao.trim(), categoriaId: formNovoLanc.categoriaId || null,
          observacao: formNovoLanc.observacao || null, valorParcela: parseFloat(formNovoLanc.valor),
          totalParcelas: formNovoLanc.tipoParcelamento === 'quantidade' ? (parseInt(formNovoLanc.totalParcelas) || 2) : null,
          dataFim: formNovoLanc.tipoParcelamento === 'dataFim' ? formNovoLanc.dataFim : null,
          primeiroVencimento: formNovoLanc.vencimento, jaPago: formNovoLanc.jaPago, avisar: formNovoLanc.avisar,
        });
      } else {
        await api.post('/api/financeiro/fixos', {
          contaBancariaId: formNovoLanc.contaBancariaId, tipo: modalNovoLanc,
          descricao: formNovoLanc.descricao.trim(), categoriaId: formNovoLanc.categoriaId || null,
          observacao: formNovoLanc.observacao || null, valor: parseFloat(formNovoLanc.valor),
          diaVencimento: parseInt(formNovoLanc.diaVencimento) || 10, jaPago: formNovoLanc.jaPago,
          dataInicio: formNovoLanc.dataInicio || null, avisar: formNovoLanc.avisar,
        });
      }
      const abaFechada = modalNovoLanc;
      await Promise.all([abaFechada === 'pagar' ? recarregarPagar() : recarregarReceber(), recarregarContas()]);
      setModalNovoLanc(null);
      sucesso('Lançamento criado!');
    } catch (e) {
      erro((e as Error).message);
    } finally { setSalvandoNovoLanc(false); }
  }

  useEffect(() => {
    if (tela !== 'pagar') return;
    recarregarPagar();
    api.get<Categoria[]>('/api/financeiro/categorias').then(cats => setCategoriasPagar(cats.filter(c => c.tipo === 'pagar' || c.tipo === 'ambos'))).catch(() => {});
  }, [tela, mesPagar, anoPagar, periodoTipo, periodoDe, periodoAte]);

  useEffect(() => { setPaginaLista(1); }, [tela, filtroStatus, catFiltro, filtroTipo, contaFiltro, buscaPagar, mesPagar, anoPagar, periodoTipo, periodoDe, periodoAte]);

  async function marcarPagamentoLocal(l: LinhaPagar, pago: boolean) {
    const ehCartao = l.origem === 'cartao_fatura' || l.origem === 'cartao_item' || l.origem === 'cartao_fatura_financiada';
    setProcessandoPagamento(l.id);
    try {
      if (ehCartao && l.cartaoId) {
        const agora = new Date();
        await api.post(`/api/financeiro/cartoes/${l.cartaoId}/fatura/pagamento?ano=${agora.getFullYear()}&mes=${agora.getMonth() + 1}`, { modo: pago ? 'total' : 'desfazer' });
      } else {
        await api.post(`/api/financeiro/lancamentos/${l.id}/pagamento`, { pago });
      }
      await recarregarPagar();
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setProcessandoPagamento(null);
    }
  }

  function abrirEditar(l: LinhaPagar) {
    setEditandoLancamento(l);
    setFormEdit({
      contaBancariaId: l.contaBancariaId ?? '',
      categoriaId: l.categoriaId ?? '',
      categoriaTexto: l.categoriaNome ?? '',
      descricao: l.descricao,
      valor: String(l.valor),
      vencimento: l.vencimento ? l.vencimento.slice(0, 10) : '',
      observacao: l.observacao ?? '',
    });
  }

  async function salvarEdicao(modo: 'unica' | 'futuras' | 'todas') {
    setEscopoSalvando(modo);
    if (!editandoLancamento) return;
    const erroCat = erroCategoria(formEdit.categoriaId, formEdit.categoriaTexto);
    if (erroCat) { erro(erroCat); return; }
    setSalvandoEdit(true);
    try {
      await api.put(`/api/financeiro/lancamentos/${editandoLancamento.id}?modo=${modo}`, {
        descricao: formEdit.descricao.trim(),
        categoriaId: formEdit.categoriaId || null,
        contaBancariaId: formEdit.contaBancariaId,
        valor: parseFloat(formEdit.valor),
        vencimento: formEdit.vencimento,
        observacao: formEdit.observacao || null,
      });
      await recarregarPagar();
      setEditandoLancamento(null);
    } catch (e) {
      erro((e as Error).message);
    } finally { setEscopoSalvando(null); setSalvandoEdit(false); }
  }

  async function excluirLinha(modo: 'unica' | 'todas' = 'unica') {
    if (!confirmExcluir) return;
    setExcluindoLinha(true);
    try {
      await api.delete(`/api/financeiro/lancamentos/${confirmExcluir.id}?modo=${modo}`);
      await recarregarPagar();
      setConfirmExcluir(null);
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setExcluindoLinha(false);
    }
  }

  const [contas, setContas] = useState<Conta[]>([]);
  const [carregandoContas, setCarregandoContas] = useState(true);

  // O filtro por conta precisa da lista de contas e dos cartões (a conta de cada cartão) ao abrir Pagar ou Receber
  useEffect(() => {
    if (tela !== 'pagar' && tela !== 'receber') return;
    if (contas.length === 0) api.get<Conta[]>('/api/financeiro/contas').then(setContas).catch(() => {});
    if (cartoes.length === 0) api.get<Cartao[]>('/api/financeiro/cartoes').then(setCartoes).catch(() => {});
  }, [tela]);
  const [carregandoResumoAnual, setCarregandoResumoAnual] = useState(true);
  const [carregandoAlertas, setCarregandoAlertas] = useState(true);
  const [resumo, setResumo] = useState<{ pagar: ResumoTipo; receber: ResumoTipo } | null>(null);
  const [resumoAnual, setResumoAnual] = useState<{ mes: number; pagar: number; receber: number; saldo: number; pagarPago?: number; pagarAberto?: number }[]>([]);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [mostrarMesAMes, setMostrarMesAMes] = useState(false);
  const anoRef = new Date().getFullYear();

  const [modalCategorias, setModalCategorias] = useState(false);
  const [categoriasTodas, setCategoriasTodas] = useState<Categoria[]>([]);
  const [carregandoCategoriasTodas, setCarregandoCategoriasTodas] = useState(true);
  const [filtroCatModal, setFiltroCatModal] = useState<'todas' | 'pagar' | 'receber' | 'ambos'>('todas');
  const [mostrarFormCategoria, setMostrarFormCategoria] = useState(false);
  const [editandoCategoria, setEditandoCategoria] = useState<Categoria | null>(null);
  const [formCat, setFormCat] = useState({ nome: '', tipo: 'ambos', icone: '🏷️' });

  useEffect(() => {
    setCarregandoContas(true);
    Promise.all([
      api.get<Conta[]>('/api/financeiro/contas').then(setContas).catch(() => {}),
      api.get<any>(`/api/financeiro/resumo-mensal?ano=${anoRef}&mes=${new Date().getMonth() + 1}`).then(setResumo).catch(() => {}),
    ]).finally(() => setCarregandoContas(false));
  }, []);

  useEffect(() => {
    setCarregandoResumoAnual(true);
    api.get<any[]>(`/api/financeiro/resumo-anual?ano=${anoRef}`).then(setResumoAnual).catch(() => {}).finally(() => setCarregandoResumoAnual(false));
  }, []);

  useEffect(() => {
    setCarregandoAlertas(true);
    api.get<Alerta[]>('/api/financeiro/alertas-vencimento?dias=7').then(setAlertas).catch(() => {}).finally(() => setCarregandoAlertas(false));
  }, []);

  useEffect(() => {
    setCarregandoBalanco(true);
    api.get<Balanco>(`/api/financeiro/balanco-por-categoria?ano=${anoBalanco}&mes=${mesBalanco + 1}`)
      .then(setBalanco).catch(() => setBalanco(null)).finally(() => setCarregandoBalanco(false));
  }, [anoBalanco, mesBalanco]);

  function navMesBalanco(delta: number) {
    let nm = mesBalanco + delta, na = anoBalanco;
    if (nm < 0) { nm = 11; na--; }
    if (nm > 11) { nm = 0; na++; }
    setMesBalanco(nm); setAnoBalanco(na);
  }

  function carregarCategoriasTodas() {
    setCarregandoCategoriasTodas(true);
    api.get<Categoria[]>('/api/financeiro/categorias').then(setCategoriasTodas).catch(() => {}).finally(() => setCarregandoCategoriasTodas(false));
  }

  function abrirModalCategorias() {
    setModalCategorias(true);
    carregarCategoriasTodas();
  }

  function recarregarTodasListasCategoria() {
    carregarCategoriasTodas();
    if (tela === 'pagar' || categoriasPagar.length > 0) api.get<Categoria[]>('/api/financeiro/categorias').then(cats => setCategoriasPagar(cats.filter(c => c.tipo === 'pagar' || c.tipo === 'ambos'))).catch(() => {});
    if (tela === 'receber' || categoriasReceber.length > 0) api.get<Categoria[]>('/api/financeiro/categorias').then(cats => setCategoriasReceber(cats.filter(c => c.tipo === 'receber' || c.tipo === 'ambos'))).catch(() => {});
  }

  async function salvarCategoria() {
    if (!formCat.nome.trim()) return;
    try {
      await api.post('/api/financeiro/categorias', { nome: formCat.nome.trim(), tipo: formCat.tipo, icone: formCat.icone });
      setFormCat({ nome: '', tipo: 'ambos', icone: '🏷️' });
      setMostrarFormCategoria(false);
      recarregarTodasListasCategoria();
    } catch (e) {
      erro((e as Error).message);
    }
  }

  function abrirEditarCategoria(c: Categoria) {
    setEditandoCategoria(c);
    setFormCat({ nome: c.nome, tipo: c.tipo, icone: c.icone ?? '🏷️' });
    setMostrarFormCategoria(true);
  }

  async function salvarEdicaoCategoria() {
    if (!editandoCategoria || !formCat.nome.trim()) return;
    try {
      await api.put(`/api/financeiro/categorias/${editandoCategoria.id}`, { nome: formCat.nome.trim(), tipo: formCat.tipo, icone: formCat.icone });
      setEditandoCategoria(null);
      setFormCat({ nome: '', tipo: 'ambos', icone: '🏷️' });
      setMostrarFormCategoria(false);
      recarregarTodasListasCategoria();
    } catch (e) {
      erro((e as Error).message);
    }
  }

  async function excluirCategoria(c: Categoria) {
    try {
      await api.delete(`/api/financeiro/categorias/${c.id}`);
      recarregarTodasListasCategoria();
    } catch (e) {
      erro((e as Error).message);
    }
  }

  async function seedCategoriasPadrao() {
    try {
      await api.post('/api/financeiro/categorias/seed-padrao', {});
      recarregarTodasListasCategoria();
    } catch (e) {
      erro((e as Error).message);
    }
  }

  const saldoTotal = contas.filter(c => c.ativa).reduce((s, c) => s + c.saldoAtual, 0);
  const pagarAberto = (resumo?.pagar.totalPendente ?? 0) + (resumo?.pagar.totalVencido ?? 0);
  const receberAberto = (resumo?.receber.totalPendente ?? 0) + (resumo?.receber.totalVencido ?? 0);
  const vencidoPagarValor = resumo?.pagar.totalVencido ?? 0;
  const vencidoPagarQtd = resumo?.pagar.qtdVencido ?? 0;
  const vencidoReceberValor = resumo?.receber.totalVencido ?? 0;
  const vencidoReceberQtd = resumo?.receber.qtdVencido ?? 0;
  const totalVencidoQtd = vencidoPagarQtd + vencidoReceberQtd;

  const anoPago = resumoAnual.reduce((s, m) => s + m.pagar, 0);
  const anoRecebido = resumoAnual.reduce((s, m) => s + m.receber, 0);
  const anoSaldo = anoRecebido - anoPago;
  const temPagoAnual = resumoAnual.some(m => m.pagarPago !== undefined);
  const anoDespesaPaga = resumoAnual.reduce((s, m) => s + (m.pagarPago ?? 0), 0);
  const anoDespesaAberta = resumoAnual.reduce((s, m) => s + (m.pagarAberto ?? 0), 0);

  const proximos = alertas.slice(0, 4);

  function irPara(destino: typeof ABAS[number]['key']) {
    setTela(destino);
  }
  return (
    <div className="fm-shell">
      <div className="fm-topbar">
        <div>
          <h1 className="fm-titulo">Financeiro</h1>
          <p className="fm-subtitulo">{new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {tela === 'visao' && (
            <button className="btn-ghost" style={{ fontSize: 12, border: '1px solid var(--border)', padding: '6px 10px' }} onClick={abrirModalCategorias}>
              Categorias
            </button>
          )}
          <button className="btn-ghost" onClick={() => setMenuAberto(true)}><Menu size={22} /></button>
        </div>
      </div>

      <div className="fm-content" ref={setRef} style={{ position: 'relative' }}>
        {tela === 'visao' && <PrimeirosPassosFinanceiro onAtualizado={() => { recarregarContas(); }} />}
        {pull > 0 && (
          <div style={{
            position: 'absolute', top: 0, left: '50%', transform: `translate(-50%, ${pull - 40}px)`,
            width: 32, height: 32, borderRadius: '50%',
            background: 'var(--bg-2)', border: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 60, boxShadow: 'var(--shadow)',
            transition: recarregando ? 'none' : 'transform 0.1s',
          }}>
            <div style={{
              width: 16, height: 16, borderRadius: '50%',
              border: '2px solid var(--border-2)', borderTopColor: 'var(--accent)',
              animation: recarregando ? 'spin 0.6s linear infinite' : 'none',
              transform: recarregando ? 'none' : `rotate(${pull * 3}deg)`,
            }} />
          </div>
        )}
      {tela === 'visao' && (
      <>
        <div className="card fm-card">
          <div className="fm-card-kicker">Saldo por conta</div>
          {carregandoContas ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 0' }}><div className="layout-spinner" style={{ width: 22, height: 22 }} /></div>
          ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
            {contas.filter(c => c.ativa).map(c => (
              <div key={c.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                  <span style={{ color: 'var(--text-2)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <BankBadge bancoId={c.banco} tamanho={16} /> {c.nome}
                  </span>
                  <strong style={{ color: c.saldoAtual > 0 ? 'var(--green)' : c.saldoAtual < 0 ? 'var(--red)' : 'var(--text-1)' }}>{fmt(c.saldoAtual)}</strong>
                </div>
                {c.limite > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginTop: 2, paddingLeft: 22 }}>
                    <span style={{ color: 'var(--text-3)' }}>Cheque especial</span>
                    <span style={{ color: 'var(--text-2)' }}>
                      {fmt(Math.max(0, c.limite - Math.abs(Math.min(0, c.saldoAtual))))} / {fmt(c.limite)}
                    </span>
                  </div>
                )}
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginTop: 4, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
              <span style={{ color: 'var(--text-3)' }}>Total</span>
              <strong style={{ color: saldoTotal > 0 ? 'var(--green)' : saldoTotal < 0 ? 'var(--red)' : 'var(--text-1)' }}>{fmt(saldoTotal)}</strong>
            </div>
          </div>
          )}
        </div>

        {carregandoContas ? (
          <div className="card fm-card" style={{ margin: '14px 0', display: 'flex', justifyContent: 'center', padding: 20 }}><div className="layout-spinner" /></div>
        ) : (
        <>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, margin: '14px 0' }}>
          <div className="card fm-card">
            <div className="fm-card-kicker">A pagar</div>
            <div className="fm-valor-destaque" style={{ color: 'var(--red)' }}>{fmt(pagarAberto)}</div>
            <div className="fm-card-meta">{resumo?.pagar.qtdPendente ?? 0} lançamento(s)</div>
          </div>
          <div className="card fm-card">
            <div className="fm-card-kicker">A receber</div>
            <div className="fm-valor-destaque" style={{ color: 'var(--green)' }}>{fmt(receberAberto)}</div>
            <div className="fm-card-meta">{resumo?.receber.qtdPendente ?? 0} lançamento(s)</div>
          </div>
        </div>

        {totalVencidoQtd > 0 && (
          <div className="card fm-card" style={{ borderColor: 'rgba(248,113,113,0.4)', marginBottom: 14 }}>
            <div className="fm-card-kicker" style={{ marginBottom: 8 }}>Vencidos</div>
            {vencidoPagarQtd > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: vencidoReceberQtd > 0 ? 6 : 0 }}>
                <span style={{ fontSize: 13, color: 'var(--text-2)' }}>A pagar ({vencidoPagarQtd})</span>
                <span className="badge badge-red">{fmt(vencidoPagarValor)}</span>
              </div>
            )}
            {vencidoReceberQtd > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-2)' }}>A receber ({vencidoReceberQtd})</span>
                <span className="badge badge-red">{fmt(vencidoReceberValor)}</span>
              </div>
            )}
          </div>
        )}
        </>
        )}

        <PlanejamentoCard compacto />

        <div className="card fm-card" style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="fm-card-kicker">Balanço mensal</div>
            <button className="fm-link-btn" onClick={() => navigate('/financeiro/balanco')}>Ver completo ›</button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, margin: '10px 0' }}>
            <button className="btn-secondary" onClick={() => navMesBalanco(-1)} style={{ padding: '4px 8px' }}><ChevronLeft size={14} /></button>
            <span style={{ fontWeight: 600, fontSize: 13, textTransform: 'capitalize' }}>{MESES[mesBalanco]} {anoBalanco}</span>
            <button className="btn-secondary" onClick={() => navMesBalanco(1)} style={{ padding: '4px 8px' }}><ChevronRight size={14} /></button>
          </div>

          <div className="cx-tipo-toggle" style={{ marginBottom: 10 }}>
            <button className={abaBalanco === 'categoria' ? 'active' : ''} onClick={() => setAbaBalanco('categoria')}>Por categoria</button>
            <button className={abaBalanco === 'desmembrado' ? 'active' : ''} onClick={() => setAbaBalanco('desmembrado')}>Com cartão aberto</button>
            <button className={abaBalanco === 'conta' ? 'active' : ''} onClick={() => setAbaBalanco('conta')}>Saldo por conta</button>
          </div>

          {abaBalanco !== 'conta' && (
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
              <ComparativoCategorias ano={anoBalanco} mes={mesBalanco + 1} desmembrar={abaBalanco === 'desmembrado'} onSelecionar={(nome, mes, ano) => setDetalheCat({ nome, mes, ano })} />
            </div>
          )}

          <div className="fm-balanco-scroll">
            {abaBalanco !== 'conta' ? (
              carregandoBalanco ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '20px 0' }}><div className="layout-spinner" style={{ width: 24, height: 24 }} /></div>
              ) : !balanco ? (
                <p style={{ fontSize: 13, color: 'var(--text-3)', textAlign: 'center', padding: '20px 0' }}>Não foi possível carregar.</p>
              ) : (
                <>
                  <div style={{ textAlign: 'center', marginBottom: 14 }}>
                    <div style={{ fontSize: 11, color: 'var(--text-3)' }}>Balanço</div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: balanco.saldo >= 0 ? 'var(--green)' : 'var(--red)', margin: '4px 0 10px' }}>
                      {balanco.saldo >= 0 ? '+' : '-'}{fmt(Math.abs(balanco.saldo))}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 24 }}>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--text-3)', display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                          <TrendingUp size={12} /> Receitas
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--green)' }}>{fmt(balanco.totalReceitas)}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--text-3)', display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                          <TrendingDown size={12} /> Despesas
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--red)' }}>{fmt(balanco.totalDespesas)}</div>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      {balanco.receitas.map(r => (
                        <div key={r.nome} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: corParaCategoria(r.nome), flexShrink: 0 }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 12, color: 'var(--text-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.nome}</div>
                            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--green)' }}>+{fmt(r.valor)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div>
                      {(abaBalanco === 'desmembrado' && balanco.despesasDesmembradas ? balanco.despesasDesmembradas : balanco.despesas).map(d => (
                        <div key={d.nome} onClick={() => setDetalheCat({ nome: d.nome, mes: mesBalanco + 1, ano: anoBalanco })} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, cursor: 'pointer' }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: corParaCategoria(d.nome), flexShrink: 0 }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 12, color: 'var(--text-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.nome}</div>
                            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--red)' }}>-{fmt(d.valor)}</div>
                            {abaBalanco === 'desmembrado' && (d.valorCartao ?? 0) > 0 && (
                              <div style={{ fontSize: 10.5, color: 'var(--text-3)' }}>💳 {fmt(d.valorCartao ?? 0)}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )
            ) : (
              contas.filter(c => c.ativa).map(c => (
                <div key={c.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}><BankBadge bancoId={c.banco} tamanho={16} /> {c.nome}</span>
                  <strong style={{ fontSize: 13, color: c.saldoAtual >= 0 ? 'var(--green)' : 'var(--red)' }}>{fmt(c.saldoAtual)}</strong>
                </div>
              ))
            )}
          </div>
        </div>

        {abaBalanco !== 'conta' && (
          <div>
            {detalheCat && <DetalheCategoriaModal ano={detalheCat.ano} mes={detalheCat.mes} categoria={detalheCat.nome} desmembrar={abaBalanco === 'desmembrado'} onClose={() => setDetalheCat(null)} />}
          </div>
        )}

        <div className="card fm-card" style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="fm-card-kicker">Resumo do ano · {anoRef}</div>
            {!carregandoResumoAnual && (
            <button className="fm-link-btn" onClick={() => setMostrarMesAMes(v => !v)}>
              {mostrarMesAMes ? 'Ocultar mês a mês' : 'Ver mês a mês'}
            </button>
            )}
          </div>
          {carregandoResumoAnual ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '20px 0' }}><div className="layout-spinner" style={{ width: 24, height: 24 }} /></div>
          ) : (
          <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 8 }}>
            <div>
              <div className="fm-label-fraco">Pago no ano</div>
              <div className="fm-valor-medio">{fmt(anoPago)}</div>
            </div>
            <div>
              <div className="fm-label-fraco">Recebido no ano</div>
              <div className="fm-valor-medio">{fmt(anoRecebido)}</div>
            </div>
          </div>
          {temPagoAnual && (
            <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)', fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-3)' }}>Despesas pagas</span>
                <strong style={{ color: 'var(--green)' }}>{fmt(anoDespesaPaga)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                <span style={{ color: 'var(--text-3)' }}>Falta pagar</span>
                <strong style={{ color: anoDespesaAberta > 0.005 ? 'var(--yellow, #d97706)' : 'var(--text-3)' }}>{fmt(anoDespesaAberta)}</strong>
              </div>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <span style={{ color: 'var(--text-3)' }}>Saldo do ano</span>
            <strong style={{ color: anoSaldo >= 0 ? 'var(--green)' : 'var(--red)' }}>{fmt(anoSaldo)}</strong>
          </div>
          {mostrarMesAMes && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
              {resumoAnual.map(m => {
                const saldo = m.receber - m.pagar;
                return (
                  <div key={m.mes}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                      <span style={{ color: 'var(--text-2)', textTransform: 'capitalize', width: 40 }}>{MESES_ABREV[m.mes - 1]}</span>
                      <span style={{ color: 'var(--green)' }}>{fmt(m.receber)}</span>
                      <span style={{ color: 'var(--text-3)' }}>−</span>
                      <span style={{ color: 'var(--red)' }}>{fmt(m.pagar)}</span>
                      <strong style={{ color: saldo >= 0 ? 'var(--green)' : 'var(--red)', minWidth: 74, textAlign: 'right' }}>
                        {saldo >= 0 ? '+' : ''}{fmt(saldo)}
                      </strong>
                    </div>
                    {temPagoAnual && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, fontSize: 11, marginTop: 1 }}>
                        <span style={{ color: 'var(--green)' }}>pago {fmt(m.pagarPago ?? 0)}</span>
                        <span style={{ color: (m.pagarAberto ?? 0) > 0.005 ? 'var(--yellow, #d97706)' : 'var(--text-3)' }}>falta {fmt(m.pagarAberto ?? 0)}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          </>
          )}
        </div>

        <h3 className="fm-secao-titulo">Próximos vencimentos</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
          {carregandoAlertas ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0' }}><div className="layout-spinner" style={{ width: 22, height: 22 }} /></div>
          ) : proximos.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-3)' }}>Nada vencendo nos próximos dias.</p>
          ) : proximos.map(p => (
            <div key={p.id} className="card fm-card-linha">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.descricao}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 2 }}>
                  {new Date(p.vencimento).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
                </div>
              </div>
              <div style={{ fontSize: 14, color: p.tipo === 'pagar' ? 'var(--red)' : 'var(--green)', whiteSpace: 'nowrap' }}>
                {fmt(p.valor)}
              </div>
            </div>
          ))}
        </div>
      </>
      )}

      {tela === 'pagar' && (
        <>
          <div style={{ height: 4, borderRadius: 4, background: 'var(--red)', opacity: 0.7, marginBottom: 14 }} />
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <button className="fm-fab-novo" style={{ background: 'var(--red-bg)', borderColor: 'var(--red)', color: 'var(--red)' }}
              onClick={() => abrirNovoLancamento('pagar')}>
              <Plus size={20} />
            </button>
          </div>
          <div className="card fm-card fm-pagar-filtro" style={{ marginBottom: 14 }}>
            <div className="cx-tipo-toggle" style={{ marginBottom: 10, display: 'flex' }}>
              <button className={periodoTipo === 'mes' ? 'active' : ''} onClick={() => setPeriodoTipo('mes')}>Mês</button>
              <button className={periodoTipo === 'personalizado' ? 'active' : ''} onClick={() => {
                setPeriodoTipo('personalizado');
                setPeriodoDe(new Date(anoPagar, mesPagar, 1).toISOString().slice(0, 10));
                setPeriodoAte(new Date(anoPagar, mesPagar + 1, 0).toISOString().slice(0, 10));
              }}>Personalizado</button>
            </div>
            {periodoTipo === 'mes' ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
                <button className="btn-secondary" onClick={() => navMesPagar(-1)} style={{ padding: '6px 10px' }}><ChevronLeft size={16} /></button>
                <span style={{ fontWeight: 600, fontSize: 15, textTransform: 'capitalize' }}>{MESES[mesPagar]} {anoPagar}</span>
                <button className="btn-secondary" onClick={() => navMesPagar(1)} style={{ padding: '6px 10px' }}><ChevronRight size={16} /></button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'stretch' }}>
                <div className="form-group">
                  <label className="form-label">De</label>
                  <input type="date" value={periodoDe} onChange={e => setPeriodoDe(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Até</label>
                  <input type="date" value={periodoAte} onChange={e => setPeriodoAte(e.target.value)} />
                </div>
              </div>
            )}
          </div>

          {carregandoPagar || filtrandoPagar ? (
            <SkeletonLista />
          ) : (() => {
            const filtradaTotais = linhasPagar.filter(l => {
              const catOk = catFiltro === 'todas' || l.categoriaNome === catFiltro;
      const tipoOk = passaTipo(l, filtroTipo);
              const statusReal = ehVencido(l) ? 'vencido' : l.status;
              const statusOk = filtroStatus === 'todos' || statusReal === filtroStatus;
              const buscaOk = contemTexto(l.descricao, buscaPagar);
              return catOk && tipoOk && statusOk && buscaOk && passaConta(l);
            });
            // Sem filtros e com o mês inteiro: usa o resumo oficial do servidor (inclui faturas já pagas ou
            // adiantadas, que não aparecem na lista) — assim bate com o Resumo do ano e o Balanço.
            const filtroAtivoPagar = contaFiltro !== 'todas' || catFiltro !== 'todas' || filtroTipo !== 'todos' || filtroStatus !== 'todos' || buscaPagar.trim() !== '';
            const resumoOficial = !filtroAtivoPagar && periodoTipo === 'mes' ? resumoPagarMes?.pagar : null;
            const totalPago = resumoOficial ? resumoOficial.totalPago : filtradaTotais.filter(l => l.status === 'pago').reduce((s, l) => s + l.valor, 0);
            const totalAberto = resumoOficial ? resumoOficial.totalPendente + resumoOficial.totalVencido : filtradaTotais.filter(l => l.status !== 'pago').reduce((s, l) => s + l.valor, 0);
            const totalMes = totalPago + totalAberto;
            const contasAberto = resumoOficial && resumoPagarMes?.detalhePagar
              ? resumoPagarMes.detalhePagar.lancamentos
              : filtradaTotais.filter(l => l.status !== 'pago' && l.origem === 'avulso').reduce((s, l) => s + l.valor, 0);
            const cartoesAberto: [string, number][] = resumoOficial && resumoPagarMes?.detalhePagar
              ? resumoPagarMes.detalhePagar.cartoes.map((c: any) => [c.nome, c.valor] as [string, number])
              : Object.entries(
              filtradaTotais
                .filter(l => l.status !== 'pago' && (l.origem === 'cartao_fatura' || l.origem === 'cartao_item' || l.origem === 'cartao_fatura_financiada'))
                .reduce((acc, l) => { const nome = l.cartaoNome ?? 'Cartão'; acc[nome] = (acc[nome] ?? 0) + l.valor; return acc; }, {} as Record<string, number>)
            );
            return (
              <div className="card fm-card" style={{ marginBottom: 14 }}>
                <div className="fm-card-kicker" style={{ textAlign: 'center' }}>Total a pagar</div>
                <div className="fm-valor-destaque" style={{ color: 'var(--red)', fontSize: 26, textAlign: 'center' }}>{fmt(totalAberto)}</div>

                {(contasAberto > 0 || cartoesAberto.length > 0) && (
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                    {contasAberto > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                        <span style={{ color: 'var(--text-3)' }}>Contas</span>
                        <span style={{ color: 'var(--text-2)' }}>{fmt(contasAberto)}</span>
                      </div>
                    )}
                    {cartoesAberto.map(([nome, valor]) => (
                      <div key={nome} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                        <span style={{ color: 'var(--text-3)' }}>💳 {nome}</span>
                        <span style={{ color: 'var(--text-2)' }}>{fmt(valor)}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-3)' }}>Pago</div>
                    <strong style={{ fontSize: 14, color: 'var(--green)' }}>{fmt(totalPago)}</strong>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-3)' }}>Total do mês</div>
                    <strong style={{ fontSize: 14 }}>{fmt(totalMes)}</strong>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="fm-pills">
            {(['todos', 'pendente', 'vencido', 'pago'] as const).map(f => (
              <button key={f} className={`fm-pill${filtroStatus === f ? ' active' : ''}`} onClick={() => setFiltroStatus(f)}>
                {f === 'todos' ? 'Todos' : f === 'pendente' ? 'Pendente' : f === 'vencido' ? 'Vencido' : 'Pago'}
              </button>
            ))}
          </div>
          {categoriasPagar.length > 0 && (
            <select value={catFiltro} onChange={e => setCatFiltro(e.target.value)} style={{ marginBottom: 14 }}>
              <option value="todas">Todas categorias</option>
              {categoriasPagar.map(c => (
                <option key={c.id} value={c.nome}>{c.icone} {c.nome}</option>
              ))}
            </select>
          )}
          {contas.length > 1 && (
            <select value={contaFiltro} onChange={e => setContaFiltro(e.target.value)} style={{ marginBottom: 14 }}>
              <option value="todas">Todas as contas</option>
              {contas.filter(c => c.ativa || c.id === contaFiltro).map(c => (
                <option key={c.id} value={c.id}>🏦 {c.nome}</option>
              ))}
            </select>
          )}
          <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value as FiltroTipo)} style={{ marginBottom: 14 }}>
            <option value="todos">Todos os tipos</option>
            <option value="avulsa">Única</option>
            <option value="fixa">Fixa (recorrente)</option>
            <option value="parcelada">Parcelada</option>
            <option value="cartao">Cartão de crédito</option>
          </select>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input placeholder="Buscar por descrição..." value={buscaPagar} onChange={e => setBuscaPagar(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
            <button className="btn-secondary" onClick={imprimirPagarMobile} title="Imprimir / salvar em PDF"
              style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, padding: '0 14px' }}>
              <Printer size={16} /> PDF
            </button>
            <button className={selecionando ? 'btn-primary' : 'btn-secondary'} onClick={() => selecionando ? sairDaSelecao() : setSelecionando(true)}
              title="Pagar várias contas de uma vez" style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, padding: '0 12px' }}>
              <ListChecks size={16} /> {selecionando ? 'Cancelar' : 'Várias'}
            </button>
          </div>

          {selecionando && (
            <div style={{ position: 'sticky', top: 6, zIndex: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap',
              background: 'var(--bg-2)', border: '1px solid var(--accent-border)', borderRadius: 10, padding: '8px 12px', marginBottom: 12, boxShadow: 'var(--shadow)' }}>
              <div style={{ fontSize: 13 }}>
                {itensLote.length === 0
                  ? 'Marque as contas que quer pagar juntas.'
                  : <><strong>{itensLote.length}</strong> selecionada(s) · <strong style={{ color: 'var(--accent)' }}>{fmt(totalLote)}</strong></>}
              </div>
              <button className="btn-primary" disabled={itensLote.length === 0} onClick={() => setModalLote(true)}>Pagar</button>
            </div>
          )}

          {carregandoPagar || filtrandoPagar ? null : (() => {
            const filtradaBase = linhasPagar.filter(l => {
              const catOk = catFiltro === 'todas' || l.categoriaNome === catFiltro;
      const tipoOk = passaTipo(l, filtroTipo);
              const statusReal = ehVencido(l) ? 'vencido' : l.status;
              const statusOk = filtroStatus === 'todos' || statusReal === filtroStatus;
              const buscaOk = contemTexto(l.descricao, buscaPagar);
              return catOk && tipoOk && statusOk && buscaOk && passaConta(l);
            });
            // Faturas já pagas não têm linha na lista: entram nela como um item (fundo cinza), na ordem da data de vencimento,
            // misturadas com as contas no débito — uma única vez, e não repetidas no fim de cada página
            const semFiltroCartao = catFiltro === 'todas' && (filtroTipo === 'todos' || filtroTipo === 'cartao') && !buscaPagar.trim() && periodoTipo === 'mes';
            const orfas = semFiltroCartao
              ? faturasSemLinha(faturasMesPagar, linhasPagar).filter(f => (filtroStatus === 'todos' || (filtroStatus === 'pago' && faturaPagaCompleta(f))) && passaConta({ cartaoId: f.cartaoId }))
              : [];
            const itensFatura = orfas.map(f => ({
              __fatura: f, id: `fat-${f.cartaoId}`, vencimento: f.vencimento, valor: f.valorPago > 0 ? f.valorPago : f.total, status: 'pago',
              origem: 'cartao_fatura_orfa', descricao: `Fatura ${f.cartaoNome}`, categoriaNome: null, modo: 'avulsa',
            })) as unknown as LinhaPagar[];
            const filtrada = [...filtradaBase, ...itensFatura].sort((a, b) => (a.vencimento ?? '').slice(0, 10).localeCompare((b.vencimento ?? '').slice(0, 10)));
            if (filtrada.length === 0) return <EstadoVazio titulo="Nada encontrado" dica="Ajuste ou limpe os filtros para ver mais lançamentos." />;
            const totalPaginas = Math.max(1, Math.ceil(filtrada.length / itensPorPagina));
            const paginaAtual = Math.min(paginaLista, totalPaginas);
            const pagina = filtrada.slice((paginaAtual - 1) * itensPorPagina, paginaAtual * itensPorPagina);
            return (
              <>
                <p ref={listaPagarRef} style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 10 }}>{filtrada.length} lançamento{filtrada.length !== 1 ? 's' : ''}</p>
                {agruparComFaturas(agruparPorData(pagina), []).map(({ dia, itens, faturas: faturasDoDia }) => (
                  <div key={dia} style={{ marginBottom: 12 }}>
                    <div className="fm-dia-header">
                      <span>{dia !== 'sem-data' ? new Date(dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) : 'Sem data'}</span>
                      {itens.length > 0 && <strong>{fmt(itens.reduce((s, i) => s + i.valor, 0))}</strong>}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {itens.map(l => {
                        if ((l as any).__fatura) {
                          return (
                            <div key={l.id} className="card fm-card-linha-completa fin-row-pago-cartao">
                              <DetalheFatura f={(l as any).__fatura as FaturaMes} />
                            </div>
                          );
                        }
                        const status = ehVencido(l) ? 'vencido' : l.status;
                        return (
                          <div key={l.id} className={`card fm-card-linha-completa${l.status === 'pago' ? ((l.origem ?? '').startsWith('cartao') ? ' fin-row-pago-cartao' : ' fin-row-pago-neutro') : ''}`}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: selecionando && elegivelLote(l) ? 10 : 0 }}>
                              {selecionando && elegivelLote(l) && (
                                <input type="checkbox" checked={selecionados.has(l.id)} onChange={() => alternarSelecionado(l.id)}
                                  style={{ width: 20, height: 20, margin: '2px 0 0', flexShrink: 0 }} aria-label={`Selecionar ${l.descricao}`} />
                              )}
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 14, color: 'var(--text-1)' }}>
                                  {l.modo === 'fixa' && <span title="Recorrente" style={{ marginRight: 4 }}>🔁</span>}
                                  {l.descricao}
                                </div>
                                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
                                  {l.categoriaNome && <span className="fm-tag-neutra">{iconeCategoria(categoriasPagar, l.categoriaNome)} {l.categoriaNome}</span>}
                                  <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{new Date(l.vencimento).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</span>
                                  {l.pagoEm && <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>· Pago em {new Date(l.pagoEm).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}{l.formaPagamento ? ` · ${rotuloForma(l.formaPagamento)}` : ''}</span>}
                                  {l.numeroParcela && <span className="fm-tag-neutra">{l.numeroParcela}/{l.totalParcelas}</span>}
                                </div>
                              </div>
                              <div style={{ fontSize: 14, color: 'var(--text-1)', whiteSpace: 'nowrap' }}>{fmt(l.valor)}</div>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                              <span className={`badge badge-${status === 'pago' ? 'neutro' : status === 'vencido' ? 'red' : 'yellow'}`} style={{ fontSize: 10 }}>
                                {status === 'pago' ? 'Pago' : status === 'vencido' ? 'Vencido' : 'Pendente'}
                              </span>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button className="btn-secondary" style={{ fontSize: 12 }} disabled={processandoPagamento === l.id} onClick={() => elegivelLote(l) ? setItemPagar(l) : marcarPagamentoLocal(l, l.status !== 'pago')}>
                                  {processandoPagamento === l.id ? <Loader2 size={13} style={{ animation: 'spin 0.7s linear infinite' }} /> : (l.status === 'pago' ? 'Desfazer' : 'Pagar')}
                                </button>
                                {l.origem === 'avulso' && (
                                  <>
                                    <button className="btn-ghost" disabled={processandoPagamento === l.id} onClick={() => abrirEditar(l)}>Editar</button>
                                    <button className="btn-ghost" style={{ color: 'var(--red)' }} disabled={processandoPagamento === l.id} onClick={() => setConfirmExcluir(l)}><Trash2 size={14} /></button>
                                  </>
                                )}
                              </div>
                            </div>
                            <FaturaAninhada f={faturaComPagamento(faturasMesPagar, l.cartaoId)} />
                          </div>
                        );
                      })}
                      {faturasDoDia.map(f => (
                        <div key={`fat-${f.cartaoId}`} className="card fm-card-linha-completa fin-row-pago-cartao">
                          <DetalheFatura f={f} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {totalPaginas > 1 && (
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, margin: '16px 0' }}>
                    <button className="btn-secondary" disabled={paginaAtual <= 1} onClick={() => irParaPaginaPagar(Math.max(1, paginaAtual - 1))} style={{ padding: '4px 10px' }}>Anterior</button>
                    <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{paginaAtual} / {totalPaginas}</span>
                    <button className="btn-secondary" disabled={paginaAtual >= totalPaginas} onClick={() => irParaPaginaPagar(Math.min(totalPaginas, paginaAtual + 1))} style={{ padding: '4px 10px' }}>Próxima</button>
                  </div>
                )}
              </>
            );
          })()}

        </>
      )}

      {tela === 'receber' && (
        <>
          <div style={{ height: 4, borderRadius: 4, background: 'var(--green)', opacity: 0.7, marginBottom: 14 }} />
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <button className="fm-fab-novo" style={{ background: 'var(--green-bg)', borderColor: 'var(--green)', color: 'var(--green)' }}
              onClick={() => abrirNovoLancamento('receber')}>
              <Plus size={20} />
            </button>
          </div>

          <div className="card fm-card" style={{ marginBottom: 14, overflow: 'visible', padding: '14px 10px' }}>
            <div className="cx-tipo-toggle" style={{ marginBottom: 10 }}>
              <button className={periodoTipoReceber === 'mes' ? 'active' : ''} onClick={() => setPeriodoTipoReceber('mes')}>Mês</button>
              <button className={periodoTipoReceber === 'personalizado' ? 'active' : ''} onClick={() => {
                setPeriodoTipoReceber('personalizado');
                setPeriodoDeReceber(new Date(anoReceber, mesReceber, 1).toISOString().slice(0, 10));
                setPeriodoAteReceber(new Date(anoReceber, mesReceber + 1, 0).toISOString().slice(0, 10));
              }}>Personalizado</button>
            </div>
            {periodoTipoReceber === 'mes' ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
                <button className="btn-secondary" onClick={() => navMesReceber(-1)} style={{ padding: '6px 10px' }}><ChevronLeft size={16} /></button>
                <span style={{ fontWeight: 600, fontSize: 15, textTransform: 'capitalize' }}>{MESES[mesReceber]} {anoReceber}</span>
                <button className="btn-secondary" onClick={() => navMesReceber(1)} style={{ padding: '6px 10px' }}><ChevronRight size={16} /></button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'stretch' }}>
                <div className="form-group">
                  <label className="form-label">De</label>
                  <input type="date" value={periodoDeReceber} onChange={e => setPeriodoDeReceber(e.target.value)} />
                </div>
                <div className="form-group">
                  <label className="form-label">Até</label>
                  <input type="date" value={periodoAteReceber} onChange={e => setPeriodoAteReceber(e.target.value)} />
                </div>
              </div>
            )}
          </div>

          {carregandoReceber || filtrandoReceber ? null : (() => {
            // O card acompanha os filtros de categoria, tipo e busca (o filtro de status não entra: o card mostra recebido e em aberto juntos)
            const baseReceber = linhasReceber.filter(l => {
              const catOk = catFiltroReceber === 'todas'
                ? true
                : catFiltroReceber === '__plano__'
                ? l.origem === 'plano'
                : l.origem === 'avulso' && l.categoriaNome === catFiltroReceber;
              return catOk && contemTexto(l.descricao, buscaReceber) && passaTipo(l, filtroTipoReceber) && passaConta(l);
            });
            const totalRecebido = baseReceber.filter(l => l.status === 'pago').reduce((s, l) => s + l.valor, 0);
            const totalAberto = baseReceber.filter(l => l.status !== 'pago').reduce((s, l) => s + l.valor, 0);
            const totalMes = totalRecebido + totalAberto;
            return (
              <div className="card fm-card" style={{ marginBottom: 14 }}>
                <div className="fm-card-kicker" style={{ textAlign: 'center' }}>Total a receber</div>
                <div className="fm-valor-destaque" style={{ color: 'var(--green)', fontSize: 26, textAlign: 'center' }}>{fmt(totalAberto)}</div>
                <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-3)' }}>Recebido</div>
                    <strong style={{ fontSize: 14, color: 'var(--green)' }}>{fmt(totalRecebido)}</strong>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-3)' }}>Total do mês</div>
                    <strong style={{ fontSize: 14 }}>{fmt(totalMes)}</strong>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="fm-pills">
            {(['todos', 'pendente', 'pago'] as const).map(f => (
              <button key={f} className={`fm-pill${filtroStatusReceber === f ? ' active' : ''}`} onClick={() => setFiltroStatusReceber(f)}>
                {f === 'todos' ? 'Todos' : f === 'pendente' ? 'Pendente' : 'Recebido'}
              </button>
            ))}
          </div>
          {categoriasReceber.length > 0 && (
            <select value={catFiltroReceber} onChange={e => setCatFiltroReceber(e.target.value)} style={{ marginBottom: 14 }}>
              <option value="todas">Todas categorias</option>
              <option value="__plano__">💳 Mensalidades (Planos)</option>
              {categoriasReceber.map(c => (
                <option key={c.id} value={c.nome}>{c.icone} {c.nome}</option>
              ))}
            </select>
          )}
          {contas.length > 1 && (
            <select value={contaFiltro} onChange={e => setContaFiltro(e.target.value)} style={{ marginBottom: 14 }}>
              <option value="todas">Todas as contas</option>
              {contas.filter(c => c.ativa || c.id === contaFiltro).map(c => (
                <option key={c.id} value={c.id}>🏦 {c.nome}</option>
              ))}
            </select>
          )}
          <select value={filtroTipoReceber} onChange={e => setFiltroTipoReceber(e.target.value as FiltroTipo)} style={{ marginBottom: 14 }}>
            <option value="todos">Todos os tipos</option>
            <option value="avulsa">Única</option>
            <option value="fixa">Fixa (recorrente)</option>
            <option value="parcelada">Parcelada</option>
            <option value="plano">Mensalidade (plano)</option>
          </select>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input placeholder="Buscar por descrição..." value={buscaReceber} onChange={e => setBuscaReceber(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
            <button className="btn-secondary" onClick={imprimirReceberMobile} title="Imprimir / salvar em PDF"
              style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, padding: '0 14px' }}>
              <Printer size={16} /> PDF
            </button>
          </div>

          {carregandoReceber || filtrandoReceber ? (
            <SkeletonLista />
          ) : (() => {
            const filtrada = linhasReceber.filter(l => {
              const catOk = catFiltroReceber === 'todas'
                ? true
                : catFiltroReceber === '__plano__'
                ? l.origem === 'plano'
                : l.origem === 'avulso' && l.categoriaNome === catFiltroReceber;
              const statusOk = filtroStatusReceber === 'todos' || l.status === filtroStatusReceber;
              const tipoOk = passaTipo(l, filtroTipoReceber);
              const buscaOk = contemTexto(l.descricao, buscaReceber);
              return catOk && tipoOk && statusOk && buscaOk && passaConta(l);
            });
            if (filtrada.length === 0) return <EstadoVazio titulo="Nada encontrado" dica="Ajuste ou limpe os filtros para ver mais lançamentos." />;
            const totalPaginas = Math.max(1, Math.ceil(filtrada.length / itensPorPagina));
            const paginaAtual = Math.min(paginaListaReceber, totalPaginas);
            const pagina = filtrada.slice((paginaAtual - 1) * itensPorPagina, paginaAtual * itensPorPagina);
            return (
              <>
                <p ref={listaReceberRef} style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 10 }}>{filtrada.length} lançamento{filtrada.length !== 1 ? 's' : ''}</p>
                {agruparPorData(pagina).map(([dia, itens]) => (
                  <div key={dia} style={{ marginBottom: 12 }}>
                    <div className="fm-dia-header" style={{ color: 'var(--green)', background: 'var(--green-bg)', borderColor: 'rgba(74,222,128,0.3)' }}>
                      <span>{dia !== 'sem-data' ? new Date(dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) : 'Sem data'}</span>
                      <strong>{fmt(itens.reduce((s, i) => s + i.valor, 0))}</strong>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {itens.map(l => {
                        const vencida = l.status === 'pendente' && new Date(l.vencimento) < new Date(new Date().toDateString());
                        return (
                          <div key={l.id} className={`card fm-card-linha-completa${l.status === 'pago' ? ' fin-row-pago' : ''}`}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 14, color: 'var(--text-1)' }}>
                                  {l.modo === 'fixa' && <span title="Recorrente" style={{ marginRight: 4 }}>🔁</span>}
                                  {l.descricao}
                                </div>
                                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
                                  {l.categoriaNome && <span className="fm-tag-neutra">{iconeCategoria(categoriasReceber, l.categoriaNome)} {l.categoriaNome}</span>}
                                  <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{new Date(l.vencimento).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</span>
                                  {l.pagoEm && <span style={{ fontSize: 11.5, color: 'var(--green)' }}>· Recebido em {new Date(l.pagoEm).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</span>}
                                  {l.numeroParcela && <span className="fm-tag-neutra">{l.numeroParcela}/{l.totalParcelas}</span>}
                                  {l.origem === 'plano' && <span className="fm-tag-neutra">Plano</span>}
                                </div>
                              </div>
                              <div style={{ fontSize: 14, color: 'var(--text-1)', whiteSpace: 'nowrap' }}>{fmt(l.valor)}</div>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                              <span className={`badge badge-${l.status === 'pago' ? 'green' : vencida ? 'red' : 'yellow'}`} style={{ fontSize: 10 }}>
                                {l.status === 'pago' ? 'Recebido' : vencida ? 'Vencido' : 'Pendente'}
                              </span>
                              <div style={{ display: 'flex', gap: 6 }}>
                                {l.origem === 'avulso' ? (
                                  <>
                                    <button className="btn-secondary" style={{ fontSize: 12 }} disabled={processandoRecebimento === l.id} onClick={() => marcarRecebimentoLocal(l, l.status !== 'pago')}>
                                      {processandoRecebimento === l.id ? <Loader2 size={13} style={{ animation: 'spin 0.7s linear infinite' }} /> : (l.status === 'pago' ? 'Desfazer' : 'Receber')}
                                    </button>
                                    <button className="btn-ghost" disabled={processandoRecebimento === l.id} onClick={() => abrirEditarReceber(l)}>Editar</button>
                                    <button className="btn-ghost" style={{ color: 'var(--red)' }} disabled={processandoRecebimento === l.id} onClick={() => setConfirmExcluirReceber(l)}><Trash2 size={14} /></button>
                                  </>
                                ) : (
                                  <button className="btn-secondary" style={{ fontSize: 12 }} onClick={() => navigate('/planos?aba=assinantes')}>Ver em Planos</button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {totalPaginas > 1 && (
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, margin: '16px 0' }}>
                    <button className="btn-secondary" disabled={paginaAtual <= 1} onClick={() => irParaPaginaReceber(Math.max(1, paginaAtual - 1))} style={{ padding: '4px 10px' }}>Anterior</button>
                    <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{paginaAtual} / {totalPaginas}</span>
                    <button className="btn-secondary" disabled={paginaAtual >= totalPaginas} onClick={() => irParaPaginaReceber(Math.min(totalPaginas, paginaAtual + 1))} style={{ padding: '4px 10px' }}>Próxima</button>
                  </div>
                )}
              </>
            );
          })()}
        </>
      )}

      {tela === 'cartoes' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-1)', margin: 0 }}>Cartões</h2>
            <button className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}
              onClick={() => { setEditandoCartao(null); setFormCartao({ nome: '', limite: '', diaFechamento: '10', diaVencimento: '15', contaBancariaId: '', taxaJurosMensal: '', bandeira: '' }); setModalNovoCartao(true); }}>
              <Plus size={14} /> Novo cartão
            </button>
          </div>

          {carregandoListaCartoes ? (
            <SkeletonLista />
          ) : cartoes.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-3)', textAlign: 'center', padding: '30px 0' }}>Nenhum cartão cadastrado.</p>
          ) : (
            <>
            <BarraCartoes busca={buscaCartao} setBusca={setBuscaCartao} ordem={ordemCartoes} setOrdem={setOrdemCartoes} />
            {filtrarOrdenarCartoes([...cartoes], faturasMesCartoes, buscaCartao, ordemCartoes).length === 0 && (
              <p style={{ fontSize: 13, color: 'var(--text-3)', textAlign: 'center', padding: '30px 0' }}>Nenhum cartão encontrado.</p>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {filtrarOrdenarCartoes([...cartoes], faturasMesCartoes, buscaCartao, ordemCartoes).map(c => {
                const r = cartoesResumo[c.id];
                const pct = r && c.limite > 0 ? Math.min(100, (r.usado / c.limite) * 100) : 0;
                return (
                  <div key={c.id} className={`card fm-card${faturaFoiPaga(faturasMesCartoes, c.id) ? ' fin-row-pago' : ''}`} style={{ borderColor: pct > 85 ? 'rgba(248,113,113,0.4)' : undefined }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-1)', minWidth: 0, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <BandeiraBadge bandeira={c.bandeira} tamanho={22} />{c.nome}
                      </span>
                      {r && r.qtdCompras > 0 && <span className="fm-tag-neutra" style={{ flexShrink: 0 }}>{r.qtdCompras} compra{r.qtdCompras > 1 ? 's' : ''}</span>}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>Fecha dia {c.diaFechamento} · Vence dia {c.diaVencimento}</div>
                    {!r && carregandoResumoCartoes && (
                      <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0' }}><div className="layout-spinner" style={{ width: 18, height: 18 }} /></div>
                    )}
                    {r && (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 10 }}>
                          <strong style={{ fontSize: 17, color: pct > 85 ? 'var(--red)' : 'var(--text-1)' }}>{fmt(r.usado)}</strong>
                          <span style={{ fontSize: 12, color: 'var(--text-3)' }}>/ {fmt(c.limite)}</span>
                        </div>
                        <div style={{ height: 6, background: 'var(--bg-3)', borderRadius: 3, marginTop: 6, overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${pct}%`, background: pct > 85 ? 'var(--red)' : pct > 60 ? 'var(--yellow, #d97706)' : 'var(--accent)', borderRadius: 3 }} />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                          <span style={{ fontSize: 11, color: 'var(--text-3)' }}>Disponível</span>
                          <strong style={{ fontSize: 13, color: r.disponivel >= 0 ? 'var(--green)' : 'var(--red)' }}>{fmt(r.disponivel)}</strong>
                        </div>
                      </>
                    )}
                    <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                      {(() => {
                        const f = faturasMesCartoes.find(x => x.cartaoId === c.id);
                        if (f) return <DetalheFatura f={f} rotulo={`Fatura de ${MESES[new Date().getMonth()]}`} />;
                        if (faturasErro) return <span style={{ fontSize: 12, color: 'var(--text-3)' }}>Não foi possível carregar a fatura do mês.</span>;
                        return <span style={{ fontSize: 12, color: 'var(--text-3)' }}>Sem fatura neste mês.</span>;
                      })()}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                      <button className="btn-secondary" style={{ fontSize: 12, flex: 1 }} onClick={() => abrirFatura(c)}>Ver fatura</button>
                      <button className="btn-ghost" style={{ fontSize: 12 }} onClick={() => abrirEditarCartao(c)}>Editar</button>
                    </div>
                  </div>
               );
              })}
            </div>
            </>
          )}

        </>
      )}

      {tela === 'contas' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-1)', margin: 0 }}>Contas</h2>
            <button className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }} onClick={abrirNovaConta}>
              <Plus size={14} /> Nova conta
            </button>
          </div>

          {carregandoContas ? (
            <SkeletonLista />
          ) : contas.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-3)', textAlign: 'center', padding: '30px 0' }}>Nenhuma conta cadastrada.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {contas.map(c => (
                <div key={c.id} className="card fm-card" style={{ opacity: c.ativa ? 1 : 0.5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600, color: 'var(--text-1)', minWidth: 0 }}>
                      <BankBadge bancoId={c.banco} tamanho={18} /> {c.nome}
                    </span>
                    <strong style={{ fontSize: 15, color: c.saldoAtual >= 0 ? 'var(--green)' : 'var(--red)' }}>{fmt(c.saldoAtual)}</strong>
                  </div>

                  {c.limite > 0 && (
                    <div style={{ marginTop: 8 }}>
                      <div style={{ height: 5, background: 'var(--bg-3)', borderRadius: 3, overflow: 'hidden' }}>
                        <div style={{
                          height: '100%', borderRadius: 3,
                          width: `${Math.min(100, (Math.abs(Math.min(0, c.saldoAtual)) / c.limite) * 100)}%`,
                          background: Math.abs(Math.min(0, c.saldoAtual)) >= c.limite ? 'var(--red)' : 'var(--yellow, #d97706)',
                        }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginTop: 4 }}>
                        <span style={{ color: 'var(--text-3)' }}>Cheque especial</span>
                        <span style={{ color: 'var(--text-2)' }}>
                          {fmt(Math.max(0, c.limite - Math.abs(Math.min(0, c.saldoAtual))))} / {fmt(c.limite)}
                        </span>
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                    <button className="btn-ghost" style={{ fontSize: 12 }} onClick={() => abrirAjuste(c)}>Ajustar</button>
                    <button className="btn-ghost" style={{ fontSize: 12 }} onClick={() => abrirEditarConta(c)}>Editar</button>
                    <button className="btn-ghost" style={{ fontSize: 12 }} onClick={() => alternarConta(c)}>{c.ativa ? 'Desativar' : 'Ativar'}</button>
                  </div>
                </div>
              ))}

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 4px', fontWeight: 600 }}>
                <span>Total</span>
                <strong style={{ color: saldoTotal >= 0 ? 'var(--green)' : 'var(--red)' }}>{fmt(saldoTotal)}</strong>
              </div>

              {contas.filter(c => c.ativa).length >= 2 && (
                <button className="btn-secondary" style={{ width: '100%' }} onClick={() => setModalTransferencia(true)}>
                  🔁 Transferir entre contas
                </button>
              )}
            </div>
          )}
        </>
      )}
      </div>

      <nav className="bottom-nav">
        {ABAS.slice(0, 2).map(({ key, label, Icon }) => (
          <button key={key} className={`bottom-nav-item${key === tela ? ' active' : ''}`} onClick={() => irPara(key)}>
            <Icon size={18} />
            <span>{label}</span>
          </button>
        ))}
        {ABAS.slice(2).map(({ key, label, Icon }) => (
          <button key={key} className={`bottom-nav-item${key === tela ? ' active' : ''}`} onClick={() => irPara(key)}>
            <Icon size={18} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {modalParcelas && (
        <ParcelasModal
          lancamentoId={modalParcelas.id}
          titulo={modalParcelas.titulo}
          onAlterado={() => setParcelasAlteradas(true)}
          onClose={async () => {
            const alterou = parcelasAlteradas;
            const origem = modalParcelas.origem;
            setModalParcelas(null);
            if (alterou) {
              // a parcela aberta pode ter sido excluída ou renumerada: fecha a edição e recarrega a lista
              if (origem === 'pagar') { setEditandoLancamento(null); await recarregarPagar(); }
              else { setEditandoReceber(null); await recarregarReceber(); }
            }
          }}
        />
      )}

      {itemPagar && (
        <PagarLoteModal
          itens={[{ id: itemPagar.id, descricao: itemPagar.descricao, valor: itemPagar.valor, categoriaNome: itemPagar.categoriaNome, vencimento: itemPagar.vencimento, contaBancariaId: itemPagar.contaBancariaId }]}
          contas={contas as any}
          permitirCartao={itemPagar.modo === 'avulsa'}
          onClose={() => setItemPagar(null)}
          onConcluido={async msg => {
            setItemPagar(null);
            await recarregarPagar();
            sucesso(msg);
          }}
        />
      )}

      {modalLote && (
        <PagarLoteModal
          itens={itensLote.map(l => ({ id: l.id, descricao: l.descricao, valor: l.valor, categoriaNome: l.categoriaNome, vencimento: l.vencimento }))}
          contas={contas as any}
          onClose={() => setModalLote(false)}
          onConcluido={async msg => {
            setModalLote(false);
            sairDaSelecao();
            await recarregarPagar();
            sucesso(msg);
          }}
        />
      )}

      {editandoLancamento && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && !salvandoEdit && setEditandoLancamento(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Editar lançamento</h2>
              <button className="btn-ghost" disabled={salvandoEdit} onClick={() => setEditandoLancamento(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="form-group">
                  <label className="form-label">Conta bancária *</label>
                  <select value={formEdit.contaBancariaId} onChange={e => setFormEdit(f => ({ ...f, contaBancariaId: e.target.value }))}>
                    <option value="">Selecione...</option>
                    {contas.filter(c => c.ativa).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Categoria</label>
                  <AutocompleteInput
                    value={categoriasPagar.find(c => c.id === formEdit.categoriaId)?.nome ?? formEdit.categoriaTexto}
                    options={categoriasPagar.map(c => ({ value: c.nome, icone: c.icone }))}
                    onChange={texto => {
                      const encontrada = categoriasPagar.find(c => normalizarTexto(c.nome) === normalizarTexto(texto));
                      setFormEdit(f => ({ ...f, categoriaTexto: texto, categoriaId: encontrada?.id ?? '' }));
                    }}
                    placeholder="Digite ou escolha..."
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Descrição *</label>
                  <input value={formEdit.descricao} onChange={e => setFormEdit(f => ({ ...f, descricao: e.target.value }))} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div className="form-group">
                    <label className="form-label">Valor (R$) *</label>
                    <InputMoeda value={parseFloat(formEdit.valor) || 0} onChange={v => setFormEdit(f => ({ ...f, valor: String(v) }))} placeholder="0,00" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Vencimento</label>
                    <input type="date" value={formEdit.vencimento} onChange={e => setFormEdit(f => ({ ...f, vencimento: e.target.value }))} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Observação</label>
                  <input value={formEdit.observacao} onChange={e => setFormEdit(f => ({ ...f, observacao: e.target.value }))} />
                </div>
                {(editandoLancamento.modo === 'fixa' || editandoLancamento.modo === 'parcelada') && (
                  <p style={{ fontSize: 12, color: 'var(--text-3)', lineHeight: 1.5 }}>
                    {editandoLancamento.modo === 'fixa'
                      ? 'Este lançamento se repete todo mês. Escolha até onde a mudança vale:'
                      : 'Esta é uma parcela. Escolha até onde a mudança vale:'}
                    <br />• <strong>Só esta</strong> — apenas este lançamento.
                    <br />• <strong>Desta data em diante</strong> — a partir de {rotuloMesAno(editandoLancamento.vencimento) || 'este mês'} (os anteriores em aberto ficam como estão).
                    <br />• <strong>Todas em aberto</strong> — inclui também os anteriores ainda pendentes.
                  </p>
                )}
                {editandoLancamento.modo === 'parcelada' && (
                  <button type="button" className="btn-secondary" style={{ fontSize: 12, alignSelf: 'flex-start' }}
                    onClick={() => { setParcelasAlteradas(false); setModalParcelas({ id: editandoLancamento.id, titulo: editandoLancamento.descricao, origem: 'pagar' }); }}>
                    Gerenciar parcelas (total, excluir, marcar pagas)
                  </button>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" disabled={salvandoEdit} onClick={() => setEditandoLancamento(null)}>Cancelar</button>
              {(editandoLancamento.modo === 'fixa' || editandoLancamento.modo === 'parcelada') ? (
                <>
                  <button className="btn-secondary" disabled={salvandoEdit} onClick={() => salvarEdicao('unica')}>
                    {salvandoEdit && escopoSalvando === 'unica' ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Só esta'}
                  </button>
                  <button className="btn-primary" disabled={salvandoEdit} onClick={() => salvarEdicao('futuras')}>
                    {salvandoEdit && escopoSalvando === 'futuras' ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Desta data em diante'}
                  </button>
                  <button className="btn-secondary" disabled={salvandoEdit} onClick={() => salvarEdicao('todas')}>
                    {salvandoEdit && escopoSalvando === 'todas' ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Todas em aberto'}
                  </button>
                </>
              ) : (
                <button className="btn-primary" disabled={salvandoEdit} onClick={() => salvarEdicao('unica')}>
                  {salvandoEdit ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Salvar'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmExcluir && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && !excluindoLinha && setConfirmExcluir(null)}>
          <div className="modal" style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Excluir lançamento</h2>
              <button className="btn-ghost" disabled={excluindoLinha} onClick={() => setConfirmExcluir(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Excluir <strong style={{ color: 'var(--text-1)' }}>{confirmExcluir.descricao}</strong>?
              </p>
              {(confirmExcluir.modo === 'fixa' || confirmExcluir.modo === 'parcelada') && (
                <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 8 }}>
                  {confirmExcluir.modo === 'fixa'
                    ? 'É um lançamento fixo. Pode excluir só este mês, ou parar de gerar os próximos.'
                    : 'É uma parcela. Pode excluir só esta, ou todas as futuras ainda não pagas.'}
                </p>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" disabled={excluindoLinha} onClick={() => setConfirmExcluir(null)}>Cancelar</button>
              {(confirmExcluir.modo === 'fixa' || confirmExcluir.modo === 'parcelada') ? (
                <>
                  <button className="btn-secondary" disabled={excluindoLinha} onClick={() => excluirLinha('unica')}>
                    {excluindoLinha ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Só esta'}
                  </button>
                  <button className="btn-danger" disabled={excluindoLinha} onClick={() => excluirLinha('todas')}>
                    {excluindoLinha ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : (confirmExcluir.modo === 'fixa' ? 'Esta e futuras' : 'Todas as parcelas')}
                  </button>
                </>
              ) : (
                <button className="btn-danger" disabled={excluindoLinha} onClick={() => excluirLinha('unica')}>
                  {excluindoLinha ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Excluir'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {editandoReceber && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && !salvandoEditReceber && setEditandoReceber(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Editar lançamento</h2>
              <button className="btn-ghost" disabled={salvandoEditReceber} onClick={() => setEditandoReceber(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="form-group">
                  <label className="form-label">Conta bancária *</label>
                  <select value={formEditReceber.contaBancariaId} onChange={e => setFormEditReceber(f => ({ ...f, contaBancariaId: e.target.value }))}>
                    <option value="">Selecione...</option>
                    {contas.filter(c => c.ativa).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Categoria</label>
                  <AutocompleteInput
                    value={categoriasReceber.find(c => c.id === formEditReceber.categoriaId)?.nome ?? formEditReceber.categoriaTexto}
                    options={categoriasReceber.map(c => ({ value: c.nome, icone: c.icone }))}
                    onChange={texto => {
                      const encontrada = categoriasReceber.find(c => normalizarTexto(c.nome) === normalizarTexto(texto));
                      setFormEditReceber(f => ({ ...f, categoriaTexto: texto, categoriaId: encontrada?.id ?? '' }));
                    }}
                    placeholder="Digite ou escolha..."
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Descrição *</label>
                  <input value={formEditReceber.descricao} onChange={e => setFormEditReceber(f => ({ ...f, descricao: e.target.value }))} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div className="form-group">
                    <label className="form-label">Valor (R$) *</label>
                    <InputMoeda value={parseFloat(formEditReceber.valor) || 0} onChange={v => setFormEditReceber(f => ({ ...f, valor: String(v) }))} placeholder="0,00" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Vencimento</label>
                    <input type="date" value={formEditReceber.vencimento} onChange={e => setFormEditReceber(f => ({ ...f, vencimento: e.target.value }))} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Observação</label>
                  <input value={formEditReceber.observacao} onChange={e => setFormEditReceber(f => ({ ...f, observacao: e.target.value }))} />
                </div>
                {(editandoReceber.modo === 'fixa' || editandoReceber.modo === 'parcelada') && (
                  <p style={{ fontSize: 12, color: 'var(--text-3)', lineHeight: 1.5 }}>
                    {editandoReceber.modo === 'fixa'
                      ? 'Este lançamento se repete todo mês. Escolha até onde a mudança vale:'
                      : 'Esta é uma parcela. Escolha até onde a mudança vale:'}
                    <br />• <strong>Só esta</strong> — apenas este lançamento.
                    <br />• <strong>Desta data em diante</strong> — a partir de {rotuloMesAno(editandoReceber.vencimento) || 'este mês'} (os anteriores em aberto ficam como estão).
                    <br />• <strong>Todas em aberto</strong> — inclui também os anteriores ainda pendentes.
                  </p>
                )}
                {editandoReceber.modo === 'parcelada' && (
                  <button type="button" className="btn-secondary" style={{ fontSize: 12, alignSelf: 'flex-start' }}
                    onClick={() => { setParcelasAlteradas(false); setModalParcelas({ id: editandoReceber.id, titulo: editandoReceber.descricao, origem: 'receber' }); }}>
                    Gerenciar parcelas (total, excluir, marcar pagas)
                  </button>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" disabled={salvandoEditReceber} onClick={() => setEditandoReceber(null)}>Cancelar</button>
              {(editandoReceber.modo === 'fixa' || editandoReceber.modo === 'parcelada') ? (
                <>
                  <button className="btn-secondary" disabled={salvandoEditReceber} onClick={() => salvarEdicaoReceber('unica')}>
                    {salvandoEditReceber && escopoSalvando === 'unica' ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Só esta'}
                  </button>
                  <button className="btn-primary" disabled={salvandoEditReceber} onClick={() => salvarEdicaoReceber('futuras')}>
                    {salvandoEditReceber && escopoSalvando === 'futuras' ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Desta data em diante'}
                  </button>
                  <button className="btn-secondary" disabled={salvandoEditReceber} onClick={() => salvarEdicaoReceber('todas')}>
                    {salvandoEditReceber && escopoSalvando === 'todas' ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Todas em aberto'}
                  </button>
                </>
              ) : (
                <button className="btn-primary" disabled={salvandoEditReceber} onClick={() => salvarEdicaoReceber('unica')}>
                  {salvandoEditReceber ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Salvar'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmExcluirReceber && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && !excluindoReceber && setConfirmExcluirReceber(null)}>
          <div className="modal" style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Excluir lançamento</h2>
              <button className="btn-ghost" disabled={excluindoReceber} onClick={() => setConfirmExcluirReceber(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Excluir <strong style={{ color: 'var(--text-1)' }}>{confirmExcluirReceber.descricao}</strong>?
              </p>
              {(confirmExcluirReceber.modo === 'fixa' || confirmExcluirReceber.modo === 'parcelada') && (
                <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 8 }}>
                  {confirmExcluirReceber.modo === 'fixa'
                    ? 'É um lançamento fixo. Pode excluir só este mês, ou parar de gerar os próximos.'
                    : 'É uma parcela. Pode excluir só esta, ou todas as futuras ainda não pagas.'}
                </p>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" disabled={excluindoReceber} onClick={() => setConfirmExcluirReceber(null)}>Cancelar</button>
              {(confirmExcluirReceber.modo === 'fixa' || confirmExcluirReceber.modo === 'parcelada') ? (
                <>
                  <button className="btn-secondary" disabled={excluindoReceber} onClick={() => excluirReceber('unica')}>
                    {excluindoReceber ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Só esta'}
                  </button>
                  <button className="btn-danger" disabled={excluindoReceber} onClick={() => excluirReceber('todas')}>
                    {excluindoReceber ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : (confirmExcluirReceber.modo === 'fixa' ? 'Esta e futuras' : 'Todas as parcelas')}
                  </button>
                </>
              ) : (
                <button className="btn-danger" disabled={excluindoReceber} onClick={() => excluirReceber('unica')}>
                  {excluindoReceber ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Excluir'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {modalNovoCartao && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalNovoCartao(false)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>{editandoCartao ? 'Editar cartão' : 'Novo cartão'}</h2>
              <button className="btn-ghost" onClick={() => { setModalNovoCartao(false); setEditandoCartao(null); }}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="form-group">
                  <label className="form-label">Nome *</label>
                  <input value={formCartao.nome} onChange={e => setFormCartao(f => ({ ...f, nome: e.target.value }))} placeholder="Ex: Santander" />
                </div>
                <div className="form-group">
                  <label className="form-label">Bandeira <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                  <SeletorBandeira valor={formCartao.bandeira} onChange={id => setFormCartao(f => ({ ...f, bandeira: id }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Conta de pagamento *</label>
                  <select value={formCartao.contaBancariaId} onChange={e => setFormCartao(f => ({ ...f, contaBancariaId: e.target.value }))}>
                    <option value="">Selecione...</option>
                    {contas.filter(c => c.ativa).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div className="form-group">
                    <label className="form-label">Limite (R$)</label>
                    <InputMoeda value={parseFloat(formCartao.limite) || 0} onChange={v => setFormCartao(f => ({ ...f, limite: String(v) }))} placeholder="0,00" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Taxa juros (%/mês)</label>
                    <input type="number" step={0.01} value={formCartao.taxaJurosMensal} onChange={e => setFormCartao(f => ({ ...f, taxaJurosMensal: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Dia fechamento</label>
                    <input type="number" min={1} max={28} value={formCartao.diaFechamento} onChange={e => setFormCartao(f => ({ ...f, diaFechamento: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Dia vencimento</label>
                    <input type="number" min={1} max={28} value={formCartao.diaVencimento} onChange={e => setFormCartao(f => ({ ...f, diaVencimento: e.target.value }))} />
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => { setModalNovoCartao(false); setEditandoCartao(null); }}>Cancelar</button>
              <button className="btn-primary" disabled={salvandoCartao} onClick={salvarNovoCartao}>{salvandoCartao ? 'Salvando...' : editandoCartao ? 'Salvar' : 'Adicionar cartão'}</button>
            </div>
          </div>
        </div>
      )}

      {faturaAberta && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && fecharFatura()}>
          <div className="modal" style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Fatura — {faturaAberta.nome}</h2>
              <button className="btn-ghost" onClick={fecharFatura}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
                <button className="fm-fab-novo" style={{ background: 'var(--accent-bg)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
                  onClick={abrirLancarCompra}>
                  <Plus size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, marginBottom: 14 }}>
                <button className="btn-secondary" onClick={() => navFaturaMes(-1)} style={{ padding: '6px 10px' }}><ChevronLeft size={16} /></button>
                <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>{MESES[faturaMes - 1]} {faturaAno}</span>
                <button className="btn-secondary" onClick={() => navFaturaMes(1)} style={{ padding: '6px 10px' }}><ChevronRight size={16} /></button>
              </div>

              {referenciasFatura && (() => {
                const mesmoMes = referenciasFatura.fechada.ano === referenciasFatura.aberta.ano && referenciasFatura.fechada.mes === referenciasFatura.aberta.mes;
                if (mesmoMes) {
                  // Sem fatura fechada pendente ainda — só existe o ciclo aberto, sem toggle
                  return (
                    <div style={{ textAlign: 'center', marginBottom: 12, fontSize: 12, color: 'var(--text-3)' }}>
                      Nenhuma fatura fechada pendente — mostrando ciclo em aberto
                    </div>
                  );
                }
                return (
                  <div className="cx-tipo-toggle" style={{ marginBottom: 12 }}>
                    <button className={faturaAno === referenciasFatura.fechada.ano && faturaMes === referenciasFatura.fechada.mes ? 'active' : ''}
                      onClick={() => irParaReferenciaFatura('fechada')}>
                      Fechada {referenciasFatura.fechada.status === 'pago' ? '(paga)' : '(a pagar)'}
                    </button>
                    <button className={faturaAno === referenciasFatura.aberta.ano && faturaMes === referenciasFatura.aberta.mes ? 'active' : ''}
                      onClick={() => irParaReferenciaFatura('aberta')}>
                      Aberta
                    </button>
                  </div>
                );
              })()}

              {carregandoFatura ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '30px 0' }}><div className="layout-spinner" /></div>
              ) : faturaDados && (
                <>
                  <div className="card fm-card" style={{ marginBottom: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Total do ciclo</div>
                        <div style={{ fontWeight: 700, fontSize: 18 }}>{fmt(faturaDados.total)}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className={`badge ${faturaDados.status === 'pago' ? 'badge-green' : faturaDados.status === 'financiada' ? 'badge-blue' : faturaDados.status === 'parcial' ? 'badge-yellow' : 'badge-accent'}`}>
                          {faturaDados.status === 'pago' ? 'Paga' : faturaDados.status === 'financiada' ? 'Parcelada' : faturaDados.status === 'parcial' ? 'Parcial' : 'Pendente'}
                        </span>
                        {faturaDados.total > 0 && (
                          faturaDados.status === 'pendente'
                            ? <button className="btn-secondary" style={{ fontSize: 12 }} onClick={() => {
                                setFormPagFatura(f => ({ ...f, contaBancariaId: faturaAberta.contaBancariaId, dataPagamento: new Date().toISOString().slice(0, 10) }));
                                setModalPagarFatura(true);
                              }}>Pagar</button>
                            : <button className="btn-ghost" style={{ fontSize: 12 }} onClick={() => pagarFaturaModal('desfazer')}>Desfazer</button>
                        )}
                      </div>
                    </div>

                    {faturaDados.status === 'pendente' && (
                      <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 12, color: 'var(--text-3)' }}>💸 Antecipados</span>
                          <button className="btn-ghost" style={{ fontSize: 11 }} onClick={abrirNovoAntecipado}><Plus size={12} /> Adiantar</button>
                        </div>
                        {faturaDados.antecipados && faturaDados.antecipados.length > 0 ? (
                          <>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
                              {faturaDados.antecipados.map(a => (
                                <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                                  <span style={{ color: 'var(--text-2)' }}>{new Date(a.data).toLocaleDateString('pt-BR')} {a.observacao ? `— ${a.observacao}` : ''}</span>
                                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    {fmt(a.valor)}
                                    <button className="btn-ghost" style={{ padding: 2, color: 'var(--red)' }} onClick={() => setConfirmExcluirAntecipado(a)}><Trash2 size={12} /></button>
                                  </span>
                                </div>
                              ))}
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                              <span style={{ color: 'var(--text-3)' }}>Falta pagar</span>
                              <strong>{fmt(faturaDados.restante ?? faturaDados.total)}</strong>
                            </div>
                          </>
                        ) : (
                          <p style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 6 }}>Nenhum adiantamento ainda.</p>
                        )}
                      </div>
                    )}
                  </div>

                  {(() => {
                    const itensCompra: any[] = faturaDados.itens.map(i => ({ ...i, vencimento: i.dataCompra, origemLinha: 'compra' as const }));
                    const itensFinanciamento: any[] = (faturaDados.parcelasFinanciamento ?? []).map(p => ({
                      id: p.id, descricao: p.descricao, valor: p.valor, vencimento: p.vencimento,
                      categoriaNome: null, categoriaId: p.categoriaId, modo: p.modo, observacao: p.observacao,
                      numeroParcela: p.numeroParcela, totalParcelas: p.totalParcelas,
                      origemLinha: 'financiamento' as const, status: p.status, contaBancariaId: p.contaBancariaId,
                      mesOrigemFatura: p.mesOrigemFatura, anoOrigemFatura: p.anoOrigemFatura,
                    }));
                    const todosItens: any[] = [...itensCompra, ...itensFinanciamento];
                    if (todosItens.length === 0) {
                      return <p style={{ fontSize: 13, color: 'var(--text-3)', textAlign: 'center', padding: '20px 0' }}>Nenhuma compra neste ciclo.</p>;
                    }
                    return agruparPorData(todosItens).map(([dia, itens]) => (
                      <div key={dia} style={{ marginBottom: 12 }}>
                        <div className="fm-dia-header">
                          <span>{dia !== 'sem-data' ? new Date(dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) : 'Sem data'}</span>
                          <strong>{fmt(itens.reduce((s, i: any) => s + i.valor, 0))}</strong>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {itens.map((i: any) => (
                            <div key={i.id} className="fm-card-linha" style={{ background: 'var(--bg-3)' }}>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: 13.5, color: 'var(--text-1)' }}>
                                  {i.modo === 'fixa' && <span title="Recorrente" style={{ marginRight: 4 }}>🔁</span>}
                                  {i.origemLinha === 'financiamento' && <span title="Parcela de financiamento" style={{ marginRight: 4 }}>💳</span>}
                                  {i.descricao}
                                </div>
                                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 2 }}>
                                  {i.categoriaNome && <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>{iconeCategoria(categoriasPagar, i.categoriaNome)} {i.categoriaNome}</span>}
                                  {i.numeroParcela && <span className="fm-tag-neutra">{i.numeroParcela}/{i.totalParcelas}</span>}
                                  {i.origemLinha === 'financiamento' && i.mesOrigemFatura && i.anoOrigemFatura && (
                                    <span className="fm-tag-neutra">fatura {MESES_ABREV[i.mesOrigemFatura - 1]}/{i.anoOrigemFatura}</span>
                                  )}
                                  {i.origemLinha === 'financiamento' && (
                                    <span className={`badge badge-${i.status === 'pago' ? 'green' : 'yellow'}`} style={{ fontSize: 9 }}>
                                      {i.status === 'pago' ? 'Paga' : 'Pendente'}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div style={{ fontSize: 14, color: 'var(--text-1)', marginRight: 8 }}>{fmt(i.valor)}</div>
                              {i.origemLinha === 'financiamento' ? (
                                i.status !== 'pago' ? (
                                  <div style={{ display: 'flex', gap: 2 }}>
                                    <button className="btn-ghost" style={{ padding: 4, color: 'var(--green)' }} title="Marcar como quitada — não afeta saldo de nenhuma conta"
                                      onClick={() => marcarParcelaFinanciamentoPaga(i.id)}>
                                      <Check size={13} />
                                    </button>
                                    <button className="btn-ghost" style={{ padding: 4 }} onClick={() => abrirEditar({
                                      id: i.id, descricao: i.descricao, observacao: i.observacao ?? undefined,
                                      categoriaNome: null, categoriaId: i.categoriaId, contaBancariaId: i.contaBancariaId,
                                      modo: i.modo, valor: i.valor, vencimento: i.vencimento, status: i.status,
                                      numeroParcela: i.numeroParcela, totalParcelas: i.totalParcelas,
                                      origem: 'avulso', cartaoId: null, cartaoNome: null,
                                    } as any)}>✎</button>
                                    <button className="btn-ghost" style={{ padding: 4, color: 'var(--red)' }} onClick={() => setConfirmExcluir({
                                      id: i.id, descricao: i.descricao, observacao: i.observacao ?? undefined,
                                      categoriaNome: null, categoriaId: i.categoriaId, contaBancariaId: i.contaBancariaId,
                                      modo: i.modo, valor: i.valor, vencimento: i.vencimento, status: i.status,
                                      numeroParcela: i.numeroParcela, totalParcelas: i.totalParcelas,
                                      origem: 'avulso', cartaoId: null, cartaoNome: null,
                                    } as any)}><Trash2 size={13} /></button>
                                  </div>
                                ) : (
                                  <button className="btn-ghost" style={{ padding: 4 }} title="Desfazer — volta para pendente"
                                    onClick={() => desfazerParcelaFinanciamento(i.id)}>
                                    <RotateCcw size={13} />
                                  </button>
                                )
                              ) : (
                                <div style={{ display: 'flex', gap: 2 }}>
                                  {i.ehJurosRotativo && (
                                  <button className="btn-ghost" style={{ padding: '4px 6px', fontSize: 11 }} title="Parcelar este saldo com o valor da parcela do banco"
                                    onClick={() => setParcelandoSaldo(i)}>Parcelar</button>
                                )}
                                <button className="btn-ghost" style={{ padding: 4 }} onClick={() => abrirEditarItemCartao(i)}>✎</button>
                                  <button className="btn-ghost" style={{ padding: 4, color: 'var(--red)' }} onClick={() => setConfirmExcluirItemCartao(i)}><Trash2 size={13} /></button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ));
                  })()}
                </>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={fecharFatura}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      {modalLancarCompra && faturaAberta && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalLancarCompra(false)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Lançar compra — {faturaAberta.nome}</h2>
              <button className="btn-ghost" onClick={() => setModalLancarCompra(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  {[{ v: 'avulsa', t: 'Única' }, { v: 'parcelada', t: 'Parcelada' }, { v: 'fixa', t: 'Fixa/mensal' }].map(op => (
                    <button key={op.v} type="button" className={op.v === formCompra.modo ? 'btn-primary' : 'btn-secondary'}
                      style={{ flex: 1, fontSize: 12, padding: '8px 0' }}
                      onClick={() => setFormCompra(f => ({ ...f, modo: op.v as any }))}>{op.t}</button>
                  ))}
                </div>
                <AutocompleteInput value={formCompra.descricao} options={descricoesRecentesCartao}
                  onChange={v => setFormCompra(f => ({ ...f, descricao: v }))} placeholder="Ex: Netflix" />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <InputMoeda value={parseFloat(formCompra.valor) || 0} onChange={v => setFormCompra(f => ({ ...f, valor: String(v) }))}
                    placeholder={formCompra.modo === 'parcelada' ? 'Valor da parcela' : 'Valor'} />
                  {formCompra.modo === 'parcelada' ? (
                    <input type="number" min={2} max={24} value={formCompra.totalParcelas} onChange={e => setFormCompra(f => ({ ...f, totalParcelas: e.target.value }))} placeholder="Parcelas" />
                  ) : (
                    <input type="date" value={formCompra.dataCompra} onChange={e => setFormCompra(f => ({ ...f, dataCompra: e.target.value }))} />
                  )}
                </div>
                {formCompra.modo === 'parcelada' && (
                  <div className="form-group">
                    <label className="form-label">Data da 1ª parcela</label>
                    <input type="date" value={formCompra.dataCompra} onChange={e => setFormCompra(f => ({ ...f, dataCompra: e.target.value }))} />
                  </div>
                )}
                <AutocompleteInput
                  value={categoriasPagar.find(c => c.id === formCompra.categoriaId)?.nome ?? formCompra.categoriaTexto}
                  options={categoriasPagar.map(c => ({ value: c.nome, icone: c.icone }))}
                  onChange={texto => {
                    const encontrada = categoriasPagar.find(c => normalizarTexto(c.nome) === normalizarTexto(texto));
                    setFormCompra(f => ({ ...f, categoriaTexto: texto, categoriaId: encontrada?.id ?? '' }));
                  }}
                  placeholder="Categoria (digite ou escolha)..."
                />
                {formCompra.modo === 'fixa' && <p style={{ fontSize: 11, color: 'var(--text-3)' }}>Repete todo mês no dia escolhido, até desativar.</p>}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalLancarCompra(false)}>Cancelar</button>
              <button className="btn-primary" onClick={lancarCompra}>Adicionar</button>
            </div>
          </div>
        </div>
      )}

      {parcelandoSaldo && faturaAberta && (
        <ParcelarSaldoModal
          saldo={parcelandoSaldo}
          cartaoNome={faturaAberta.nome}
          mesPadrao={`${faturaMes === 12 ? faturaAno + 1 : faturaAno}-${String(faturaMes === 12 ? 1 : faturaMes + 1).padStart(2, '0')}`}
          onClose={() => setParcelandoSaldo(null)}
          onConcluido={() => {
            setParcelandoSaldo(null);
            carregarFatura(faturaAberta.id, faturaAno, faturaMes);
            carregarCartoes();
          }}
        />
      )}

      {editandoItemCartao && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setEditandoItemCartao(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Editar compra</h2>
              <button className="btn-ghost" onClick={() => setEditandoItemCartao(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="form-group">
                  <label className="form-label">Descrição</label>
                  <input value={formEditItemCartao.descricao} onChange={e => setFormEditItemCartao(f => ({ ...f, descricao: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Categoria</label>
                  <AutocompleteInput
                    value={categoriasPagar.find(c => c.id === formEditItemCartao.categoriaId)?.nome ?? formEditItemCartao.categoriaTexto}
                    options={categoriasPagar.map(c => ({ value: c.nome, icone: c.icone }))}
                    onChange={texto => {
                      const encontrada = categoriasPagar.find(c => normalizarTexto(c.nome) === normalizarTexto(texto));
                      setFormEditItemCartao(f => ({ ...f, categoriaTexto: texto, categoriaId: encontrada?.id ?? '' }));
                    }}
                    placeholder="Digite ou escolha..."
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div className="form-group">
                    <label className="form-label">Valor (R$)</label>
                    <InputMoeda value={parseFloat(formEditItemCartao.valor) || 0} onChange={v => setFormEditItemCartao(f => ({ ...f, valor: String(v) }))} placeholder="0,00" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Data</label>
                    <input type="date" value={formEditItemCartao.dataCompra} onChange={e => setFormEditItemCartao(f => ({ ...f, dataCompra: e.target.value }))} />
                  </div>
                </div>
                {(editandoItemCartao.modo === 'fixa' || editandoItemCartao.modo === 'parcelada') && (
                  <p style={{ fontSize: 12, color: 'var(--text-3)' }}>
                    {editandoItemCartao.modo === 'fixa' ? 'Compra fixa: pode alterar só este mês, ou também os próximos.' : 'Parcela: pode alterar só esta, ou também as futuras.'}
                  </p>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setEditandoItemCartao(null)}>Cancelar</button>
              {(editandoItemCartao.modo === 'fixa' || editandoItemCartao.modo === 'parcelada') ? (
                <>
                  <button className="btn-secondary" onClick={() => salvarEdicaoItemCartao('unica')}>Só esta</button>
                  <button className="btn-primary" onClick={() => salvarEdicaoItemCartao('todas')}>
                    {editandoItemCartao.modo === 'fixa' ? 'Esta e futuras' : 'Todas as parcelas'}
                  </button>
                </>
              ) : (
                <button className="btn-primary" onClick={() => salvarEdicaoItemCartao('unica')}>Salvar</button>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmExcluirItemCartao && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setConfirmExcluirItemCartao(null)}>
          <div className="modal" style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Excluir compra</h2>
              <button className="btn-ghost" onClick={() => setConfirmExcluirItemCartao(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>Excluir <strong style={{ color: 'var(--text-1)' }}>{confirmExcluirItemCartao.descricao}</strong>?</p>
              {(confirmExcluirItemCartao.modo === 'fixa' || confirmExcluirItemCartao.modo === 'parcelada') && (
                <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 8 }}>
                  {confirmExcluirItemCartao.modo === 'fixa' ? 'Compra fixa: pode excluir só este mês, ou parar de gerar os próximos.' : 'Parcela: pode excluir só esta, ou todas as futuras.'}
                </p>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setConfirmExcluirItemCartao(null)}>Cancelar</button>
              {(confirmExcluirItemCartao.modo === 'fixa' || confirmExcluirItemCartao.modo === 'parcelada') ? (
                <>
                  <button className="btn-secondary" onClick={() => excluirItemCartao('unica')}>Só esta</button>
                  <button className="btn-danger" onClick={() => excluirItemCartao('todas')}>
                    {confirmExcluirItemCartao.modo === 'fixa' ? 'Esta e futuras' : 'Todas as parcelas'}
                  </button>
                </>
              ) : (
                <button className="btn-danger" onClick={() => excluirItemCartao('unica')}>Excluir</button>
              )}
            </div>
          </div>
        </div>
      )}

      {modalPagarFatura && faturaAberta && faturaDados && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalPagarFatura(false)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Pagar fatura — {fmt(faturaDados.total)}</h2>
              <button className="btn-ghost" onClick={() => setModalPagarFatura(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="form-group" style={{ marginBottom: 16 }}>
                <label className="form-label">Pagar com a conta</label>
                <select value={formPagFatura.contaBancariaId} onChange={e => setFormPagFatura(f => ({ ...f, contaBancariaId: e.target.value }))}>
                  <option value="">Nenhuma (não afeta saldo de conta)</option>
                  {contas.filter(c => c.ativa).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
                {!formPagFatura.contaBancariaId && (
                  <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                    Use quando a dívida foi resolvida por fora (negociação, absorvida em outro financiamento etc.).
                  </p>
                )}
              </div>
              <div className="form-group" style={{ marginBottom: 16 }}>
                <label className="form-label">Data do pagamento</label>
                <input type="date" max={new Date().toISOString().slice(0, 10)} value={formPagFatura.dataPagamento}
                  onChange={e => setFormPagFatura(f => ({ ...f, dataPagamento: e.target.value }))} />
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                {[{ v: 'total', t: 'Pagar tudo' }, { v: 'parcial', t: 'Parcial' }, { v: 'parcelado', t: 'Parcelar' }].map(op => (
                  <button key={op.v} type="button" className={op.v === formPagFatura.modo ? 'btn-primary' : 'btn-secondary'}
                    style={{ flex: 1, fontSize: 12, padding: '8px 0' }}
                    onClick={() => setFormPagFatura(f => ({ ...f, modo: op.v as any }))}>{op.t}</button>
                ))}
              </div>

              {formPagFatura.modo === 'total' && (
                <p style={{ fontSize: 13, color: 'var(--text-2)' }}>Vai debitar {fmt(faturaDados.restante ?? faturaDados.total)} agora.</p>
              )}
              {formPagFatura.modo === 'parcial' && (
                <div className="form-group">
                  <label className="form-label">Quanto vai pagar agora (R$)</label>
                  <InputMoeda value={parseFloat(formPagFatura.valorPago) || 0} onChange={v => setFormPagFatura(f => ({ ...f, valorPago: String(v) }))} placeholder="0,00" />
                  <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 6 }}>O restante entra na próxima fatura, com os juros do cartão.</p>
                </div>
              )}
              {formPagFatura.modo === 'parcelado' && (
                <>
                  <div className="form-group">
                    <label className="form-label">Entrada (R$) <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                    <InputMoeda value={parseFloat(formPagFatura.valorEntrada) || 0} onChange={v => setFormPagFatura(f => ({ ...f, valorEntrada: String(v) }))} placeholder="0,00" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Em quantas parcelas</label>
                    <input type="number" min={2} max={24} value={formPagFatura.totalParcelas} onChange={e => setFormPagFatura(f => ({ ...f, totalParcelas: e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Data da 1ª parcela <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                    <input type="date" value={formPagFatura.primeiraParcela} onChange={e => setFormPagFatura(f => ({ ...f, primeiraParcela: e.target.value }))} />
                    <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                      Se deixar em branco, cai automaticamente no mês seguinte ao vencimento desta fatura.
                    </p>
                  </div>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalPagarFatura(false)}>Cancelar</button>
              <button className="btn-primary" onClick={() => {
                const naoAfetaSaldo = !formPagFatura.contaBancariaId;
                if (formPagFatura.modo === 'total') pagarFaturaModal('total', { contaBancariaId: formPagFatura.contaBancariaId || null, dataPagamento: formPagFatura.dataPagamento || null, naoAfetaSaldo });
                else if (formPagFatura.modo === 'parcial') pagarFaturaModal('parcial', { valorPago: parseFloat(formPagFatura.valorPago) || 0, contaBancariaId: formPagFatura.contaBancariaId || null, dataPagamento: formPagFatura.dataPagamento || null, naoAfetaSaldo });
                else pagarFaturaModal('parcelado', {
                  totalParcelas: parseInt(formPagFatura.totalParcelas) || 3,
                  valorEntrada: parseFloat(formPagFatura.valorEntrada) || 0,
                  primeiraParcela: formPagFatura.primeiraParcela || null,
                  contaBancariaId: formPagFatura.contaBancariaId || null,
                  dataPagamento: formPagFatura.dataPagamento || null,
                  naoAfetaSaldo,
                });
              }}>Confirmar</button>
            </div>
          </div>
        </div>
      )}

      {modalAntecipado && faturaAberta && faturaDados && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalAntecipado(false)}>
          <div className="modal" style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Adiantar pagamento</h2>
              <button className="btn-ghost" onClick={() => setModalAntecipado(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-3)', marginBottom: 14 }}>
                Falta pagar: <strong style={{ color: 'var(--text-1)' }}>{fmt(faturaDados.restante ?? faturaDados.total)}</strong>
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="form-group">
                  <label className="form-label">Valor adiantado (R$)</label>
                  <InputMoeda value={parseFloat(formAntecipado.valor) || 0} onChange={v => setFormAntecipado(f => ({ ...f, valor: String(v) }))} placeholder="0,00" />
                </div>
                <div className="form-group">
                  <label className="form-label">Data</label>
                  <input type="date" max={new Date().toISOString().slice(0, 10)} value={formAntecipado.data} onChange={e => setFormAntecipado(f => ({ ...f, data: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Conta de origem</label>
                  <select value={formAntecipado.contaBancariaId} onChange={e => setFormAntecipado(f => ({ ...f, contaBancariaId: e.target.value }))}>
                    <option value="">Selecione...</option>
                    {contas.filter(c => c.ativa).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalAntecipado(false)}>Cancelar</button>
              <button className="btn-primary" onClick={lancarAntecipado}>Registrar</button>
            </div>
          </div>
        </div>
      )}

      {confirmExcluirAntecipado && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setConfirmExcluirAntecipado(null)}>
          <div className="modal" style={{ maxWidth: 380 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Excluir adiantamento</h2>
              <button className="btn-ghost" onClick={() => setConfirmExcluirAntecipado(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Excluir o adiantamento de <strong style={{ color: 'var(--text-1)' }}>{fmt(confirmExcluirAntecipado.valor)}</strong>?
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setConfirmExcluirAntecipado(null)}>Cancelar</button>
              <button className="btn-danger" onClick={excluirAntecipado}>Excluir</button>
            </div>
          </div>
        </div>
      )}

      {mostrarFormConta && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setMostrarFormConta(false)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>{editandoConta ? 'Editar conta' : 'Nova conta'}</h2>
              <button className="btn-ghost" onClick={() => setMostrarFormConta(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="form-group">
                  <label className="form-label">Nome *</label>
                  <input value={formConta.nome} onChange={e => setFormConta(f => ({ ...f, nome: e.target.value }))} placeholder="Ex: Conta corrente" />
                </div>
                <div className="form-group">
                  <label className="form-label">Saldo inicial</label>
                  <InputMoeda permitirNegativo value={parseFloat(formConta.saldoInicial) || 0} onChange={v => setFormConta(f => ({ ...f, saldoInicial: String(v) }))} placeholder="0,00" />
                </div>
                <div className="form-group">
                  <label className="form-label">Limite (cheque especial) <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                  <InputMoeda value={parseFloat(formConta.limite) || 0} onChange={v => setFormConta(f => ({ ...f, limite: String(v) }))} placeholder="0,00" />
                </div>
                <div className="form-group">
                  <label className="form-label">Banco</label>
                  <SeletorBanco valor={formConta.banco ?? ''} onChange={id => setFormConta(f => ({ ...f, banco: id }))} altura={160} rotuloNenhum="Nenhum" />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setMostrarFormConta(false)}>Cancelar</button>
              <button className="btn-primary" disabled={salvandoConta} onClick={salvarConta}>{editandoConta ? 'Salvar' : 'Adicionar conta'}</button>
            </div>
          </div>
        </div>
      )}

      {modalAjuste && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalAjuste(null)}>
          <div className="modal" style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Ajustar saldo — {modalAjuste.nome}</h2>
              <button className="btn-ghost" onClick={() => setModalAjuste(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-3)', marginBottom: 14 }}>Saldo atual: <strong style={{ color: 'var(--text-1)' }}>{fmt(modalAjuste.saldoAtual)}</strong></p>
              <div className="form-group" style={{ marginBottom: 14 }}>
                <label className="form-label">Tipo de ajuste</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {[{ v: 'entrada', t: 'Entrada' }, { v: 'saida', t: 'Saída' }, { v: 'ajuste', t: 'Definir saldo' }].map(op => (
                    <button key={op.v} type="button" className={op.v === formAjuste.tipo ? 'btn-primary' : 'btn-secondary'}
                      style={{ flex: 1, fontSize: 12, padding: '8px 0' }}
                      onClick={() => setFormAjuste(f => ({ ...f, tipo: op.v as any }))}>{op.t}</button>
                  ))}
                </div>
              </div>
              {formAjuste.tipo === 'ajuste' ? (
                <div className="form-group">
                  <label className="form-label">Novo saldo (R$)</label>
                  <InputMoeda permitirNegativo value={parseFloat(formAjuste.novoSaldo) || 0} onChange={v => setFormAjuste(f => ({ ...f, novoSaldo: String(v) }))} placeholder="0,00" />
                </div>
              ) : (
                <div className="form-group">
                  <label className="form-label">Valor (R$)</label>
                  <InputMoeda value={parseFloat(formAjuste.valor) || 0} onChange={v => setFormAjuste(f => ({ ...f, valor: String(v) }))} placeholder="0,00" />
                </div>
              )}
              <div className="form-group" style={{ marginTop: 14 }}>
                <label className="form-label">Observação</label>
                <input value={formAjuste.observacao} onChange={e => setFormAjuste(f => ({ ...f, observacao: e.target.value }))} placeholder="Ex: Conferência de extrato" />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalAjuste(null)}>Cancelar</button>
              <button className="btn-primary" onClick={salvarAjuste}>Salvar ajuste</button>
            </div>
          </div>
        </div>
      )}

      {modalTransferencia && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalTransferencia(false)}>
          <div className="modal" style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Transferir entre contas</h2>
              <button className="btn-ghost" onClick={() => setModalTransferencia(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="form-group">
                  <label className="form-label">De</label>
                  <select value={formTransf.contaOrigemId} onChange={e => setFormTransf(f => ({ ...f, contaOrigemId: e.target.value }))}>
                    <option value="">Selecione...</option>
                    {contas.filter(c => c.ativa).map(c => <option key={c.id} value={c.id}>{c.nome} ({fmt(c.saldoAtual)})</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Para</label>
                  <select value={formTransf.contaDestinoId} onChange={e => setFormTransf(f => ({ ...f, contaDestinoId: e.target.value }))}>
                    <option value="">Selecione...</option>
                    {contas.filter(c => c.ativa && c.id !== formTransf.contaOrigemId).map(c => <option key={c.id} value={c.id}>{c.nome} ({fmt(c.saldoAtual)})</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Valor (R$)</label>
                  <InputMoeda value={parseFloat(formTransf.valor) || 0} onChange={v => setFormTransf(f => ({ ...f, valor: String(v) }))} placeholder="0,00" />
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                  <input type="checkbox" checked={formTransf.registrar} style={{ width: 16, height: 16, margin: 0 }}
                    onChange={e => setFormTransf(f => ({ ...f, registrar: e.target.checked }))} />
                  Registrar no histórico
                </label>
                {formTransf.registrar && (
                  <div className="form-group">
                    <label className="form-label">Observação <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                    <input value={formTransf.observacao} onChange={e => setFormTransf(f => ({ ...f, observacao: e.target.value }))} placeholder="Ex: repasse mensal" />
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalTransferencia(false)}>Cancelar</button>
              <button className="btn-primary" onClick={salvarTransferencia}>Transferir</button>
            </div>
          </div>
        </div>
      )}

      {modalNovoLanc && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && !salvandoNovoLanc && setModalNovoLanc(null)}>
          <div className="modal" style={{ maxWidth: 460 }}>
            <div className="modal-header" style={{ borderBottom: `2px solid ${modalNovoLanc === 'pagar' ? 'var(--red)' : 'var(--green)'}` }}>
              <h2 style={{ fontSize: 16, fontWeight: 600, color: modalNovoLanc === 'pagar' ? 'var(--red)' : 'var(--green)' }}>
                {modalNovoLanc === 'pagar' ? '↓ Nova conta a pagar' : '↑ Nova conta a receber'}
              </h2>
              <button className="btn-ghost" disabled={salvandoNovoLanc} onClick={() => setModalNovoLanc(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="cx-tipo-toggle" style={{ marginBottom: 14 }}>
                <button type="button" className={!formNovoLanc.jaPago ? 'active' : ''}
                  onClick={() => setFormNovoLanc(f => ({ ...f, jaPago: false }))}>Pendente</button>
                <button type="button" className={formNovoLanc.jaPago ? 'active' : ''}
                  onClick={() => setFormNovoLanc(f => ({ ...f, jaPago: true, avisar: false }))}>
                  {modalNovoLanc === 'pagar' ? '✓ Já paguei' : '✓ Já recebi'}
                </button>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: formNovoLanc.jaPago ? 'not-allowed' : 'pointer', marginBottom: 14, opacity: formNovoLanc.jaPago ? 0.5 : 1 }}>
                <input type="checkbox" checked={formNovoLanc.avisar} disabled={formNovoLanc.jaPago} style={{ width: 16, height: 16, margin: 0 }}
                  onChange={e => setFormNovoLanc(f => ({ ...f, avisar: e.target.checked }))} />
                🔔 Me avisar por e-mail no vencimento
              </label>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="form-group">
                  <label className="form-label">Tipo</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {[{ v: 'avulsa', t: 'Única' }, { v: 'parcelada', t: 'Parcelada' }, { v: 'fixa', t: 'Fixa/recorrente' }].map(op => (
                      <button key={op.v} type="button" className={op.v === formNovoLanc.modo ? 'btn-primary' : 'btn-secondary'}
                        style={{ flex: 1, padding: '8px 0', fontSize: 12 }}
                        onClick={() => setFormNovoLanc(f => ({ ...f, modo: op.v as any }))}>{op.t}</button>
                    ))}
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Conta bancária *</label>
                  <select value={formNovoLanc.contaBancariaId} onChange={e => setFormNovoLanc(f => ({ ...f, contaBancariaId: e.target.value }))}>
                    <option value="">Selecione...</option>
                    {contas.filter(c => c.ativa).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Categoria{modalNovoLanc === 'pagar' && ' *'}</label>
                  <AutocompleteInput
                    value={(modalNovoLanc === 'pagar' ? categoriasPagar : categoriasReceber).find(c => c.id === formNovoLanc.categoriaId)?.nome ?? formNovoLanc.categoriaTexto}
                    options={(modalNovoLanc === 'pagar' ? categoriasPagar : categoriasReceber).map(c => ({ value: c.nome, icone: c.icone }))}
                    onChange={texto => {
                      const encontrada = (modalNovoLanc === 'pagar' ? categoriasPagar : categoriasReceber).find(c => normalizarTexto(c.nome) === normalizarTexto(texto));
                      setFormNovoLanc(f => ({ ...f, categoriaTexto: texto, categoriaId: encontrada?.id ?? '' }));
                    }}
                    placeholder="Digite ou escolha..."
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Descrição *</label>
                  <AutocompleteInput value={formNovoLanc.descricao} options={descricoesRecentesLanc}
                    onChange={v => setFormNovoLanc(f => ({ ...f, descricao: v }))}
                    placeholder={modalNovoLanc === 'pagar' ? 'Ex: Aluguel' : 'Ex: Venda avulsa'} />
                </div>

                <div className="form-group">
                  <label className="form-label">Observação <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                  <input value={formNovoLanc.observacao} onChange={e => setFormNovoLanc(f => ({ ...f, observacao: e.target.value }))} placeholder="Notas internas" />
                </div>

                <div style={{ display: formNovoLanc.modo === 'parcelada' ? 'block' : 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  {formNovoLanc.modo === 'parcelada' ? (
                    <div className="form-group">
                      <label className="form-label">Valor da parcela (R$) *</label>
                      <InputMoeda value={parseFloat(formNovoLanc.valor) || 0} onChange={v => setFormNovoLanc(f => ({ ...f, valor: String(v) }))} placeholder="0,00" />
                    </div>
                  ) : (
                    <>
                      <div className="form-group">
                        <label className="form-label">Valor (R$) *</label>
                        <InputMoeda value={parseFloat(formNovoLanc.valor) || 0} onChange={v => setFormNovoLanc(f => ({ ...f, valor: String(v) }))} placeholder="0,00" />
                      </div>
                      {formNovoLanc.modo === 'fixa' ? (
                        <div className="form-group">
                          <label className="form-label">Dia do vencimento</label>
                          <input type="number" min={1} max={28} value={formNovoLanc.diaVencimento} onChange={e => setFormNovoLanc(f => ({ ...f, diaVencimento: e.target.value }))} />
                        </div>
                      ) : (
                        <div className="form-group">
                          <label className="form-label">Vencimento</label>
                          <input type="date" value={formNovoLanc.vencimento} onChange={e => setFormNovoLanc(f => ({ ...f, vencimento: e.target.value }))} />
                        </div>
                      )}
                    </>
                  )}
                </div>

                {formNovoLanc.modo === 'parcelada' && (
                  <div className="form-group">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <label className="form-label" style={{ margin: 0 }}>
                        {formNovoLanc.tipoParcelamento === 'quantidade' ? 'Total de parcelas' : 'Até quando'}
                      </label>
                      <button type="button" className="btn-ghost" style={{ fontSize: 11, padding: '2px 6px' }}
                        onClick={() => setFormNovoLanc(f => ({ ...f, tipoParcelamento: f.tipoParcelamento === 'quantidade' ? 'dataFim' : 'quantidade' }))}>
                        {formNovoLanc.tipoParcelamento === 'quantidade' ? 'usar data fim' : 'usar quantidade'}
                      </button>
                    </div>
                    {formNovoLanc.tipoParcelamento === 'quantidade' ? (
                      <input type="number" min={2} max={120} value={formNovoLanc.totalParcelas} onChange={e => setFormNovoLanc(f => ({ ...f, totalParcelas: e.target.value }))} />
                    ) : (
                      <input type="date" value={formNovoLanc.dataFim} onChange={e => setFormNovoLanc(f => ({ ...f, dataFim: e.target.value }))} />
                    )}
                  </div>
                )}
                {formNovoLanc.modo === 'parcelada' && (
                  <div className="form-group">
                    <label className="form-label">Data da 1ª parcela</label>
                    <input type="date" value={formNovoLanc.vencimento} onChange={e => setFormNovoLanc(f => ({ ...f, vencimento: e.target.value }))} />
                    <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                      Gera {formNovoLanc.totalParcelas || 0} parcelas de {fmt(parseFloat(formNovoLanc.valor) || 0)}, uma por mês.
                    </p>
                  </div>
                )}
                {formNovoLanc.modo === 'fixa' && (
                  <div className="form-group">
                    <label className="form-label">Data de início <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                    <input type="date" value={formNovoLanc.dataInicio} onChange={e => setFormNovoLanc(f => ({ ...f, dataInicio: e.target.value }))} />
                    <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>Repete todo mês até desativar.</p>
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" disabled={salvandoNovoLanc} onClick={() => setModalNovoLanc(null)}>Cancelar</button>
              <button className="btn-primary" disabled={salvandoNovoLanc} onClick={salvarNovoLancamento}>
                {salvandoNovoLanc ? <Loader2 size={14} style={{ animation: 'spin 0.7s linear infinite' }} /> : 'Criar lançamento'}
              </button>
            </div>
          </div>
        </div>
      )}

      {modalCategorias && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalCategorias(false)}>
          <div className="modal" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Categorias</h2>
              <button className="btn-ghost" onClick={() => { setModalCategorias(false); setMostrarFormCategoria(false); setEditandoCategoria(null); }}><X size={16} /></button>
            </div>
            <div className="modal-body">
              {!mostrarFormCategoria && (
                <button className="btn-primary" style={{ width: '100%', marginBottom: 16 }}
                  onClick={() => { setEditandoCategoria(null); setFormCat({ nome: '', tipo: 'ambos', icone: '🏷️' }); setMostrarFormCategoria(true); }}>
                  + Nova categoria
                </button>
              )}

              {mostrarFormCategoria && (
                <div style={{ background: 'var(--bg-3)', borderRadius: 8, padding: 14, marginBottom: 16 }}>
                  <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>{editandoCategoria ? 'Editar categoria' : 'Nova categoria'}</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <input value={formCat.nome} onChange={e => setFormCat(f => ({ ...f, nome: e.target.value }))} placeholder="Ex: Marketing" />
                    <div style={{ display: 'flex', gap: 8 }}>
                      <select style={{ flex: 1 }} value={formCat.tipo} onChange={e => setFormCat(f => ({ ...f, tipo: e.target.value }))}>
                        <option value="ambos">Pagar e Receber</option>
                        <option value="pagar">Só Pagar</option>
                        <option value="receber">Só Receber</option>
                      </select>
                      <select style={{ width: 80 }} value={formCat.icone} onChange={e => setFormCat(f => ({ ...f, icone: e.target.value }))}>
                        {ICONES_CATEGORIA.map(i => <option key={i} value={i}>{i}</option>)}
                      </select>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn-primary" style={{ flex: 1 }} onClick={() => editandoCategoria ? salvarEdicaoCategoria() : salvarCategoria()}>
                        {editandoCategoria ? 'Salvar alterações' : 'Adicionar'}
                      </button>
                      <button className="btn-secondary" onClick={() => { setEditandoCategoria(null); setMostrarFormCategoria(false); }}>Cancelar</button>
                    </div>
                  </div>
                </div>
              )}

              {categoriasTodas.length === 0 && !carregandoCategoriasTodas && (
                <button className="btn-secondary" style={{ width: '100%', marginBottom: 16 }} onClick={seedCategoriasPadrao}>
                  Usar categorias padrão
                </button>
              )}

              {categoriasTodas.length > 0 && (
                <div className="cat-tabs" style={{ marginBottom: 12 }}>
                  <button className={`cat-tab${filtroCatModal === 'todas' ? ' active' : ''}`} onClick={() => setFiltroCatModal('todas')}>Todas</button>
                  <button className={`cat-tab${filtroCatModal === 'pagar' ? ' active' : ''}`} onClick={() => setFiltroCatModal('pagar')}>A pagar</button>
                  <button className={`cat-tab${filtroCatModal === 'receber' ? ' active' : ''}`} onClick={() => setFiltroCatModal('receber')}>A receber</button>
                  <button className={`cat-tab${filtroCatModal === 'ambos' ? ' active' : ''}`} onClick={() => setFiltroCatModal('ambos')}>Ambos</button>
                </div>
              )}

              {carregandoCategoriasTodas ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '30px 0' }}><div className="layout-spinner" /></div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {categoriasTodas.filter(c => filtroCatModal === 'todas' || c.tipo === filtroCatModal).map(c => (
                    <div key={c.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 8 }}>
                      <span style={{ fontSize: 13 }}>{c.icone} {c.nome} <span style={{ color: 'var(--text-3)', fontSize: 11 }}>({c.tipo})</span></span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button className="btn-ghost" onClick={() => abrirEditarCategoria(c)}>Editar</button>
                        <button className="btn-ghost" style={{ color: 'var(--red)' }} onClick={() => excluirCategoria(c)}><Trash2 size={13} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalCategorias(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      {menuAberto && (
        <div className="modal-overlay" onClick={() => setMenuAberto(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span style={{ fontWeight: 600 }}>Menu</span>
              <button className="btn-ghost" onClick={() => setMenuAberto(false)}><X size={18} /></button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <button className="sidebar-link" onClick={() => { setMenuAberto(false); navigate('/ajuda?voltar=financeiro'); }}>
                <HelpCircle size={16} /> <span>Central de Ajuda</span>
              </button>
              <button className="sidebar-link" onClick={() => { setMenuAberto(false); navigate('/configuracoes?voltar=financeiro&secao=avisos'); }}>
                <Bell size={16} /> <span>Avisos no celular</span>
              </button>
              <button className="sidebar-link" onClick={() => { setMenuAberto(false); navigate('/configuracoes?voltar=financeiro'); }}>
                <Settings size={16} /> <span>Configurações</span>
              </button>
              <button className="sidebar-link" onClick={logout} style={{ marginTop: 8, color: 'var(--red)' }}>
                <LogOut size={16} /> <span>Sair ({usuario?.nome})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}