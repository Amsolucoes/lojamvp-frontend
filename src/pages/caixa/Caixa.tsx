import { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, Minus, Trash2, ShoppingCart, X, Check, User, Scissors, Printer, Gift } from 'lucide-react';
import { MiniaturaProduto } from '../../components/MiniaturaProduto';
import { lojaTemFotos } from '../../utils/fotoProduto';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { ItemVenda, FormaPagamento, Venda } from '../../types';
import { api } from '@/services/api';
import { useToast } from '../../context/ToastContext';
import { CupomNaoFiscal } from '../../components/CupomNaoFiscal';
import { ConfigCupom, lerConfigCupom, imprimirCupomNaoFiscal } from '../../utils/cupomConfig';
import { sufixoUnidade } from '../../utils/unidade';
import { InputMoeda } from '../../components/InputMoeda';
import './Caixa.css';
import { dataLocalISO } from '../../utils/data';

interface VariacaoItem {
  id: string;
  tamanho?: string;
  cor?: string;
  estoque: number;
}

interface Servico {
  id: string;
  nome: string;
  categoria: string;
  preco: number;
  duracaoMin: number;
  ativo: boolean;
}

interface OrigemVenda {
  id: string;
  nome: string;
  ordem: number;
}

interface ContaBancaria {
  id: string;
  nome: string;
}

interface Funcionario {
  id: string;
  nome: string;
}

interface MovimentoCaixaItem {
  id: string;
  tipo: 'entrada' | 'saida';
  valor: number;
  data: string;
  origemVendaId?: string | null;
  origemNome: string | null;
  observacao: string | null;
  contaBancariaId?: string | null;
}

interface AgendamentoPendente {
  id: string;
  servicoId: string;
  nomeServico: string;
  clienteId?: string;
  nomeCliente?: string;
  preco: number;
  dataHora: string;
}

// Item do carrinho — pode ser produto ou serviço
type CarrinhoItem = ItemVenda & {
  tipo: 'produto' | 'servico';
  servicoId?: string;
  agendamentoId?: string;
  estoqueDisp?: number;
  variacaoId?: string;
  variacaoLabel?: string;
  tipoVenda?: string;
  unidadeMedida?: string;
  incluidoPlano?: boolean;
  assinaturaId?: string;
  bonificacao?: boolean;     // brinde: preço zerado, só admin, exige cliente na venda
  precoOriginal?: number;    // preço antes de marcar como brinde (volta ao desmarcar)
};

// Chave única do item no carrinho (produto+variação ou serviço)
function itemKey(item: CarrinhoItem): string {
  return item.tipo === 'servico'
    ? `serv-${item.servicoId}-${item.agendamentoId ?? 'avulso'}`
    : `prod-${item.produtoId}-${item.variacaoId ?? 'sem'}`;
}

// Chave dos itens fracionados usada nos mapas de texto digitado (peso/valor)
function chaveFrac(produtoId: string, variacaoId: string | undefined): string {
  return `${produtoId}-${variacaoId ?? 'sem'}`;
}

const FORMAS: { value: FormaPagamento; label: string; icon: string }[] = [
  { value: 'dinheiro', label: 'Dinheiro',  icon: '💵' },
  { value: 'pix',      label: 'Pix',       icon: '⚡' },
  { value: 'credito',  label: 'Crédito',   icon: '💳' },
  { value: 'debito',   label: 'Débito',    icon: '🏦' },
  { value: 'carteira', label: 'Carteira',  icon: '👛' },   // compra agora, paga depois (fim do mês) — exige cliente
];

// Formas que realmente entram dinheiro na hora (a carteira não: o cliente paga depois)
const FORMAS_A_VISTA = FORMAS.filter(f => f.value !== 'carteira');

function fmt(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// Peso (kg/un. de medida) e valor em R$ do item fracionado, sincronizados:
// editar um recalcula o outro a partir do preço unitário do produto.
function CxFracionadoInputs({ item, qtdTexto, valorTexto, onQtd, onValor }: {
  item: CarrinhoItem;
  qtdTexto: string;
  valorTexto: number;
  onQtd: (v: string) => void;
  onValor: (v: number) => void;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <input
          type="text" inputMode="decimal"
          className="cx-preco-input"
          style={{ width: 80, textAlign: 'center' }}
          value={qtdTexto}
          placeholder="0,000"
          onChange={e => onQtd(e.target.value)} />
        <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{item.unidadeMedida}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span style={{ fontSize: 11, color: 'var(--text-3)' }}>ou R$</span>
        <InputMoeda value={valorTexto} onChange={onValor} placeholder="0,00" className="cx-preco-input" />
      </div>
    </div>
  );
}

function hojeStrMovimento() {
  return dataLocalISO();
}

export function Caixa() {
  const { produtos, clientes, registrarVenda, vendas, recarregar, temProdutos, temServicos, soServicos, temFinanceiro, temCupomNaoFiscal, temFuncionarios, nomeLoja, exibirFotoNoCaixa, fotosProdutoDisponivel } = useApp();
  // Foto na busca e no carrinho: opção da loja, e só se ela já tem alguma foto cadastrada
  const produtosComFoto = useMemo(
    () => (exibirFotoNoCaixa && fotosProdutoDisponivel && lojaTemFotos(produtos) ? new Map(produtos.map(p => [p.id, p])) : null),
    [produtos, exibirFotoNoCaixa, fotosProdutoDisponivel],
  );
  const navigate = useNavigate();
  const [cupomVenda, setCupomVenda] = useState<Venda | null>(null);
  const [modalCupom, setModalCupom] = useState(false);
  // Configuração da impressora de cupom (Configurações → Impressora de cupom), guardada neste computador
  const [cfgCupom, setCfgCupom] = useState<ConfigCupom>(() => lerConfigCupom());
  const [autoImprimir, setAutoImprimir] = useState(false);
  // Imprime assim que o cupom da venda recém-feita está na tela
  useEffect(() => {
    if (autoImprimir && cupomVenda) {
      setAutoImprimir(false);
      imprimirCupomNaoFiscal(cfgCupom.largura);
    }
  }, [autoImprimir, cupomVenda, cfgCupom.largura]);

  const { sucesso: toastSucesso, erro: toastErro } = useToast();
  const { usuario } = useAuth();
  const ehAdmin = usuario?.role === 'admin';   // só o administrador dá brinde

  // Carrinho
  const [carrinho, setCarrinho]       = useState<CarrinhoItem[]>([]);
  // Destaca por um instante a linha do produto recém-adicionado ao carrinho (tema claro)
  const [itemDestacado, setItemDestacado] = useState<string | null>(null);
  const destaqueTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function destacarItem(chave: string) {
    if (destaqueTimeoutRef.current) clearTimeout(destaqueTimeoutRef.current);
    setItemDestacado(chave);
    destaqueTimeoutRef.current = setTimeout(() => setItemDestacado(null), 1500);
  }
  useEffect(() => () => {
    if (destaqueTimeoutRef.current) clearTimeout(destaqueTimeoutRef.current);
  }, []);
  const [buscaProd, setBuscaProd]     = useState('');
  const [showProd, setShowProd]       = useState(false);
  const [desconto, setDesconto]       = useState(0);
  const [tipoDesc, setTipoDesc]       = useState<'reais' | 'pct'>('reais');
  const [formaPag, setFormaPag]       = useState<FormaPagamento>('pix');
  const [valorPago, setValorPago]     = useState(0);
  const [clienteId, setClienteId]     = useState('');
  const [buscaCli, setBuscaCli]       = useState('');
  const [showCli, setShowCli]         = useState(false);

  function hojeStr() {
    return dataLocalISO();
  }
  const [dataVenda, setDataVenda]     = useState(hojeStr());
  const [origens, setOrigens]         = useState<OrigemVenda[]>([]);
  const [origemVendaId, setOrigemVendaId] = useState('');
  const [modalOrigens, setModalOrigens] = useState(false);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [funcionarioId, setFuncionarioId] = useState('');

  const [modalMovimento, setModalMovimento] = useState(false);
  const [tipoMovimento, setTipoMovimento] = useState<'entrada' | 'saida'>('entrada');
  const [formMovimento, setFormMovimento] = useState({
    valor: 0, data: hojeStrMovimento(), origemVendaId: '', observacao: '', contaBancariaId: '',
  });
  const [contas, setContas] = useState<ContaBancaria[]>([]);
  const [salvandoMovimento, setSalvandoMovimento] = useState(false);
  const [salvandoVenda, setSalvandoVenda] = useState(false);
  const [editandoMovimentoId, setEditandoMovimentoId] = useState<string | null>(null);
  const [movimentosHoje, setMovimentosHoje] = useState<MovimentoCaixaItem[]>([]);
  const [confirmDelMovimento, setConfirmDelMovimento] = useState<MovimentoCaixaItem | null>(null);
  const [formOrigem, setFormOrigem]   = useState({ nome: '', ordem: 0, ativa: true });
  const [editandoOrigem, setEditandoOrigem] = useState<OrigemVenda | null>(null);
  const [confirmDelOrigem, setConfirmDelOrigem] = useState<OrigemVenda | null>(null);
  const buscaRef = useRef<HTMLInputElement>(null);
  const [variacoesDisponiveis, setVariacoesDisponiveis] = useState<{prodId: string; vars: VariacaoItem[]}[]>([]);
  const [modalVariacao, setModalVariacao] = useState<{prodId: string; nomeProd: string} | null>(null);
  const [modalVarTroca, setModalVarTroca] = useState<{prodId: string; nomeProd: string; vars: any[]} | null>(null);
  const [modalTroca, setModalTroca] = useState(false);
  const [trocaCliente, setTrocaCliente] = useState('');
  const [trocaBuscaCli, setTrocaBuscaCli] = useState('');
  const [trocaShowCli, setTrocaShowCli] = useState(false);
  const [devolvidos, setDevolvidos] = useState<any[]>([]);
  const [novos, setNovos] = useState<any[]>([]);
  const [trocaBuscaProd, setTrocaBuscaProd] = useState('');
  const [trocaTipo, setTrocaTipo] = useState<'devolvido' | 'novo'>('devolvido');
  const [trocaFormaPag, setTrocaFormaPag] = useState<FormaPagamento>('pix');
  const [trocaResultado, setTrocaResultado] = useState<any>(null);
  const [usarCredito, setUsarCredito] = useState(false);
  const [qtdTexto, setQtdTexto] = useState<Record<string, string>>({});
  // Valor em R$ digitado por item fracionado — permite vender "R$ 10 de erva
  // mate" em vez de digitar o peso; os dois campos ficam sincronizados.
  const [valorFracTexto, setValorFracTexto] = useState<Record<string, number>>({});

  // Serviços
  const [servicos, setServicos]       = useState<Servico[]>([]);
  const [buscaServ, setBuscaServ]     = useState('');
  const [showServ, setShowServ]       = useState(false);
  const buscaServRef = useRef<HTMLInputElement>(null);
  const [pendentes, setPendentes] = useState<AgendamentoPendente[]>([]);

  type PlanoCliente = {
    temPlano: boolean; assinaturaId?: string; servicosIncluidos: string[]; emDia: boolean;
    limiteUsosMes?: number | null; usosNoMes?: number; usosRestantes?: number | null;
    diaPermitido?: boolean; diasPermitidosTexto?: string; planoNome?: string;
  };
  const [planoCliente, setPlanoCliente] = useState<PlanoCliente | null>(null);

  useEffect(() => {
    if (!clienteId) { setPlanoCliente(null); return; }
    // A data da venda entra na regra dos dias da semana permitidos pelo plano
    api.get<any>(`/api/planos/cliente/${clienteId}${dataVenda ? `?data=${dataVenda}` : ''}`).then(setPlanoCliente).catch(() => setPlanoCliente(null));
  }, [clienteId, dataVenda]);

  // O plano cobre este serviço? Considera mensalidade em dia, dias da semana e limite de usos no mês
  // (já descontando os usos que estão no carrinho). Quando não cobre por regra do plano, devolve o motivo.
  function planoCobreServico(info: PlanoCliente | null | undefined, servId: string, usosNoCarrinho: number): { ok: boolean; motivo?: string } {
    if (!info?.temPlano || !info.emDia || !info.servicosIncluidos.includes(servId)) return { ok: false };
    if (info.diaPermitido === false) return { ok: false, motivo: `O plano só vale em: ${info.diasPermitidosTexto}. O serviço será cobrado normalmente.` };
    if (info.usosRestantes != null && info.usosRestantes - usosNoCarrinho <= 0)
      return { ok: false, motivo: `Limite de ${info.limiteUsosMes} uso(s) do plano neste mês atingido. O serviço será cobrado normalmente.` };
    return { ok: true };
  }

  function carregarPendentes() {
    api.get<AgendamentoPendente[]>('/api/agendamentos/pendentes-pagamento')
      .then(setPendentes)
      .catch(() => {});
  }

  useEffect(() => {
    if (!temServicos) return;
    carregarPendentes();
  }, [temServicos]);

  const [formas, setFormas] = useState<{forma: FormaPagamento; valor: number; parcelas?: number}[]>([
  { forma: 'dinheiro', valor: 0 }]);
  const [duasFormas, setDuasFormas] = useState(false);

  // Carteira (fiado): saldo/limite do cliente, buscados na hora para não depender da lista carregada no início
  const [carteiraCliente, setCarteiraCliente] = useState<{ saldo: number; limite: number | null; disponivel: number | null } | null>(null);

  useEffect(() => {
    if (!temServicos) return;
    api.get<Servico[]>('/api/servicos').then(s => setServicos(s.filter(x => x.ativo))).catch(() => {});
  }, [temServicos]);

  useEffect(() => {
    if (!temFuncionarios) return;
    api.get<Funcionario[]>('/api/funcionarios/ativos').then(setFuncionarios).catch(() => {});
  }, [temFuncionarios]);

  function carregarOrigens() {
    api.get<OrigemVenda[]>('/api/origens-venda').then(setOrigens).catch(() => {});
  }

  function carregarMovimentosHoje() {
    const hoje = hojeStrMovimento();
    api.get<MovimentoCaixaItem[]>(`/api/movimentos-caixa?de=${hoje}&ate=${hoje}`).then(setMovimentosHoje).catch(() => {});
  }

  useEffect(() => { carregarOrigens(); carregarMovimentosHoje(); }, []);
  useEffect(() => {
    if (!temFinanceiro) return;
    api.get<ContaBancaria[]>('/api/financeiro/contas').then(setContas).catch(() => {});
  }, [temFinanceiro]);

  const termoProd = buscaProd.trim();
  const prodsFiltrados = produtos.filter(p =>
    p.ativo &&
    (p.nome.toLowerCase().includes(termoProd.toLowerCase()) ||
     (p.codigoBarras?.includes(termoProd) ?? false) ||
     ((p as any).variacoes?.some((v: any) => v.ativo && v.codigoBarras?.includes(termoProd)) ?? false))
  );

  const servsFiltrados = servicos.filter(s =>
    s.nome.toLowerCase().includes(buscaServ.toLowerCase())
  );

  const cliFiltrados = clientes.filter(c =>
    c.nome.toLowerCase().includes(buscaCli.toLowerCase()) ||
    c.telefone.includes(buscaCli)
  );

  const clienteSel = clientes.find(c => c.id === clienteId);

  // Carteira: busca o saldo e o limite atuais do cliente quando a forma é escolhida
  useEffect(() => {
    if (!clienteId || !formas.some(f => f.forma === 'carteira')) { setCarteiraCliente(null); return; }
    let vivo = true;
    api.get<{ saldo: number; limite: number | null; disponivel: number | null }>(`/api/clientes/${clienteId}/carteira`)
      .then(r => { if (vivo) setCarteiraCliente({ saldo: r.saldo, limite: r.limite, disponivel: r.disponivel }); })
      .catch(() => { if (vivo) setCarteiraCliente(null); });
    return () => { vivo = false; };
  }, [clienteId, formas.some(f => f.forma === 'carteira')]);

  // Sem cliente não existe carteira: se o cliente for removido, a forma volta para dinheiro
  useEffect(() => {
    if (!clienteId) setFormas(prev => prev.some(f => f.forma === 'carteira') ? prev.map(f => f.forma === 'carteira' ? { ...f, forma: 'dinheiro' } : f) : prev);
  }, [clienteId]);

  // Subtotal, desconto, total
  const subtotal = carrinho.reduce((s, i) => s + i.subtotal, 0);
  const descontoVal = tipoDesc === 'pct'
    ? subtotal * (desconto / 100)
    : Math.min(desconto, subtotal);
  const creditoCliente = clienteSel?.creditoLoja ?? 0;
  const creditoUsado = usarCredito ? Math.min(creditoCliente, subtotal - descontoVal) : 0;
  const total = Math.max(0, subtotal - descontoVal - creditoUsado);
  const usaCarteira = formas.some(f => f.forma === 'carteira');
  const valorCarteira = formas.filter(f => f.forma === 'carteira').reduce((s, f) => s + (duasFormas ? f.valor : total), 0);
  const carteiraSaldoNovo = (carteiraCliente?.saldo ?? 0) + valorCarteira;
  const carteiraEstourou = usaCarteira && carteiraCliente?.limite != null && carteiraSaldoNovo > carteiraCliente.limite + 0.001;
  const troco = formaPag === 'dinheiro' && valorPago > 0
    ? Math.max(0, valorPago - total)
    : 0;

  async function handleBipeCodigoBarras(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    const codigo = buscaProd.trim();
    if (!codigo) return;

    // 1. Tenta bater com código do produto principal (sem variação)
    const prod = produtos.find(p => p.ativo && p.codigoBarras?.trim() === codigo);
    if (prod) {
      e.preventDefault();
      await addProduto(prod.id);
      buscaRef.current?.focus();
      return;
    }

    // 2. Tenta bater com código de alguma variação (tamanho/cor específicos)
    for (const p of produtos) {
      if (!p.ativo) continue;
      const variacao = (p as any).variacoes?.find((v: any) => v.ativo && v.codigoBarras?.trim() === codigo);
      if (variacao) {
        e.preventDefault();
        if (variacao.estoque <= 0) {
          toastErro(`Sem estoque para "${p.nome}" (${[variacao.tamanho, variacao.cor].filter(Boolean).join(' / ')}).`);
          return;
        }
        adicionarVariacaoPorCodigo(p, variacao);
        setBuscaProd('');
        setShowProd(false);
        buscaRef.current?.focus();
        return;
      }
    }
    // Não bateu exato com nenhum código — deixa o comportamento normal (dropdown/clique)
  }

  function adicionarVariacaoPorCodigo(prod: any, variacao: any) {
    const label = [variacao.tamanho, variacao.cor].filter(Boolean).join(' / ');
    setCarrinho(prev => {
      const existe = prev.find(i => i.tipo === 'produto' && i.produtoId === prod.id && i.variacaoId === variacao.id);
      if (existe) {
        if (existe.quantidade >= variacao.estoque) return prev;
        return prev.map(i => i === existe
          ? { ...i, quantidade: i.quantidade + 1, subtotal: (i.quantidade + 1) * i.precoUnitario }
          : i
        );
      }
      return [...prev, {
        tipo: 'produto',
        produtoId: prod.id,
        nomeProduto: prod.nome + (label ? ` (${label})` : ''),
        quantidade: 1,
        precoUnitario: prod.precoVenda,
        subtotal: prod.precoVenda,
        estoqueDisp: variacao.estoque,
        variacaoId: variacao.id,
        variacaoLabel: label || undefined,
        tipoVenda: prod.tipoVenda,
        unidadeMedida: prod.unidadeMedida,
      } as CarrinhoItem];
    });
    destacarItem(`prod-${prod.id}-${variacao.id}`);
  }

  async function addProduto(prodId: string) {
    const prod = produtos.find(p => p.id === prodId);
    if (!prod) return;

    // Limpa a busca assim que o produto é escolhido (clique ou código de barras)
    setBuscaProd('');
    setShowProd(false);

    // Produto sem estoque aparece na busca, mas não entra no carrinho
    if (prod.estoque <= 0) {
      toastErro(`Sem estoque para "${prod.nome}".`);
      return;
    }

    // Busca variações
    try {
      const vars = await api.get<any[]>(`/api/produtos/${prodId}/variacoes`);
      if (vars.length > 0) {
        setVariacoesDisponiveis(prev => {
          const existe = prev.find(v => v.prodId === prodId);
          if (existe) return prev;
          return [...prev, { prodId, vars: vars.filter(v => v.ativo && v.estoque > 0) }];
        });
        setModalVariacao({ prodId, nomeProd: prod.nome });
        setBuscaProd('');
        setShowProd(false);
        return;
      }
    } catch {}

    // Sem variações — adiciona direto
    adicionarAoCarrinho(prodId, prod, null, null, null);
  }

  function addServico(servId: string) {
    const serv = servicos.find(s => s.id === servId);
    if (!serv) return;

    const usosNoCarrinho = carrinho.filter(i => i.tipo === 'servico' && i.incluidoPlano).reduce((t, i) => t + i.quantidade, 0);
    const cobertura = planoCobreServico(planoCliente, servId, usosNoCarrinho);
    if (cobertura.motivo) toastErro(cobertura.motivo);
    const incluido = cobertura.ok;
    const preco = incluido ? 0 : serv.preco;
    const assinaturaId = incluido ? planoCliente?.assinaturaId : undefined;

    setCarrinho(prev => {
      // Serviço incluso no plano sempre entra em linha própria: cada uso conta no limite do mês
      const existe = prev.find(i => i.tipo === 'servico' && i.servicoId === servId && !!i.incluidoPlano === incluido && !incluido);
      if (existe) {
        const novaQtd = existe.quantidade + 1;
        return prev.map(i => i.tipo === 'servico' && i.servicoId === servId
          ? { ...i, quantidade: novaQtd, subtotal: novaQtd * i.precoUnitario }
          : i
        );
      }
      return [...prev, {
        tipo: 'servico',
        servicoId: serv.id,
        nomeProduto: serv.nome,
        quantidade: 1,
        precoUnitario: preco,
        subtotal: preco,
        incluidoPlano: incluido,
        assinaturaId,
      } as CarrinhoItem];
    });
    setBuscaServ('');
    setShowServ(false);
  }

  async function puxarPendente(p: AgendamentoPendente) {
    if (p.clienteId) setClienteId(p.clienteId);

    const existeNoCarrinho = carrinho.find(i => i.tipo === 'servico' && i.agendamentoId === p.id);
    if (existeNoCarrinho) return;

    let incluido = false;
    let assinaturaIdInfo: string | undefined;
    if (p.clienteId) {
      try {
        const info = await api.get<any>(`/api/planos/cliente/${p.clienteId}${dataVenda ? `?data=${dataVenda}` : ''}`);
        const usosNoCarrinho = carrinho.filter(i => i.tipo === 'servico' && i.incluidoPlano).reduce((t, i) => t + i.quantidade, 0);
        const cobertura = planoCobreServico(info, p.servicoId, usosNoCarrinho);
        if (cobertura.motivo) toastErro(cobertura.motivo);
        incluido = cobertura.ok;
        assinaturaIdInfo = incluido ? info.assinaturaId : undefined;
      } catch {}
    }
    const preco = incluido ? 0 : p.preco;

    setCarrinho(prev => [...prev, {
      tipo: 'servico',
      servicoId: p.servicoId,
      agendamentoId: p.id,
      nomeProduto: p.nomeServico,
      quantidade: 1,
      precoUnitario: preco,
      subtotal: preco,
      incluidoPlano: incluido,
      assinaturaId: assinaturaIdInfo,
    } as CarrinhoItem]);
  }

  async function addProdutoTroca(prodId: string) {
    const prod = produtos.find(p => p.id === prodId);
    if (!prod) return;

    try {
      const vars = await api.get<any[]>(`/api/produtos/${prodId}/variacoes`);
      if (vars.length > 0) {
        setModalVarTroca({ prodId, nomeProd: prod.nome, vars: vars.filter(v => v.ativo) });
        setTrocaBuscaProd('');
        return;
      }
    } catch {}

    // Sem variação
    const item = { produtoId: prod.id, nomeProduto: prod.nome, variacaoId: null, quantidade: 1, precoUnitario: prod.precoVenda, voltaEstoque: true };
    if (trocaTipo === 'devolvido') setDevolvidos(prev => [...prev, item]);
    else setNovos(prev => [...prev, item]);
    setTrocaBuscaProd('');
  }

  function addVariacaoTroca(v: any) {
    if (!modalVarTroca) return;
    const prod = produtos.find(p => p.id === modalVarTroca.prodId);
    const label = [v.tamanho, v.cor].filter(Boolean).join(' / ');
    const item = {
      produtoId: modalVarTroca.prodId,
      nomeProduto: modalVarTroca.nomeProd + (label ? ` (${label})` : ''),
      variacaoId: v.id,
      quantidade: 1,
      precoUnitario: prod?.precoVenda ?? 0,
      voltaEstoque: true,
    };
    if (trocaTipo === 'devolvido') setDevolvidos(prev => [...prev, item]);
    else setNovos(prev => [...prev, item]);
    setModalVarTroca(null);
  }

  function adicionarAoCarrinho(
  prodId: string, prod: any,
  variacaoId: string | null,
  tamanho: string | null,
  cor: string | null
  ) {
    const estoqueDisp = variacaoId
      ? (variacoesDisponiveis.find(v => v.prodId === prodId)?.vars.find(v => v.id === variacaoId)?.estoque ?? 0)
      : prod.estoque;

    const label = [tamanho, cor].filter(Boolean).join(' / ');

    setCarrinho(prev => {
      const existe = prev.find(i => i.tipo === 'produto' && i.produtoId === prodId && i.variacaoId === (variacaoId ?? undefined));
      if (existe) {
        if (existe.quantidade >= estoqueDisp) return prev;
        return prev.map(i => i === existe
          ? { ...i, quantidade: i.quantidade + 1, subtotal: (i.quantidade + 1) * i.precoUnitario }
          : i
        );
      }
      const ehFracionado = prod.tipoVenda === 'fracionado';
      const qtdInicial = ehFracionado ? 0 : 1;
      return [...prev, {
        tipo: 'produto',
        produtoId: prodId,
        nomeProduto: prod.nome + (label ? ` (${label})` : ''),
        quantidade: qtdInicial,
        precoUnitario: prod.precoVenda,
        subtotal: qtdInicial * prod.precoVenda,
        estoqueDisp,
        variacaoId: variacaoId ?? undefined,
        variacaoLabel: label || undefined,
        tipoVenda: prod.tipoVenda,
        unidadeMedida: prod.unidadeMedida,
      } as CarrinhoItem];
    });
    setModalVariacao(null);
    destacarItem(`prod-${prodId}-${variacaoId ?? 'sem'}`);
  }

  function setQtdFracionada(prodId: string, variacaoId: string | undefined, valor: string) {
    // Permite só dígitos e uma vírgula/ponto
    const limpo = valor.replace(/[^\d.,]/g, '');
    const chave = chaveFrac(prodId, variacaoId);
    setQtdTexto(prev => ({ ...prev, [chave]: limpo }));

    const num = limpo === '' ? 0 : parseFloat(limpo.replace(',', '.'));
    const q = isNaN(num) ? 0 : num;
    const item = carrinho.find(i => i.tipo === 'produto' && i.produtoId === prodId && i.variacaoId === variacaoId);
    setValorFracTexto(prev => ({ ...prev, [chave]: q * (item?.precoUnitario ?? 0) }));
    setCarrinho(prev => prev.map(i => {
      if (i.tipo !== 'produto' || i.produtoId !== prodId || i.variacaoId !== variacaoId) return i;
      return { ...i, quantidade: q, subtotal: q * i.precoUnitario };
    }));
  }

  // Vender por valor em R$ (ex: "R$ 10 de erva mate a R$ 22/kg") — calcula o
  // peso automaticamente a partir do preço unitário do produto.
  function setValorFracionado(prodId: string, variacaoId: string | undefined, valorReais: number) {
    const chave = chaveFrac(prodId, variacaoId);
    const item = carrinho.find(i => i.tipo === 'produto' && i.produtoId === prodId && i.variacaoId === variacaoId);
    const preco = item?.precoUnitario ?? 0;
    // Quantidade em precisão total (não arredondada) — assim peso × preço
    // continua batendo com o valor digitado, mesmo se algo recalcular o
    // subtotal a partir da quantidade (ex: o backend, ao salvar a venda).
    const qPreciso = preco > 0 ? valorReais / preco : 0;
    const qExibido = Math.round(qPreciso * 1000) / 1000;

    setValorFracTexto(prev => ({ ...prev, [chave]: valorReais }));
    setQtdTexto(prev => ({ ...prev, [chave]: qExibido > 0 ? qExibido.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) : '' }));
    setCarrinho(prev => prev.map(i => {
      if (i.tipo !== 'produto' || i.produtoId !== prodId || i.variacaoId !== variacaoId) return i;
      return { ...i, quantidade: qPreciso, subtotal: valorReais };
    }));
  }

  function alterarQtd(item: CarrinhoItem, delta: number) {
    const key = itemKey(item);
    setCarrinho(prev => prev
      .map(i => {
        if (itemKey(i) !== key) return i;
        const novaQtd = i.quantidade + delta;
        if (novaQtd <= 0) return null as unknown as CarrinhoItem;
        if (i.tipo === 'produto' && i.estoqueDisp !== undefined && novaQtd > i.estoqueDisp) return i;
        return { ...i, quantidade: novaQtd, subtotal: novaQtd * i.precoUnitario };
      })
      .filter(Boolean)
    );
  }

  function removerItem(item: CarrinhoItem) {
    const key = itemKey(item);
    setCarrinho(prev => prev.filter(i => itemKey(i) !== key));
  }

  // Marca/desmarca um produto como brinde (bonificação): o preço vai a zero e volta ao original ao desmarcar
  function alternarBrinde(item: CarrinhoItem) {
    const key = itemKey(item);
    setCarrinho(prev => prev.map(i => {
      if (itemKey(i) !== key) return i;
      if (i.bonificacao) {
        const preco = i.precoOriginal ?? 0;
        return { ...i, bonificacao: false, precoUnitario: preco, subtotal: i.quantidade * preco, precoOriginal: undefined };
      }
      return { ...i, bonificacao: true, precoOriginal: i.precoUnitario, precoUnitario: 0, subtotal: 0 };
    }));
  }

  // Brinde só faz sentido em produto vendido por unidade (o fracionado é cobrado por peso/valor; o kit não entra como brinde)
  function podeSerBrinde(item: CarrinhoItem) {
    return ehAdmin && item.tipo === 'produto' && item.tipoVenda !== 'fracionado' && item.tipoVenda !== 'kit';
  }

  function editarPreco(item: CarrinhoItem, novoPreco: number) {
    if (item.bonificacao) return;   // brinde não tem preço
    const key = itemKey(item);
    setCarrinho(prev => prev.map(i =>
      itemKey(i) === key
        ? { ...i, precoUnitario: novoPreco, subtotal: i.quantidade * novoPreco }
        : i
    ));
    // Mantém o campo "valor em R$" do fracionado sincronizado com o novo preço
    if (item.tipo === 'produto' && item.tipoVenda === 'fracionado') {
      const chave = chaveFrac(item.produtoId!, item.variacaoId);
      setValorFracTexto(prev => ({ ...prev, [chave]: item.quantidade * novoPreco }));
    }
  }

  async function confirmarTroca() {
    if (!trocaCliente) { toastErro('Selecione o cliente da troca.'); return; }
    if (devolvidos.length === 0) { toastErro('Adicione ao menos um produto devolvido.'); return; }
    if (novos.length === 0) { toastErro('Adicione ao menos um produto novo.'); return; }

    try {
      const totDev  = devolvidos.reduce((s, i) => s + i.quantidade * i.precoUnitario, 0);
      const totNovo = novos.reduce((s, i) => s + i.quantidade * i.precoUnitario, 0);
      const dif = totNovo - totDev;

      const payload = {
        clienteId: trocaCliente,
        devolvidos: devolvidos.map(i => ({
          produtoId: i.produtoId,
          nomeProduto: i.nomeProduto,
          variacaoId: i.variacaoId ?? null,
          quantidade: i.quantidade,
          precoUnitario: i.precoUnitario,
          voltaEstoque: i.voltaEstoque,
        })),
        novos: novos.map(i => ({
          produtoId: i.produtoId,
          nomeProduto: i.nomeProduto,
          variacaoId: i.variacaoId ?? null,
          quantidade: i.quantidade,
          precoUnitario: i.precoUnitario,
          voltaEstoque: false,
        })),
        formaPagamento: dif > 0 ? trocaFormaPag : null,
      };

      const res = await api.post<any>('/api/trocas', payload);
      setTrocaResultado(res);
      await recarregar();
      toastSucesso('Troca realizada com sucesso!');
    } catch (e) {
      toastErro('Erro ao processar troca: ' + (e as Error).message);
    }
  }

  function abrirNovaOrigem() {
    setEditandoOrigem(null);
    setFormOrigem({ nome: '', ordem: 0, ativa: true });
  }

  function abrirEditarOrigem(o: OrigemVenda) {
    setEditandoOrigem(o);
    setFormOrigem({ nome: o.nome, ordem: o.ordem, ativa: true });
  }

  async function salvarOrigem() {
    if (!formOrigem.nome.trim()) { toastErro('Digite o nome da origem.'); return; }
    try {
      if (editandoOrigem) await api.put(`/api/origens-venda/${editandoOrigem.id}`, formOrigem);
      else await api.post('/api/origens-venda', formOrigem);
      carregarOrigens();
      abrirNovaOrigem();
      toastSucesso('Origem salva!');
    } catch (e) {
      toastErro((e as Error).message);
    }
  }

  async function excluirOrigem() {
    if (!confirmDelOrigem) return;
    try {
      const res = await api.delete<any>(`/api/origens-venda/${confirmDelOrigem.id}`);
      carregarOrigens();
      setConfirmDelOrigem(null);
      toastSucesso(res?.mensagem ?? 'Origem removida.');
    } catch (e) {
      toastErro((e as Error).message);
    }
  }

  async function usarOrigensPadrao() {
    try {
      await api.post('/api/origens-venda/seed-padrao', {});
      carregarOrigens();
      toastSucesso('Origens padrão criadas!');
    } catch (e) {
      toastErro((e as Error).message);
    }
  }

  function abrirModalMovimento(tipo: 'entrada' | 'saida') {
    setEditandoMovimentoId(null);
    setTipoMovimento(tipo);
    setFormMovimento({ valor: 0, data: hojeStrMovimento(), origemVendaId: '', observacao: '', contaBancariaId: '' });
    setModalMovimento(true);
  }

  function abrirEditarMovimento(m: MovimentoCaixaItem) {
    setEditandoMovimentoId(m.id);
    setTipoMovimento(m.tipo);
    setFormMovimento({
      valor: m.valor,
      data: m.data.slice(0, 10),
      origemVendaId: m.origemVendaId ?? '',
      observacao: m.observacao ?? '',
      contaBancariaId: m.contaBancariaId ?? '',
    });
    setModalMovimento(true);
  }

  async function salvarMovimento() {
    if (formMovimento.valor <= 0) { toastErro('Informe um valor maior que zero.'); return; }
    setSalvandoMovimento(true);
    try {
      const payload = {
        tipo: tipoMovimento,
        valor: formMovimento.valor,
        data: formMovimento.data,
        origemVendaId: formMovimento.origemVendaId || null,
        observacao: formMovimento.observacao.trim() || null,
        contaBancariaId: formMovimento.contaBancariaId || null,
      };
      if (editandoMovimentoId) {
        await api.put(`/api/movimentos-caixa/${editandoMovimentoId}`, payload);
        toastSucesso('Movimento atualizado!');
      } else {
        await api.post('/api/movimentos-caixa', payload);
        toastSucesso(tipoMovimento === 'entrada' ? 'Entrada registrada!' : 'Sangria registrada!');
      }
      setModalMovimento(false);
      carregarMovimentosHoje();
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setSalvandoMovimento(false);
    }
  }

  async function excluirMovimento() {
    if (!confirmDelMovimento) return;
    try {
      await api.delete(`/api/movimentos-caixa/${confirmDelMovimento.id}`);
      toastSucesso('Movimento excluído.');
      setConfirmDelMovimento(null);
      carregarMovimentosHoje();
    } catch (e) {
      toastErro((e as Error).message);
    }
  }

  async function finalizarVenda() {
    if (carrinho.length === 0) { toastErro('Adicione produtos ou serviços ao carrinho.'); return; }
    if (salvandoVenda) return; // evita duplo clique gerando 2 vendas
    setSalvandoVenda(true);
    try {
      const venda = {
        itens: carrinho.map(item => ({
          produtoId:     item.tipo === 'produto' ? item.produtoId : null,
          servicoId:     item.tipo === 'servico' ? item.servicoId : null,
          agendamentoId: item.agendamentoId ?? null,
          assinaturaId:  item.assinaturaId ?? null,
          nomeProduto:   item.nomeProduto,
          quantidade:    item.quantidade,
          precoUnitario: item.precoUnitario,
          subtotal:      item.subtotal,
          variacaoId:    item.variacaoId ?? null,
          bonificacao:   item.bonificacao ? true : undefined,
        })),
        clienteId:      clienteId || undefined,
        nomeCliente:    clienteSel?.nome,
        total:          subtotal,
        desconto:       descontoVal,
        totalFinal:     total,
        creditoUsado:   creditoUsado > 0 ? creditoUsado : null,
        dataVenda:      dataVenda || undefined,
        origemVendaId:  origemVendaId || null,
        funcionarioId:  funcionarioId || null,
        formaPagamento: formas[0].forma,
        parcelas:       formas[0].parcelas ?? 1,
        formasPagamento: JSON.stringify(formas.map(f => ({ forma: f.forma, valor: duasFormas ? f.valor : total, parcelas: f.parcelas ?? 1 }))),
        troco: formas[0].forma === 'dinheiro' && !duasFormas && valorPago > 0
          ? Math.max(0, valorPago - total)
          : undefined,
      } as any;

      const trocoVenda = formas[0].forma === 'dinheiro' && !duasFormas && valorPago > 0
        ? Math.max(0, valorPago - total)
        : 0;

      const nomeClienteCarteira = clienteSel?.nome;
      const naCarteira = valorCarteira;
      const vendaCriada = await registrarVenda(venda);
      await recarregar(true);
      carregarPendentes();
      toastSucesso(
        naCarteira > 0
          ? `Venda registrada! ${fmt(naCarteira)} na carteira de ${nomeClienteCarteira}.`
          : trocoVenda > 0
            ? `Venda registrada! Troco: ${fmt(trocoVenda)}`
            : `Venda registrada! ${fmt(total)}`
      );
      if (temCupomNaoFiscal) {
        const cfg = lerConfigCupom();
        setCfgCupom(cfg);
        setCupomVenda(vendaCriada);
        // Impressão automática (Configurações → Impressora de cupom): imprime direto, sem perguntar
        if (cfg.imprimirAutomatico) setAutoImprimir(true);
        else setModalCupom(true);
      }
      limpar();
    } catch (e) {
      toastErro('Erro ao registrar venda: ' + (e as Error).message);
    } finally {
      setSalvandoVenda(false);
    }
  }

  function imprimirCupom() {
    // Fecha o modal antes de imprimir — enquanto ele está aberto, o body fica
    // com position:fixed (trava de scroll por trás de modal).
    setModalCupom(false);
    imprimirCupomNaoFiscal(cfgCupom.largura);
  }

  function limpar() {
    setCarrinho([]);
    setClienteId('');
    setBuscaCli('');
    setBuscaProd('');
    setBuscaServ('');
    setDesconto(0);
    setValorPago(0);
    setFormas([{ forma: 'dinheiro', valor: 0 }]);
    setDuasFormas(false);
    setUsarCredito(false);
    setDataVenda(hojeStr());
    setOrigemVendaId('');
    setFuncionarioId('');
  }

  // Vendas do dia
  const hoje = new Date().toDateString();
  const vendasHoje = vendas.filter(v => new Date(v.criadaEm).toDateString() === hoje);
  const totalDia   = vendasHoje.reduce((s, v) => s + v.totalFinal, 0);
  const totalFormas = formas.reduce((s, f) => s + f.valor, 0);

  // Em dinheiro (forma única), exige valor recebido suficiente pra cobrir o
  // total antes de liberar o botão — senão a venda fechava sem troco calculado.
  const podeFinalizar = carrinho.length > 0 &&
  (!usaCarteira || (!!clienteId && !carteiraEstourou)) &&
  (duasFormas
    ? Math.abs(totalFormas - total) < 0.01
    : formas[0].forma !== undefined && (formas[0].forma !== 'dinheiro' || valorPago >= total));

  return (
    <div className="page caixa-page">
      {/* Coluna esquerda — produtos/serviços + carrinho */}
      <div className="caixa-left">
        <div className="page-header" style={{ marginBottom: 16 }}>
          <div>
            <h1 className="page-title">Caixa</h1>
            <p className="page-subtitle">
              Hoje: {fmt(totalDia)} em {vendasHoje.length} venda(s)
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn-secondary" style={{ color: 'var(--green)' }} onClick={() => abrirModalMovimento('entrada')}>
              ⬆️ Entrada
            </button>
            <button className="btn-secondary" style={{ color: 'var(--red)' }} onClick={() => abrirModalMovimento('saida')}>
              ⬇️ Sangria
            </button>
            {temProdutos && (
              <button className="btn-secondary" onClick={() => setModalTroca(true)}>
                🔄 Troca
              </button>
            )}
            {temCupomNaoFiscal && cupomVenda && (
              <button className="btn-ghost" onClick={() => { setCfgCupom(lerConfigCupom()); setModalCupom(true); }}
                title="Imprimir de novo o cupom da última venda">
                <Printer size={14} style={{ verticalAlign: -2 }} /> Último cupom
              </button>
            )}
            {carrinho.length > 0 && (
              <button className="btn-ghost" onClick={limpar} style={{ color: 'var(--red)' }}>
                <Trash2 size={14} style={{ verticalAlign: -2 }} /> Limpar
              </button>
            )}
          </div>
        </div>

        {movimentosHoje.length > 0 && (
          <div className="card" style={{ marginBottom: 8, padding: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 8 }}>
              ↕️ Movimentos de hoje
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {movimentosHoje.map(m => (
                <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', border: '1px solid var(--border)', borderRadius: 6 }}>
                  <div>
                    <span style={{ fontSize: 13, color: m.tipo === 'entrada' ? 'var(--green)' : 'var(--red)', fontWeight: 600 }}>
                      {m.tipo === 'entrada' ? '+' : '-'}{fmt(m.valor)}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--text-3)', marginLeft: 8 }}>
                      {m.observacao || (m.tipo === 'entrada' ? 'Entrada' : 'Sangria')}{m.origemNome ? ` · ${m.origemNome}` : ''}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button className="btn-ghost" style={{ fontSize: 11 }} onClick={() => abrirEditarMovimento(m)}>Editar</button>
                    <button className="btn-ghost" style={{ fontSize: 11, color: 'var(--red)' }} onClick={() => setConfirmDelMovimento(m)}><Trash2 size={13} /></button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Busca de produto */}
        {temProdutos && (
          <div className="cx-busca-wrap">
            <div className="search-wrap" style={{ flex: 1 }}>
              <Search size={14} className="search-icon" />
              <input
                ref={buscaRef}
                className="search-input"
                placeholder="Nome ou código de barras..."
                value={buscaProd}
                onChange={e => { setBuscaProd(e.target.value); setShowProd(true); }}
                onFocus={() => setShowProd(true)}
                onBlur={() => setTimeout(() => setShowProd(false), 150)}
                onKeyDown={handleBipeCodigoBarras}
              />
            </div>
            {showProd && buscaProd && (
              <div className="cx-dropdown">
                {prodsFiltrados.length === 0 ? (
                  <div className="cx-dropdown-empty">Nenhum produto encontrado</div>
                ) : prodsFiltrados.slice(0, 8).map(p => (
                  <button key={p.id} className="cx-dropdown-item" style={p.estoque <= 0 ? { opacity: 0.6 } : undefined} onMouseDown={() => addProduto(p.id)}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {produtosComFoto && <MiniaturaProduto miniUrl={p.fotoMiniaturaUrl} nome={p.nome} tamanho={44} />}
                      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div className="cx-drop-nome">{p.nome}</div>
                      <div className="cx-drop-info">
                        <span className="badge badge-accent" style={{ fontSize: 10 }}>{p.categoria}</span>
                        {p.estoque <= 0 && <span className="badge badge-red" style={{ fontSize: 10 }}>Sem estoque</span>}
                        <span style={{ color: 'var(--text-3)', fontSize: 12 }}>
                          {p.tipoVenda === 'fracionado'
                            ? `${p.estoque.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${p.unidadeMedida}`
                            : `${p.estoque} ${sufixoUnidade(p.tipoVenda, p.estoque)}`}
                        </span>
                        <span style={{ fontWeight: 600, color: 'var(--accent)' }}>
                          {fmt(p.precoVenda)}{p.tipoVenda === 'fracionado' ? `/${p.unidadeMedida}` : p.tipoVenda === 'par' ? '/par' : ''}
                        </span>
                      </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Busca de serviço — botão/campo separado */}
        {temServicos && (
          <div className="cx-busca-wrap" style={{ marginTop: temProdutos ? 8 : 0 }}>
            <div className="search-wrap" style={{ flex: 1 }}>
              <Scissors size={14} className="search-icon" />
              <input
                ref={buscaServRef}
                className="search-input"
                placeholder="Adicionar serviço..."
                value={buscaServ}
                onChange={e => { setBuscaServ(e.target.value); setShowServ(true); }}
                onFocus={() => setShowServ(true)}
                onBlur={() => setTimeout(() => setShowServ(false), 150)}
              />
            </div>
            {showServ && (
              <div className="cx-dropdown">
                {servsFiltrados.length === 0 ? (
                  <div className="cx-dropdown-empty">
                    {servicos.length === 0 ? 'Nenhum serviço cadastrado' : 'Nenhum serviço encontrado'}
                  </div>
                ) : servsFiltrados.slice(0, 8).map(s => (
                  <button key={s.id} className="cx-dropdown-item" onMouseDown={() => addServico(s.id)}>
                    <div className="cx-drop-nome">{s.nome}</div>
                    <div className="cx-drop-info">
                      <span className="badge badge-accent" style={{ fontSize: 10 }}>{s.categoria}</span>
                      <span style={{ color: 'var(--text-3)', fontSize: 12 }}>{s.duracaoMin} min</span>
                      <span style={{ fontWeight: 600, color: 'var(--accent)' }}>{fmt(s.preco)}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {temServicos && pendentes.length > 0 && (
          <div className="card" style={{ marginTop: 8, padding: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 8 }}>
              ✅ Concluídos aguardando pagamento ({pendentes.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {pendentes.map(p => {
                const jaNoCarrinho = carrinho.some(i => i.tipo === 'servico' && i.agendamentoId === p.id);
                return (
                  <button key={p.id} className="cx-dropdown-item" disabled={jaNoCarrinho}
                    style={{ opacity: jaNoCarrinho ? 0.5 : 1, textAlign: 'left', border: '1px solid var(--border)', borderRadius: 6 }}
                    onClick={() => puxarPendente(p)}>
                    <div className="cx-drop-nome">{p.nomeServico}{p.nomeCliente ? ` — ${p.nomeCliente}` : ''}</div>
                    <div className="cx-drop-info">
                      <span style={{ color: 'var(--text-3)', fontSize: 12 }}>
                        {new Date(p.dataHora).toLocaleDateString('pt-BR')}
                      </span>
                      <span style={{ fontWeight: 600, color: 'var(--accent)' }}>{fmt(p.preco)}</span>
                      {jaNoCarrinho && <span className="badge badge-green" style={{ fontSize: 10 }}>No carrinho</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Carrinho */}
        <div className="card cx-carrinho">
          {carrinho.length === 0 ? (
            <div className="empty" style={{ padding: '40px 0' }}>
              <ShoppingCart size={32} />
              <p>Carrinho vazio</p>
              <p style={{ fontSize: 12 }}>
                {temProdutos && temServicos
                  ? 'Busque um produto ou serviço acima para adicionar'
                  : temServicos
                  ? 'Busque um serviço acima para adicionar'
                  : 'Busque um produto acima para adicionar'}
              </p>
            </div>
          ) : (
            <>
              {carrinho.some(i => i.bonificacao) && !clienteId && (
                <div className="badge badge-yellow" style={{ display: 'block', marginBottom: 8, padding: '6px 10px', fontSize: 12, whiteSpace: 'normal' }}>
                  🎁 Sem cliente escolhido, o brinde fica como Sem cadastro. Escolha o cliente ao lado para registrar no cadastro dele.
                </div>
              )}

              {/* Tabela — desktop */}
              <div className="table-wrap cx-table-desktop">
                <table>
                  <thead>
                    <tr>
                      <th>Item</th><th>Preço unit.</th><th>Qtd</th><th>Subtotal</th><th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {carrinho.map(item => (
                      <tr key={itemKey(item)} className={itemKey(item) === itemDestacado ? 'cx-item-destacado' : undefined}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            {item.tipo === 'produto' && produtosComFoto && <MiniaturaProduto miniUrl={produtosComFoto.get(item.produtoId)?.fotoMiniaturaUrl} nome={item.nomeProduto} tamanho={36} />}
                            {item.tipo === 'servico' && <Scissors size={12} style={{ color: 'var(--accent)', flexShrink: 0 }} />}
                            <div style={{ fontWeight: 500 }}>{item.nomeProduto}</div>
                            {item.incluidoPlano && <span className="badge badge-green" style={{ fontSize: 10 }}>Incluso no plano</span>}
                          </div>
                          {item.tipo === 'produto' && (
                            <div style={{ fontSize: 11, color: 'var(--text-3)' }}>
                              estoque: {item.tipoVenda === 'fracionado'
                                ? `${(item.estoqueDisp ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${item.unidadeMedida}`
                                : `${item.estoqueDisp ?? 0} ${sufixoUnidade(item.tipoVenda, item.estoqueDisp ?? 0)}`}
                            </div>
                          )}
                          {item.tipo === 'produto' && item.tipoVenda === 'fracionado' && item.quantidade > 0 && (
                            <div style={{ fontSize: 11, color: 'var(--text-3)' }}>
                              {fmt(item.precoUnitario)}/{item.unidadeMedida} × {item.quantidade.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 3 })} = {fmt(item.subtotal)}
                            </div>
                          )}
                        </td>
                        <td>
                          {item.bonificacao ? (
                            <span className="badge badge-green" style={{ fontSize: 11 }}>🎁 Brinde</span>
                          ) : (
                            <input className="cx-preco-input" type="number" min={0} step={0.01}
                              value={item.precoUnitario}
                              onChange={e => editarPreco(item, +e.target.value)} />
                          )}
                        </td>
                        <td>
                          {item.tipo === 'produto' && item.tipoVenda === 'fracionado' ? (
                            <CxFracionadoInputs
                              item={item}
                              qtdTexto={qtdTexto[chaveFrac(item.produtoId!, item.variacaoId)] ?? ''}
                              valorTexto={valorFracTexto[chaveFrac(item.produtoId!, item.variacaoId)] ?? 0}
                              onQtd={v => setQtdFracionada(item.produtoId!, item.variacaoId, v)}
                              onValor={v => setValorFracionado(item.produtoId!, item.variacaoId, v)} />
                          ) : (
                            <div className="cx-qtd">
                              <button className="cx-qtd-btn" onClick={() => alterarQtd(item, -1)}><Minus size={12} /></button>
                              <span className="cx-qtd-val">{item.quantidade}</span>
                              <button className="cx-qtd-btn" onClick={() => alterarQtd(item, 1)}><Plus size={12} /></button>
                            </div>
                          )}
                        </td>
                        <td style={{ fontWeight: 600, color: 'var(--accent)' }}>{fmt(item.subtotal)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {podeSerBrinde(item) && (
                            <button className="btn-ghost" style={{ color: item.bonificacao ? 'var(--green)' : 'var(--text-3)' }}
                              onClick={() => alternarBrinde(item)}
                              title={item.bonificacao ? 'Desmarcar brinde (voltar ao preço)' : 'Dar como brinde (bonificação)'}>
                              <Gift size={13} />
                            </button>
                          )}
                          <button className="btn-ghost" style={{ color: 'var(--red)' }} onClick={() => removerItem(item)}>
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Cards — mobile */}
              <div className="cx-cards-mobile">
                {carrinho.map(item => (
                  <div key={itemKey(item)} className={`cx-item-card${itemKey(item) === itemDestacado ? ' cx-item-destacado' : ''}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {item.tipo === 'produto' && produtosComFoto && <MiniaturaProduto miniUrl={produtosComFoto.get(item.produtoId)?.fotoMiniaturaUrl} nome={item.nomeProduto} tamanho={40} />}
                          {item.tipo === 'servico' && <Scissors size={12} style={{ color: 'var(--accent)', flexShrink: 0 }} />}
                          <div style={{ fontWeight: 500, fontSize: 14 }}>{item.nomeProduto}</div>
                        </div>
                        {item.tipo === 'produto' && (
                          <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>
                            estoque: {item.tipoVenda === 'fracionado'
                              ? `${(item.estoqueDisp ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${item.unidadeMedida}`
                              : `${item.estoqueDisp ?? 0} ${sufixoUnidade(item.tipoVenda, item.estoqueDisp ?? 0)}`}
                          </div>
                        )}
                        {item.tipo === 'produto' && item.tipoVenda === 'fracionado' && item.quantidade > 0 && (
                          <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>
                            {fmt(item.precoUnitario)}/{item.unidadeMedida} × {item.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} = {fmt(item.subtotal)}
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexShrink: 0 }}>
                        {podeSerBrinde(item) && (
                          <button className="btn-ghost" style={{ color: item.bonificacao ? 'var(--green)' : 'var(--text-3)' }}
                            onClick={() => alternarBrinde(item)}
                            title={item.bonificacao ? 'Desmarcar brinde' : 'Dar como brinde'}>
                            <Gift size={14} />
                          </button>
                        )}
                        <button className="btn-ghost" style={{ color: 'var(--red)' }}
                          onClick={() => removerItem(item)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    {item.tipo === 'produto' && item.tipoVenda === 'fracionado' ? (
                      <>
                        <div style={{ marginTop: 10 }}>
                          <CxFracionadoInputs
                            item={item}
                            qtdTexto={qtdTexto[chaveFrac(item.produtoId!, item.variacaoId)] ?? ''}
                            valorTexto={valorFracTexto[chaveFrac(item.produtoId!, item.variacaoId)] ?? 0}
                            onQtd={v => setQtdFracionada(item.produtoId!, item.variacaoId, v)}
                            onValor={v => setValorFracionado(item.produtoId!, item.variacaoId, v)} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, gap: 8 }}>
                          <input className="cx-preco-input" type="number" min={0} step={0.01}
                            value={item.precoUnitario}
                            onChange={e => editarPreco(item, +e.target.value)}
                            style={{ maxWidth: 90 }} />
                          <span style={{ fontWeight: 600, color: 'var(--accent)', fontSize: 15 }}>{fmt(item.subtotal)}</span>
                        </div>
                      </>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 8 }}>
                        {item.bonificacao ? (
                          <span className="badge badge-green" style={{ fontSize: 11, maxWidth: 90 }}>🎁 Brinde</span>
                        ) : (
                          <input className="cx-preco-input" type="number" min={0} step={0.01}
                            value={item.precoUnitario}
                            onChange={e => editarPreco(item, +e.target.value)}
                            style={{ maxWidth: 90 }} />
                        )}
                        <div className="cx-qtd">
                          <button className="cx-qtd-btn" onClick={() => alterarQtd(item, -1)}><Minus size={12} /></button>
                          <span className="cx-qtd-val">{item.quantidade}</span>
                          <button className="cx-qtd-btn" onClick={() => alterarQtd(item, 1)}><Plus size={12} /></button>
                        </div>
                        <span style={{ fontWeight: 600, color: 'var(--accent)', fontSize: 15 }}>{fmt(item.subtotal)}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Coluna direita — pagamento */}
      <div className="caixa-right">

        {/* Cliente */}
        <div className="card cx-section">
          <div className="cx-section-title"><User size={14} /> Cliente <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></div>
            {clienteSel && planoCliente?.temPlano && (
              <div style={{
                fontSize: 12, borderRadius: 8, padding: '6px 10px', marginBottom: 8,
                background: !planoCliente.emDia || planoCliente.diaPermitido === false || planoCliente.usosRestantes === 0 ? 'var(--red-bg)' : 'var(--accent-bg)',
                color: !planoCliente.emDia || planoCliente.diaPermitido === false || planoCliente.usosRestantes === 0 ? 'var(--red)' : 'var(--text-2)',
              }}>
                <strong>Plano{planoCliente.planoNome ? ` ${planoCliente.planoNome}` : ''}</strong>
                {!planoCliente.emDia ? ' · mensalidade em atraso (serviços cobrados normalmente)' : (
                  <>
                    {planoCliente.limiteUsosMes != null && ` · ${planoCliente.usosNoMes ?? 0}/${planoCliente.limiteUsosMes} usos neste mês`}
                    {planoCliente.limiteUsosMes != null && planoCliente.usosRestantes === 0 && ' (limite atingido)'}
                    {planoCliente.diasPermitidosTexto && ` · vale em: ${planoCliente.diasPermitidosTexto}`}
                    {planoCliente.diaPermitido === false && ' (hoje não vale)'}
                  </>
                )}
              </div>
            )}
            {clienteSel ? (
              <div className="cx-cliente-sel">
                <div>
                  <div style={{ fontWeight: 500, fontSize: 13 }}>{clienteSel.nome}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{clienteSel.telefone}</div>
                  {(clienteSel.saldoCarteira ?? 0) > 0 && (
                    <div style={{ fontSize: 11, color: 'var(--red)', marginTop: 2 }}>👛 Deve {fmt(clienteSel.saldoCarteira!)} na carteira</div>
                  )}
                </div>
                <button className="btn-ghost" onClick={() => { setClienteId(''); setBuscaCli(''); }}><X size={13} /></button>
              </div>
              ) : (
              <div style={{ position: 'relative' }}>
                <input
                  placeholder="Buscar cliente..."
                  value={buscaCli}
                  onChange={e => { setBuscaCli(e.target.value); setShowCli(true); }}
                  onFocus={() => setShowCli(true)}
                  onBlur={() => setTimeout(() => setShowCli(false), 150)}
                />
                {showCli && buscaCli && (
                  <div className="cx-dropdown">
                    {cliFiltrados.length === 0
                      ? <div className="cx-dropdown-empty">Nenhum cliente encontrado</div>
                      : cliFiltrados.slice(0, 5).map(c => (
                        <button key={c.id} className="cx-dropdown-item" onMouseDown={() => { setClienteId(c.id); setShowCli(false); setBuscaCli(''); }}>
                          <div className="cx-drop-nome">{c.nome}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{c.telefone}</div>
                        </button>
                      ))
                    }
                  </div>
                )}
              </div>
            )}
            {clienteSel && creditoCliente > 0 && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 13, cursor: 'pointer', flexWrap: 'wrap', lineHeight: 1.4 }}>
                <input type="checkbox" checked={usarCredito} onChange={e => setUsarCredito(e.target.checked)} style={{ flexShrink: 0, width: 16, height: 16 }} />
                <span style={{ flex: 1, minWidth: 0 }}>Usar crédito de <strong style={{ color: 'var(--green)' }}>{fmt(creditoCliente)}</strong></span>
              </label>
            )}
        </div>

        {/* Data e origem da venda */}
        <div className="card cx-section">
          <div className="cx-section-title">Data e origem</div>
          <div className="cx-grid2">
            <div className="form-group">
              <label className="form-label">Data da venda</label>
              <input type="date" value={dataVenda} max={hojeStr()}
                onChange={e => setDataVenda(e.target.value)} />
            </div>
            <div className="form-group" style={{ gridColumn: '1 / -1', order: 3 }}>
              <label className="form-label">Origem <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
              <div style={{ display: 'flex', gap: 8 }}>
                <select style={{ flex: 1 }} value={origemVendaId} onChange={e => setOrigemVendaId(e.target.value)}>
                  <option value="">Não informar</option>
                  {origens.map(o => <option key={o.id} value={o.id}>{o.nome}</option>)}
                </select>
                <button type="button" className="btn-secondary" onClick={() => { abrirNovaOrigem(); setModalOrigens(true); }}>Gerenciar</button>
              </div>
            </div>
            {temFuncionarios && (
              <div className="form-group">
                <label className="form-label">Funcionário <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                <select value={funcionarioId} onChange={e => setFuncionarioId(e.target.value)}>
                  <option value="">Não informar</option>
                  {funcionarios.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Totais */}
        <div className="card cx-totais">
          <div className="cx-total-row">
            <span>Subtotal</span>
            <span>{fmt(subtotal)}</span>
          </div>
          <div className="cx-desc-linha">
            <span className="cx-desc-rot">Desconto</span>
<div className="cx-desc-row">
            <input
              type="number"
              min={0}
              value={desconto || ''}
              onChange={e => setDesconto(+e.target.value)}
              placeholder="0"
              style={{ flex: 1 }}
            />
            <div className="cx-toggle-pill">
              <button className={tipoDesc === 'reais' ? 'active' : ''} onClick={() => setTipoDesc('reais')}>R$</button>
              <button className={tipoDesc === 'pct' ? 'active' : ''} onClick={() => setTipoDesc('pct')}>%</button>
            </div>
          </div>
          {descontoVal > 0 && (
            <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 6 }}>
              — {fmt(descontoVal)} de desconto
            </div>
          )}
          </div>

          {descontoVal > 0 && (
            <div className="cx-total-row" style={{ color: 'var(--red)' }}>
              <span>Desconto</span>
              <span>− {fmt(descontoVal)}</span>
            </div>
          )}
          {creditoUsado > 0 && (
            <div className="cx-total-row" style={{ color: 'var(--green)' }}>
              <span>Crédito usado</span>
              <span>− {fmt(creditoUsado)}</span>
            </div>
          )}
          <div className="cx-total-row cx-total-final">
            <span>Total</span>
            <span>{fmt(total)}</span>
          </div>
        </div>

      {/* Forma de pagamento */}
      <div className="card cx-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div className="cx-section-title" style={{ margin: 0 }}>Forma de pagamento</div>
          <button className="btn-ghost" style={{ fontSize: 12, color: duasFormas ? 'var(--accent)' : 'var(--text-3)' }}
            onClick={() => {
              const novoEstado = !duasFormas;
              setDuasFormas(novoEstado);
              setFormas(novoEstado ? 
                [{ forma: 'dinheiro', valor: 0 }, { forma: 'pix', valor: 0 }]
                : [{forma: 'dinheiro', valor: 0}]);
            }}>
            {duasFormas ? '✓ 2 formas' : '+ 2 formas'}
          </button>
        </div>

        {formas.map((f, idx) => (
          <div key={idx} style={{ marginBottom: idx < formas.length - 1 ? 16 : 0 }}>
            {duasFormas && (
              <div style={{ fontSize: 11, color: 'var(--text-3)', marginBottom: 6, fontWeight: 500, textTransform: 'uppercase', letterSpacing: '.05em' }}>
                {idx === 0 ? '1ª forma' : '2ª forma'}
              </div>
            )}
            <div className="cx-formas">
              {FORMAS.map(fp => {
                const semCliente = fp.value === 'carteira' && !clienteId;                                  // carteira precisa de cliente
                const jaNaOutra = fp.value === 'carteira' && formas.some((x, i) => i !== idx && x.forma === 'carteira');
                const bloqueada = semCliente || jaNaOutra;
                return (
                  <button key={fp.value}
                    className={`cx-forma-btn${fp.value === 'carteira' ? ' cx-forma-wide' : ''}${f.forma === fp.value ? ' active' : ''}`}
                    disabled={bloqueada}
                    title={semCliente ? 'Selecione um cliente para vender na carteira' : undefined}
                    style={bloqueada ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
                    onClick={() => setFormas(prev => prev.map((x, i) => i === idx ? { ...x, forma: fp.value } : x))}>
                    <span>{fp.icon}</span>
                    <span>{fp.value === 'carteira' ? 'Carteira · pagar depois' : fp.label}</span>
                  </button>
                );
              })}
            </div>
            {!clienteId && (
              <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 6 }}>
                👛 Para vender na carteira (pagar no fim do mês), selecione o cliente.
              </div>
            )}

            {/* Carteira — pagar depois */}
            {f.forma === 'carteira' && (
              <div style={{ marginTop: 10, padding: '10px 12px', background: 'var(--bg-3)', borderRadius: 'var(--radius-sm)', fontSize: 13 }}>
                <div style={{ color: 'var(--text-2)', marginBottom: 8 }}>
                  O cliente leva agora e paga depois. Esta parte <strong>não entra no caixa</strong> até ele pagar.
                </div>
                {carteiraCliente && (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Já deve</span><span>{fmt(carteiraCliente.saldo)}</span></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Esta venda</span><span>+ {fmt(valorCarteira)}</span></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, borderTop: '1px solid var(--border)', marginTop: 4, paddingTop: 4 }}>
                      <span>Passa a dever</span><span>{fmt(carteiraSaldoNovo)}</span>
                    </div>
                    {carteiraCliente.limite != null && (
                      <div style={{ fontSize: 12, marginTop: 4, color: carteiraEstourou ? 'var(--red)' : 'var(--text-3)' }}>
                        Limite da carteira: {fmt(carteiraCliente.limite)}
                        {carteiraEstourou ? ` — excedido. Disponível: ${fmt(carteiraCliente.disponivel ?? 0)}` : ` (disponível ${fmt(carteiraCliente.disponivel ?? 0)})`}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Cartão — parcelamento */}
            {f.forma === 'credito' && (
              <div style={{ marginTop: 10 }}>
                <label className="form-label">Parcelamento</label>
                <select style={{ marginTop: 5 }}
                  value={f.parcelas ?? 1}
                  onChange={e => setFormas(prev => prev.map((x, i) => i === idx ? { ...x, parcelas: +e.target.value } : x))}>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map(n => (
                    <option key={n} value={n}>
                      {n}x {fmt((duasFormas ? f.valor : total) / n)}{n === 1 ? ' (à vista)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Dinheiro — troco */}
            {f.forma === 'dinheiro' && !duasFormas && (
              <div style={{ marginTop: 10 }}>
                <label className="form-label">Valor recebido</label>
                <InputMoeda value={valorPago} onChange={setValorPago}
                  placeholder="0,00" />
                {valorPago === 0 && total > 0 && (
                  <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 6 }}>
                    Informe o valor recebido para finalizar.
                  </div>
                )}
                {valorPago > 0 && valorPago >= total && (
                  <div className="cx-troco">Troco: <strong>{fmt(valorPago - total)}</strong></div>
                )}
                {valorPago > 0 && valorPago < total && (
                  <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 6 }}>
                    Faltam {fmt(total - valorPago)}
                  </div>
                )}
              </div>
            )}

            {/* Valor de cada forma quando usa 2 */}
            {duasFormas && (
              <div style={{ marginTop: 10 }}>
                <label className="form-label">Valor nesta forma</label>
                <input type="number" min={0} step={0.01}
                  value={f.valor === 0 ? '' : f.valor}
                  onChange={e => {
                    const val = +e.target.value || 0;
                    setFormas(prev => {
                      const nova = [...prev];
                      nova[idx] = { ...nova[idx], valor: val };
                      // Auto-preenche o restante na outra forma
                      if (idx === 0) nova[1] = { ...nova[1], valor: Math.max(0, +(total - val).toFixed(2)) };
                      return nova;
                    });
                  }}
                  style={{ marginTop: 5 }}
                  placeholder={fmt(idx === 0 ? total / 2 : total / 2)} />
              </div>
            )}
          </div>
        ))}

        {duasFormas && (
          <div style={{ marginTop: 12, padding: '8px 12px', background: 'var(--bg-3)', borderRadius: 'var(--radius-sm)', fontSize: 13 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-3)' }}>Total das formas:</span>
              <span style={{ fontWeight: 600, color: Math.abs(totalFormas - total) < 0.01 ? 'var(--green)' : 'var(--red)' }}>
                {fmt(totalFormas)}
              </span>
            </div>
            {Math.abs(totalFormas - total) >= 0.01 && (
              <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 4 }}>
                {totalFormas < total ? `Faltam ${fmt(total - totalFormas)}` : `Excesso de ${fmt(totalFormas - total)}`}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Botão finalizar */}
      <button
        className={`cx-finalizar${podeFinalizar && !salvandoVenda ? '' : ' disabled'}`}
        onClick={podeFinalizar && !salvandoVenda ? finalizarVenda : undefined}
        disabled={!podeFinalizar || salvandoVenda}>
        <Check size={18} />
        {salvandoVenda ? 'Finalizando...' : `Finalizar venda · ${fmt(total)}`}
      </button>

      {/* Modal seleção de variação */}
      {modalVariacao && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalVariacao(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Escolha a variação</h2>
              <button className="btn-ghost" onClick={() => setModalVariacao(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 14 }}>
                {modalVariacao.nomeProd}
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {variacoesDisponiveis
                  .find(v => v.prodId === modalVariacao.prodId)?.vars
                  .map(v => (
                    <button
                      key={v.id}
                      className="btn-secondary"
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px' }}
                      onClick={() => {
                        const prod = produtos.find(p => p.id === modalVariacao.prodId);
                        if (prod) adicionarAoCarrinho(modalVariacao.prodId, prod, v.id, v.tamanho ?? null, v.cor ?? null);
                      }}
                    >
                      <span style={{ fontWeight: 500 }}>
                        {[v.tamanho, v.cor].filter(Boolean).join(' / ') || 'Padrão'}
                      </span>
                      <span className={`badge ${v.estoque > 0 ? 'badge-green' : 'badge-red'}`}>
                        {v.estoque} un.
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal gestão de origens de venda */}
      {modalOrigens && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalOrigens(false)}>
          <div className="modal" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Origens de venda</h2>
              <button className="btn-ghost" onClick={() => setModalOrigens(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              {origens.length === 0 && (
                <button className="btn-secondary" style={{ width: '100%', marginBottom: 16 }} onClick={usarOrigensPadrao}>
                  Usar padrão (Loja física, Site, WhatsApp)
                </button>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 20 }}>
                {origens.length === 0 ? (
                  <p style={{ fontSize: 13, color: 'var(--text-3)', textAlign: 'center', padding: '12px 0' }}>Nenhuma origem cadastrada.</p>
                ) : origens.map(o => (
                  <div key={o.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 8 }}>
                    <span style={{ fontSize: 13 }}>{o.nome}</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn-ghost" onClick={() => abrirEditarOrigem(o)}>Editar</button>
                      <button className="btn-ghost" style={{ color: 'var(--red)' }} onClick={() => setConfirmDelOrigem(o)}><Trash2 size={13} /></button>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
                <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>{editandoOrigem ? 'Editar origem' : 'Nova origem'}</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input style={{ flex: 1 }} value={formOrigem.nome} onChange={e => setFormOrigem(f => ({ ...f, nome: e.target.value }))} placeholder="Ex: Instagram" />
                  <button className="btn-primary" onClick={salvarOrigem}>{editandoOrigem ? 'Salvar' : 'Adicionar'}</button>
                  {editandoOrigem && <button className="btn-secondary" onClick={abrirNovaOrigem}>Cancelar</button>}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalOrigens(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar exclusão de origem */}
      {confirmDelOrigem && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setConfirmDelOrigem(null)}>
          <div className="modal" style={{ maxWidth: 380 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Excluir origem</h2>
              <button className="btn-ghost" onClick={() => setConfirmDelOrigem(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Excluir <strong style={{ color: 'var(--text-1)' }}>{confirmDelOrigem.nome}</strong>?
              </p>
              <p style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 8 }}>
                Se já tiver vendas com essa origem, ela será apenas desativada em vez de excluída.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setConfirmDelOrigem(null)}>Cancelar</button>
              <button className="btn-danger" onClick={excluirOrigem}>Excluir</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Entrada/Sangria */}
      {modalMovimento && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalMovimento(false)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: tipoMovimento === 'entrada' ? 'var(--green)' : 'var(--red)' }}>
                {editandoMovimentoId ? 'Editar movimento' : (tipoMovimento === 'entrada' ? '⬆️ Entrada de caixa' : '⬇️ Sangria de caixa')}
              </h2>
              <button className="btn-ghost" onClick={() => setModalMovimento(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="cx-toggle-pill" style={{ alignSelf: 'center' }}>
                  <button type="button" className={tipoMovimento === 'entrada' ? 'active' : ''} onClick={() => setTipoMovimento('entrada')}>Entrada</button>
                  <button type="button" className={tipoMovimento === 'saida' ? 'active' : ''} onClick={() => setTipoMovimento('saida')}>Sangria</button>
                </div>

                <div className="form-group">
                  <label className="form-label">Valor (R$) *</label>
                  <InputMoeda value={formMovimento.valor} onChange={v => setFormMovimento(f => ({ ...f, valor: v }))} placeholder="0,00" autoFocus />
                </div>

                <div className="form-group">
                  <label className="form-label">Data</label>
                  <input type="date" value={formMovimento.data} max={hojeStrMovimento()}
                    onChange={e => setFormMovimento(f => ({ ...f, data: e.target.value }))} />
                </div>

                <div className="form-group">
                  <label className="form-label">Origem <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                  <select value={formMovimento.origemVendaId} onChange={e => setFormMovimento(f => ({ ...f, origemVendaId: e.target.value }))}>
                    <option value="">Não informar</option>
                    {origens.map(o => <option key={o.id} value={o.id}>{o.nome}</option>)}
                  </select>
                </div>

                {temFinanceiro && contas.length > 0 && (
                  <div className="form-group">
                    <label className="form-label">Conta bancária <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                    <select value={formMovimento.contaBancariaId} onChange={e => setFormMovimento(f => ({ ...f, contaBancariaId: e.target.value }))}>
                      <option value="">Não lançar no Financeiro</option>
                      {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                    </select>
                    <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                      Se escolher uma conta, esse movimento também ajusta o saldo dela no Financeiro.
                    </p>
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Observação <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                  <input value={formMovimento.observacao} onChange={e => setFormMovimento(f => ({ ...f, observacao: e.target.value }))}
                    placeholder="Ex: troco inicial do dia" />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalMovimento(false)}>Cancelar</button>
              <button className="btn-primary" onClick={salvarMovimento} disabled={salvandoMovimento}>
                {salvandoMovimento ? 'Salvando...' : editandoMovimentoId ? 'Salvar alterações' : tipoMovimento === 'entrada' ? 'Registrar entrada' : 'Registrar sangria'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar exclusão de movimento */}
      {confirmDelMovimento && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setConfirmDelMovimento(null)}>
          <div className="modal" style={{ maxWidth: 380 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Excluir movimento</h2>
              <button className="btn-ghost" onClick={() => setConfirmDelMovimento(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Excluir {confirmDelMovimento.tipo === 'entrada' ? 'a entrada' : 'a sangria'} de <strong style={{ color: 'var(--text-1)' }}>{fmt(confirmDelMovimento.valor)}</strong>?
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setConfirmDelMovimento(null)}>Cancelar</button>
              <button className="btn-danger" onClick={excluirMovimento}>Excluir</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Troca */}
      {modalTroca && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalTroca(false)}>
          <div className="modal" style={{ maxWidth: 640 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>🔄 Troca de produtos</h2>
              <button className="btn-ghost" onClick={() => { setModalTroca(false); setDevolvidos([]); setNovos([]); setTrocaCliente(''); setTrocaResultado(null); }}><X size={16} /></button>
            </div>
            <div className="modal-body">
              {trocaResultado ? (
                // Resultado da troca
                <div style={{ textAlign: 'center', padding: '20px 0' }}>
                  <div style={{ fontSize: 40, marginBottom: 12 }}>✓</div>
                  <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 16 }}>Troca realizada!</h3>
                  <div style={{ background: 'var(--bg-3)', borderRadius: 'var(--radius)', padding: 16, textAlign: 'left', fontSize: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <span style={{ color: 'var(--text-3)' }}>Total devolvido:</span>
                      <span>{fmt(trocaResultado.totalDevolvido)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <span style={{ color: 'var(--text-3)' }}>Total novo:</span>
                      <span>{fmt(trocaResultado.totalNovo)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid var(--border)', fontWeight: 600 }}>
                      {trocaResultado.diferenca > 0 ? (
                        <><span style={{ color: 'var(--red)' }}>Cliente paga:</span><span style={{ color: 'var(--red)' }}>{fmt(trocaResultado.diferenca)}</span></>
                      ) : trocaResultado.diferenca < 0 ? (
                        <><span style={{ color: 'var(--green)' }}>Crédito gerado:</span><span style={{ color: 'var(--green)' }}>{fmt(trocaResultado.creditoGerado)}</span></>
                      ) : (
                        <><span>Troca sem diferença</span><span>—</span></>
                      )}
                    </div>
                  </div>
                  <button className="btn-primary" style={{ marginTop: 20, width: '100%' }}
                    onClick={() => { setModalTroca(false); setDevolvidos([]); setNovos([]); setTrocaCliente(''); setTrocaResultado(null); }}>
                    Concluir
                  </button>
                </div>
              ) : (
                <>
                  {/* Cliente */}
                  <div className="form-group" style={{ marginBottom: 16 }}>
                    <label className="form-label">Cliente *</label>
                    {trocaCliente ? (
                      <div className="cx-cliente-sel">
                        <div>
                          <div style={{ fontWeight: 500, fontSize: 13 }}>{clientes.find(c => c.id === trocaCliente)?.nome}</div>
                          {(clientes.find(c => c.id === trocaCliente)?.creditoLoja ?? 0) > 0 && (
                            <div style={{ fontSize: 11, color: 'var(--green)' }}>
                              Crédito atual: {fmt(clientes.find(c => c.id === trocaCliente)?.creditoLoja ?? 0)}
                            </div>
                          )}
                        </div>
                        <button className="btn-ghost" onClick={() => setTrocaCliente('')}><X size={13} /></button>
                      </div>
                    ) : (
                      <div style={{ position: 'relative' }}>
                        <input placeholder="Buscar cliente..." value={trocaBuscaCli}
                          onChange={e => { setTrocaBuscaCli(e.target.value); setTrocaShowCli(true); }}
                          onFocus={() => setTrocaShowCli(true)}
                          onBlur={() => setTimeout(() => setTrocaShowCli(false), 150)} />
                        {trocaShowCli && trocaBuscaCli && (
                          <div className="cx-dropdown">
                            {clientes.filter(c => c.nome.toLowerCase().includes(trocaBuscaCli.toLowerCase())).slice(0, 5).map(c => (
                              <button key={c.id} className="cx-dropdown-item" onMouseDown={() => { setTrocaCliente(c.id); setTrocaShowCli(false); setTrocaBuscaCli(''); }}>
                                <div className="cx-drop-nome">{c.nome}</div>
                                <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{c.telefone}</div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Toggle devolvido/novo */}
                  <div className="cx-toggle-pill" style={{ marginBottom: 12 }}>
                    <button className={trocaTipo === 'devolvido' ? 'active' : ''} onClick={() => setTrocaTipo('devolvido')}>
                      Devolvidos ({devolvidos.length})
                    </button>
                    <button className={trocaTipo === 'novo' ? 'active' : ''} onClick={() => setTrocaTipo('novo')}>
                      Novos ({novos.length})
                    </button>
                  </div>

                  {/* Busca produto */}
                  <div style={{ position: 'relative', marginBottom: 12 }}>
                    <input placeholder="Buscar produto para adicionar..." value={trocaBuscaProd}
                      onChange={e => setTrocaBuscaProd(e.target.value)} />
                    {trocaBuscaProd && (
                      <div className="cx-dropdown">
                        {produtos.filter(p => p.nome.toLowerCase().includes(trocaBuscaProd.toLowerCase())).slice(0, 6).map(p => (
                          <button key={p.id} className="cx-dropdown-item" onMouseDown={() => addProdutoTroca(p.id)}>
                            <div className="cx-drop-nome">{p.nome}</div>
                            <div className="cx-drop-info">
                              <span style={{ fontWeight: 600, color: 'var(--accent)' }}>{fmt(p.precoVenda)}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Lista do tipo selecionado */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                    {(trocaTipo === 'devolvido' ? devolvidos : novos).map((item, i) => (
                      <div key={i} style={{ background: 'var(--bg-3)', borderRadius: 'var(--radius-sm)', padding: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: 500, fontSize: 13 }}>{item.nomeProduto}</span>
                          <button className="btn-ghost" style={{ color: 'var(--red)', padding: 2 }}
                            onClick={() => {
                              if (trocaTipo === 'devolvido') setDevolvidos(prev => prev.filter((_, j) => j !== i));
                              else setNovos(prev => prev.filter((_, j) => j !== i));
                            }}><X size={13} /></button>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
                          <input type="number" min={1} value={item.quantidade} style={{ width: 60 }}
                            onChange={e => {
                              const q = +e.target.value || 1;
                              if (trocaTipo === 'devolvido') setDevolvidos(prev => prev.map((x, j) => j === i ? { ...x, quantidade: q } : x));
                              else setNovos(prev => prev.map((x, j) => j === i ? { ...x, quantidade: q } : x));
                            }} />
                          <input type="number" min={0} step={0.01} value={item.precoUnitario} style={{ width: 90 }}
                            onChange={e => {
                              const v = +e.target.value || 0;
                              if (trocaTipo === 'devolvido') setDevolvidos(prev => prev.map((x, j) => j === i ? { ...x, precoUnitario: v } : x));
                              else setNovos(prev => prev.map((x, j) => j === i ? { ...x, precoUnitario: v } : x));
                            }} />
                          <span style={{ fontWeight: 600, color: 'var(--accent)' }}>{fmt(item.quantidade * item.precoUnitario)}</span>
                          {trocaTipo === 'devolvido' && (
                            <label style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, marginLeft: 'auto' }}>
                              <input type="checkbox" checked={item.voltaEstoque}
                                onChange={e => setDevolvidos(prev => prev.map((x, j) => j === i ? { ...x, voltaEstoque: e.target.checked } : x))} />
                              Volta ao estoque
                            </label>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Resumo */}
                  {(devolvidos.length > 0 || novos.length > 0) && (
                    <div style={{ background: 'var(--bg-3)', borderRadius: 'var(--radius)', padding: 14, marginBottom: 16 }}>
                      {(() => {
                        const totDev = devolvidos.reduce((s, i) => s + i.quantidade * i.precoUnitario, 0);
                        const totNovo = novos.reduce((s, i) => s + i.quantidade * i.precoUnitario, 0);
                        const dif = totNovo - totDev;
                        return (
                          <>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                              <span style={{ color: 'var(--text-3)' }}>Devolvido:</span><span>{fmt(totDev)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                              <span style={{ color: 'var(--text-3)' }}>Novo:</span><span>{fmt(totNovo)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                              {dif > 0 ? <><span style={{ color: 'var(--red)' }}>Cliente paga:</span><span style={{ color: 'var(--red)' }}>{fmt(dif)}</span></>
                                : dif < 0 ? <><span style={{ color: 'var(--green)' }}>Crédito gerado:</span><span style={{ color: 'var(--green)' }}>{fmt(Math.abs(dif))}</span></>
                                : <><span>Sem diferença</span><span>—</span></>}
                            </div>
                            {dif > 0 && (
                              <div style={{ marginTop: 10 }}>
                                <label className="form-label">Forma de pagamento da diferença</label>
                                <div className="cx-formas" style={{ marginTop: 6 }}>
                                  {FORMAS_A_VISTA.map(fp => (
                                    <button key={fp.value} className={`cx-forma-btn${trocaFormaPag === fp.value ? ' active' : ''}`}
                                      onClick={() => setTrocaFormaPag(fp.value)}>
                                      <span>{fp.icon}</span><span>{fp.label}</span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  )}
                </>
              )}
            </div>
            {!trocaResultado && (
              <div className="modal-footer">
                <button className="btn-secondary" onClick={() => { setModalTroca(false); setDevolvidos([]); setNovos([]); setTrocaCliente(''); }}>Cancelar</button>
                <button className="btn-primary"
                  disabled={!trocaCliente || devolvidos.length === 0 || novos.length === 0}
                  onClick={confirmarTroca}>
                  Confirmar troca
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal cupom não fiscal */}
      {modalCupom && cupomVenda && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalCupom(false)}>
          <div className="modal" style={{ maxWidth: 360 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Venda concluída!</h2>
              <button className="btn-ghost" onClick={() => setModalCupom(false)}><X size={16} /></button>
            </div>
            <div className="modal-body" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--accent)', marginBottom: 8 }}>
                {fmt(cupomVenda.totalFinal)}
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-3)' }}>Deseja imprimir o cupom não fiscal?</p>
              <p style={{ marginTop: 12, fontSize: 12, color: 'var(--text-3)' }}>
                Papel de {cfgCupom.largura} mm{cfgCupom.nomeImpressora ? ` · ${cfgCupom.nomeImpressora}` : ''} ·{' '}
                <a href="/configuracoes" onClick={e => { e.preventDefault(); setModalCupom(false); navigate('/configuracoes'); }}
                  style={{ color: 'var(--accent)' }}>alterar nas Configurações</a>
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalCupom(false)}>Fechar</button>
              <button className="btn-primary" onClick={imprimirCupom} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Printer size={15} /> Imprimir cupom
              </button>
            </div>
          </div>
        </div>
      )}

      <CupomNaoFiscal venda={cupomVenda} nomeLoja={nomeLoja} larguraMm={cfgCupom.largura} margemEsqMm={cfgCupom.margemEsq} margemDirMm={cfgCupom.margemDir} />

      {/* Modal variação na troca */}
      {modalVarTroca && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalVarTroca(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Escolha a variação</h2>
              <button className="btn-ghost" onClick={() => setModalVarTroca(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 14 }}>{modalVarTroca.nomeProd}</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {modalVarTroca.vars.map(v => (
                  <button key={v.id} className="btn-secondary"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px' }}
                    onClick={() => addVariacaoTroca(v)}>
                    <span style={{ fontWeight: 500 }}>{[v.tamanho, v.cor].filter(Boolean).join(' / ') || 'Padrão'}</span>
                    <span className={`badge ${v.estoque > 0 ? 'badge-green' : 'badge-red'}`}>{v.estoque} un.</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  </div>
  );
}