import { useState, useEffect, useMemo, ReactNode } from 'react';
import { TrendingUp, TrendingDown, DollarSign, ChevronLeft, ChevronRight, Calendar, X, Trash2, Printer, ArchiveRestore } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { InputMoeda } from '../../components/InputMoeda';
import { ItensDaVenda } from '../../components/ItensDaVenda';
import { VendasExcluidas } from './VendasExcluidas';
import { podeCancelarItem, itensAtivos } from '../../utils/vendasCanceladas';
import './FluxoCaixa.css';
import { dataLocalISO } from '../../utils/data';

function fmt(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

const LABEL_PAG: Record<string, string> = {
  dinheiro: 'Dinheiro', pix: 'Pix', credito: 'Crédito', debito: 'Débito', carteira: 'Carteira',
};

// Dinheiro que realmente entrou na venda: o que foi para a carteira do cliente só entra quando ele pagar
// (aí aparece como "Ajustes de caixa › entrada", na data do recebimento).
function recebidoDaVenda(v: { totalFinal: number; valorCarteira?: number | null }): number {
  return v.totalFinal - (v.valorCarteira ?? 0);
}

// Lê formasPagamento seja string JSON ou array já parseado
function parseFormas(fp: any): any[] {
  if (!fp) return [];
  if (Array.isArray(fp)) return fp;
  try { return JSON.parse(fp); } catch { return []; }
}

function fmtForma(f: any): string {
  const nome = LABEL_PAG[f.forma] ?? f.forma;
  if (f.forma === 'credito' && f.parcelas > 1) {
    const parcela = f.valor / f.parcelas;
    return `${nome} ${f.parcelas}x de ${parcela.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`;
  }
  return nome;
}

function fmtDia(date: Date) {
  return date.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
}

function calcularCustoVenda(v: any, produtos: any[]): number {
  return v.itens.reduce((s: number, i: any) => {
    if (i.servicoId || i.cancelado) return s; // serviços não têm custo de produto; item cancelado não custou nada
    const prod = produtos.find((p: any) => p.id === i.produtoId);
    return s + (prod ? prod.precoCusto * i.quantidade : 0);
  }, 0);
}

function calcularLucroVenda(v: any, produtos: any[]): number {
  return v.totalFinal - calcularCustoVenda(v, produtos);
}

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

interface MovimentoCaixa {
  id: string;
  tipo: 'entrada' | 'saida';
  valor: number;
  data: string;
  origemVendaId?: string | null;
  origemNome: string | null;
  observacao: string | null;
  contaBancariaId?: string | null;
}

// Carteira (fiado): o que falta receber de cada venda e os recebimentos feitos
interface PartePagaCarteira { pagamentoId: string; data: string; forma: string; valor: number }
interface VendaCarteira { vendaId: string; clienteId: string; valor: number; emAberto: number; pagamentos: PartePagaCarteira[] }
interface RecebimentoCarteira {
  id: string; movimentoCaixaId: string | null; clienteNome: string; forma: string; valor: number; data: string;
  abateu: { vendaId: string; valor: number }[];
}

const mesmoDia = (iso: string, dia: Date) => new Date(iso).toDateString() === dia.toDateString();

interface OrigemVenda {
  id: string;
  nome: string;
}

interface ContaBancaria {
  id: string;
  nome: string;
}

export function FluxoCaixa() {
  const { vendas, produtos, temFinanceiro, recarregar } = useApp();
  const { sucesso: toastSucesso, erro: toastErro } = useToast();
  const [movimentos, setMovimentos] = useState<MovimentoCaixa[]>([]);
  const [carteira, setCarteira] = useState<{ vendas: VendaCarteira[]; recebimentos: RecebimentoCarteira[] }>({ vendas: [], recebimentos: [] });
  const [origens, setOrigens] = useState<OrigemVenda[]>([]);
  const [contas, setContas] = useState<ContaBancaria[]>([]);
  const [editandoMovimento, setEditandoMovimento] = useState<MovimentoCaixa | null>(null);
  const [formEditMov, setFormEditMov] = useState({ tipo: 'entrada' as 'entrada' | 'saida', valor: 0, data: '', origemVendaId: '', observacao: '', contaBancariaId: '' });
  const [salvandoEditMov, setSalvandoEditMov] = useState(false);
  const [confirmDelMovimento, setConfirmDelMovimento] = useState<MovimentoCaixa | null>(null);
  const [confirmDelVenda, setConfirmDelVenda] = useState<{ id: string; hora: string; total: number; data: Date } | null>(null);
  const [excluindoVenda, setExcluindoVenda] = useState(false);
  const [confirmCancelItem, setConfirmCancelItem] = useState<{ vendaId: string; itemId: string; nome: string } | null>(null);
  const [cancelandoItem, setCancelandoItem] = useState(false);

  function carregarMovimentos() {
    api.get<MovimentoCaixa[]>('/api/movimentos-caixa').then(setMovimentos).catch(() => {});
  }

  useEffect(() => { carregarMovimentos(); }, []);
  // Carteira: refaz quando as vendas mudam (venda nova, venda excluída...)
  useEffect(() => {
    api.get<{ vendas: VendaCarteira[]; recebimentos: RecebimentoCarteira[] }>('/api/carteira/movimentacao')
      .then(setCarteira).catch(() => {});
  }, [vendas.length]);
  useEffect(() => { api.get<OrigemVenda[]>('/api/origens-venda').then(setOrigens).catch(() => {}); }, []);
  useEffect(() => {
    if (!temFinanceiro) return;
    api.get<ContaBancaria[]>('/api/financeiro/contas').then(setContas).catch(() => {});
  }, [temFinanceiro]);

  useEffect(() => {
    function aoReceberPullToRefresh() { carregarMovimentos(); }
    window.addEventListener('pullToRefresh', aoReceberPullToRefresh);
    return () => window.removeEventListener('pullToRefresh', aoReceberPullToRefresh);
  }, []);

  function abrirEditarMovimento(m: MovimentoCaixa) {
    setEditandoMovimento(m);
    setFormEditMov({
      tipo: m.tipo,
      valor: m.valor,
      data: m.data.slice(0, 10),
      origemVendaId: m.origemVendaId ?? '',
      observacao: m.observacao ?? '',
      contaBancariaId: m.contaBancariaId ?? '',
    });
  }

  async function salvarEdicaoMovimento() {
    if (!editandoMovimento) return;
    if (formEditMov.valor <= 0) { toastErro('Informe um valor maior que zero.'); return; }
    setSalvandoEditMov(true);
    try {
      await api.put(`/api/movimentos-caixa/${editandoMovimento.id}`, {
        tipo: formEditMov.tipo,
        valor: formEditMov.valor,
        data: formEditMov.data,
        origemVendaId: formEditMov.origemVendaId || null,
        observacao: formEditMov.observacao.trim() || null,
        contaBancariaId: formEditMov.contaBancariaId || null,
      });
      toastSucesso('Movimento atualizado!');
      setEditandoMovimento(null);
      carregarMovimentos();
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setSalvandoEditMov(false);
    }
  }

  async function excluirMovimento() {
    if (!confirmDelMovimento) return;
    try {
      await api.delete(`/api/movimentos-caixa/${confirmDelMovimento.id}`);
      toastSucesso('Movimento excluído.');
      setConfirmDelMovimento(null);
      carregarMovimentos();
    } catch (e) {
      toastErro((e as Error).message);
    }
  }

  async function excluirVenda() {
    if (!confirmDelVenda) return;
    setExcluindoVenda(true);
    try {
      await api.delete(`/api/vendas/${confirmDelVenda.id}`);
      await recarregar(true);
      toastSucesso('Venda excluída. Estoque e agendamento/plano vinculados foram estornados.');
      setConfirmDelVenda(null);
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setExcluindoVenda(false);
    }
  }

  async function cancelarItemDaVenda() {
    if (!confirmCancelItem) return;
    setCancelandoItem(true);
    try {
      const r = await api.post<{ mensagem: string }>(`/api/vendas/${confirmCancelItem.vendaId}/itens/${confirmCancelItem.itemId}/cancelar`, {});
      await recarregar(true);
      toastSucesso(r.mensagem);
      setConfirmCancelItem(null);
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setCancelandoItem(false);
    }
  }

  function fmtQtdItem(produtoId: string, qtd: number): string {
    const prod = produtos.find(p => p.id === produtoId);
    if (prod?.tipoVenda === 'fracionado') {
      return `${qtd.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${prod.unidadeMedida}`;
    }
    return `${qtd}`;
  }

  const hoje = new Date();

  const [aba, setAba]       = useState<'hoje' | 'diario' | 'mensal' | 'excluidas'>('hoje');
  const [mesRef, setMesRef] = useState(hoje.getMonth());
  const [anoRef, setAnoRef] = useState(hoje.getFullYear());
  const [diaDetalhado, setDiaDetalhado] = useState<Date | null>(null);

  const diasDoMes = new Date(anoRef, mesRef + 1, 0).getDate();

  // Receber a carteira NÃO é um "ajuste de caixa": é a venda sendo quitada. Por isso a entrada que o recebimento
  // cria no caixa sai da lista de ajustes e passa a contar como dinheiro recebido, pela forma que o cliente usou.
  const idsEntradaCarteira = useMemo(() => new Set(carteira.recebimentos.map(r => r.movimentoCaixaId).filter(Boolean) as string[]), [carteira]);
  const movimentosAjuste = movimentos.filter(m => !idsEntradaCarteira.has(m.id));
  const carteiraPorVenda = useMemo(() => {
    const mapa: Record<string, VendaCarteira> = {};
    carteira.vendas.forEach(v => { mapa[v.vendaId] = v; });
    return mapa;
  }, [carteira]);
  const recebidoCarteiraNoDia = (dia: Date) => carteira.recebimentos.filter(r => mesmoDia(r.data, dia)).reduce((t, r) => t + r.valor, 0);
  const recebidoCarteiraNoMes = (ano: number, mes: number) => carteira.recebimentos.filter(r => { const d = new Date(r.data); return d.getFullYear() === ano && d.getMonth() === mes; }).reduce((t, r) => t + r.valor, 0);
  const emAbertoDaVenda = (v: { id: string; valorCarteira?: number | null }) => carteiraPorVenda[v.id]?.emAberto ?? (v.valorCarteira ?? 0);

  // Forma(s) de pagamento da venda. A parte da carteira aparece como "Carteira → Pix" quando já foi paga,
  // e como "Carteira (a receber)" enquanto falta.
  function renderFormas(v: any, emLinha = false) {
    const formas = parseFormas(v.formasPagamento);
    const cor = (f: string) => f === 'pix' ? 'blue' : f === 'dinheiro' ? 'green' : 'accent';
    if (formas.length === 0) {
      return (
        <span className={`badge badge-${cor(v.formaPagamento)}`}>{LABEL_PAG[v.formaPagamento] ?? v.formaPagamento}</span>
      );
    }
    const itens: { chave: string; rotulo: string; cor: string; valor: number; nota?: string }[] = [];
    formas.forEach((f: any, idx: number) => {
      const info = f.forma === 'carteira' ? carteiraPorVenda[v.id] : undefined;
      if (!info) { itens.push({ chave: String(idx), rotulo: fmtForma(f), cor: cor(f.forma), valor: f.valor }); return; }
      info.pagamentos.forEach(p => itens.push({
        chave: `${idx}-${p.pagamentoId}`, rotulo: `Carteira → ${LABEL_PAG[p.forma] ?? p.forma}`, cor: cor(p.forma), valor: p.valor,
        nota: mesmoDia(p.data, new Date(v.criadaEm)) ? undefined : `pago em ${new Date(p.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`,
      }));
      if (info.emAberto > 0.005) itens.push({ chave: `${idx}-aberto`, rotulo: 'Carteira (a receber)', cor: 'yellow', valor: info.emAberto });
    });
    return itens.map(i => emLinha ? (
      <span key={i.chave} style={{ marginRight: 6 }}>
        <span className={`badge badge-${i.cor}`}>{i.rotulo}</span>
        <span style={{ color: 'var(--text-3)', marginLeft: 4, fontSize: 11 }}>{fmt(i.valor)}{i.nota ? ` · ${i.nota}` : ''}</span>
      </span>
    ) : (
      <div key={i.chave} style={{ fontSize: 11, marginBottom: 2 }}>
        <span className={`badge badge-${i.cor}`}>{i.rotulo}</span>
        <span style={{ color: 'var(--text-3)', marginLeft: 4 }}>{fmt(i.valor)}{i.nota ? ` · ${i.nota}` : ''}</span>
      </div>
    ));
  }

  const diasFluxo = Array.from({ length: diasDoMes }, (_, i) => {
    const dia    = new Date(anoRef, mesRef, i + 1);
    const diaStr = dia.toDateString();
    const vendasDia = vendas.filter(v => new Date(v.criadaEm).toDateString() === diaStr);
    const movDia = movimentosAjuste.filter(m => new Date(m.data).toDateString() === diaStr);
    const recebidoCarteiraDia = recebidoCarteiraNoDia(dia);
    const entradasManuaisDia = movDia.filter(m => m.tipo === 'entrada').reduce((s, m) => s + m.valor, 0);
    const sangriasDia = movDia.filter(m => m.tipo === 'saida').reduce((s, m) => s + m.valor, 0);
    return {
      dia,
      label: `${String(i + 1).padStart(2, '0')}/${String(mesRef + 1).padStart(2, '0')}`,
      entradas:  vendasDia.reduce((s, v) => s + recebidoDaVenda(v), 0) + recebidoCarteiraDia,
      recebidoCarteira: recebidoCarteiraDia,
      descontos: vendasDia.reduce((s, v) => s + v.desconto, 0),
      lucro:     vendasDia.reduce((s, v) => s + calcularLucroVenda(v, produtos), 0),
      ajusteCaixa: entradasManuaisDia - sangriasDia,
      total: vendasDia.reduce((s, v) => s + recebidoDaVenda(v), 0) + recebidoCarteiraDia + (entradasManuaisDia - sangriasDia),
      qtdVendas: vendasDia.length,
      isHoje:   diaStr === hoje.toDateString(),
      isFuturo: dia > hoje,
    };
  });

  const vendasHoje = vendas.filter(v => 
    new Date(v.criadaEm).toDateString() === hoje.toDateString()
  );
  const movimentosHoje = movimentosAjuste.filter(m => new Date(m.data).toDateString() === hoje.toDateString());
  const recebimentosHoje = carteira.recebimentos.filter(r => mesmoDia(r.data, hoje));
  const recebidoCarteiraHoje = recebimentosHoje.reduce((t, r) => t + r.valor, 0);
  const entradasManuaisHoje = movimentosHoje.filter(m => m.tipo === 'entrada').reduce((s, m) => s + m.valor, 0);
  const sangriasHoje = movimentosHoje.filter(m => m.tipo === 'saida').reduce((s, m) => s + m.valor, 0);
  const ajusteCaixaHoje = entradasManuaisHoje - sangriasHoje;
  const totalHoje    = vendasHoje.reduce((s, v) => s + recebidoDaVenda(v), 0) + recebidoCarteiraHoje;
  const carteiraHoje = vendasHoje.reduce((s, v) => s + emAbertoDaVenda(v), 0);   // o que ainda falta receber das vendas de hoje
  const descontosHoje = vendasHoje.reduce((s, v) => s + v.desconto, 0);
  const lucroHoje    = vendasHoje.reduce((s, v) => s + calcularLucroVenda(v, produtos), 0);
  const ticketHoje   = vendasHoje.length > 0 ? vendasHoje.reduce((s, v) => s + v.totalFinal, 0) / vendasHoje.length : 0;

  const totalEntMes   = diasFluxo.reduce((s, d) => s + d.entradas, 0);
  const totalDescMes  = diasFluxo.reduce((s, d) => s + d.descontos, 0);
  const totalLucroMes = diasFluxo.reduce((s, d) => s + d.lucro, 0);
  const diasComVenda  = diasFluxo.filter(d => d.qtdVendas > 0).length;
  const mediaVendaDia = diasComVenda > 0 ? totalEntMes / diasComVenda : 0;
  const maxDia        = Math.max(...diasFluxo.map(d => Math.max(d.entradas, d.lucro)), 1);

  const mesesFluxo = Array.from({ length: 12 }, (_, m) => {
    const vendasMes = vendas.filter(v => {
      const d = new Date(v.criadaEm);
      return d.getFullYear() === anoRef && d.getMonth() === m;
    });
    const recebidoCarteiraMes = recebidoCarteiraNoMes(anoRef, m);
    const movMes = movimentosAjuste.filter(mv => {
      const d = new Date(mv.data);
      return d.getFullYear() === anoRef && d.getMonth() === m;
    });
    const entradasManuaisMes = movMes.filter(mv => mv.tipo === 'entrada').reduce((s, mv) => s + mv.valor, 0);
    const sangriasMes = movMes.filter(mv => mv.tipo === 'saida').reduce((s, mv) => s + mv.valor, 0);
    return {
      mes: m, label: MESES[m].slice(0, 3),
      entradas:  vendasMes.reduce((s, v) => s + recebidoDaVenda(v), 0) + recebidoCarteiraMes,
      descontos: vendasMes.reduce((s, v) => s + v.desconto, 0),
      lucro:     vendasMes.reduce((s, v) => s + calcularLucroVenda(v, produtos), 0),
      ajusteCaixa: entradasManuaisMes - sangriasMes,
      total: vendasMes.reduce((s, v) => s + recebidoDaVenda(v), 0) + recebidoCarteiraMes + (entradasManuaisMes - sangriasMes),
      qtdVendas: vendasMes.length,
    };
  });

  const totalEntAno  = mesesFluxo.reduce((s, m) => s + m.entradas, 0);
  const totalDescAno = mesesFluxo.reduce((s, m) => s + m.descontos, 0);
  const totalLucroAno = mesesFluxo.reduce((s, m) => s + m.lucro, 0);
  const maxMes       = Math.max(...mesesFluxo.map(m => Math.max(m.entradas, m.lucro)), 1);

  function navMes(delta: number) {
    let nm = mesRef + delta, na = anoRef;
    if (nm < 0)  { nm = 11; na--; }
    if (nm > 11) { nm = 0;  na++; }
    setMesRef(nm); setAnoRef(na);
  }

  function navAno(delta: number) { setAnoRef(a => a + delta); }

  const vendasDiaDetalhado = diaDetalhado
    ? vendas.filter(v => new Date(v.criadaEm).toDateString() === diaDetalhado.toDateString())
    : [];
  const movimentosDiaDetalhado = diaDetalhado
    ? movimentosAjuste.filter(m => new Date(m.data).toDateString() === diaDetalhado.toDateString())
    : [];

  // Só dá pra excluir venda do mês corrente (e não no futuro) — mesma regra do backend
  function podeExcluirVenda(data: Date) {
    return data.getFullYear() === hoje.getFullYear() && data.getMonth() === hoje.getMonth() && data <= hoje;
  }
  const podeExcluirDiaDetalhado = diaDetalhado ? podeExcluirVenda(diaDetalhado) : false;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Fluxo de Caixa</h1>
          <p className="page-subtitle">Entradas e movimentações financeiras</p>
        </div>
        <div className="cat-tabs no-print">
            <button className={`cat-tab${aba === 'hoje' ? ' active' : ''}`} onClick={() => setAba('hoje')}>
              ⚡ Hoje
            </button>
          <button className={`cat-tab${aba === 'diario' ? ' active' : ''}`} onClick={() => setAba('diario')}>
            <Calendar size={13} /> Diário
          </button>
          <button className={`cat-tab${aba === 'mensal' ? ' active' : ''}`} onClick={() => setAba('mensal')}>
            <TrendingUp size={13} /> Mensal
          </button>
          <button className={`cat-tab${aba === 'excluidas' ? ' active' : ''}`} onClick={() => setAba('excluidas')}>
            <ArchiveRestore size={13} style={{ verticalAlign: -2 }} /> Vendas excluídas
          </button>
          <button className="cat-tab" onClick={() => window.print()}>
            <Printer size={13} style={{ verticalAlign: -2 }} /> Imprimir
          </button>
        </div>
      </div>

      {/* ── VENDAS EXCLUÍDAS ── */}
      {aba === 'excluidas' && <VendasExcluidas />}

      {/* ── HOJE ── */}
      {aba === 'hoje' && (
        <>
          <div className="fc-stats">
            <div className="stat-card">
              <div className="stat-label"><TrendingUp size={12} style={{ verticalAlign: -1 }} /> Total hoje</div>
              <div className="stat-value" style={{ color: 'var(--green)' }}>{fmt(totalHoje)}</div>
              <div className="stat-sub">{vendasHoje.length} venda(s)</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><DollarSign size={12} style={{ verticalAlign: -1 }} /> Ticket médio</div>
              <div className="stat-value" style={{ fontSize: 20 }}>{fmt(ticketHoje)}</div>
              <div className="stat-sub">por venda hoje</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><TrendingDown size={12} style={{ verticalAlign: -1 }} /> Descontos</div>
              <div className="stat-value" style={{ fontSize: 20, color: 'var(--red)' }}>{fmt(descontosHoje)}</div>
              <div className="stat-sub">hoje</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><DollarSign size={12} style={{ verticalAlign: -1 }} /> Lucro líquido</div>
              <div className="stat-value" style={{ fontSize: 20, color: 'var(--accent)' }}>{fmt(lucroHoje)}</div>
              <div className="stat-sub">vendas − custo</div>
            </div>
            {carteiraHoje > 0 && (
              <div className="stat-card">
                <div className="stat-label">👛 Na carteira</div>
                <div className="stat-value" style={{ fontSize: 20, color: 'var(--accent)' }}>{fmt(carteiraHoje)}</div>
                <div className="stat-sub">vendido hoje, ainda a receber</div>
              </div>
            )}
            {recebidoCarteiraHoje > 0 && (
              <div className="stat-card">
                <div className="stat-label">👛 Recebido da carteira</div>
                <div className="stat-value" style={{ fontSize: 20, color: 'var(--green)' }}>{fmt(recebidoCarteiraHoje)}</div>
                <div className="stat-sub">{recebimentosHoje.length} recebimento(s) · já está no total</div>
              </div>
            )}
            {(entradasManuaisHoje > 0 || sangriasHoje > 0) && (
              <div className="stat-card" style={ajusteCaixaHoje < 0 ? { borderColor: 'rgba(248,113,113,0.3)' } : {}}>
                <div className="stat-label">↕️ Ajustes de caixa</div>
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

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', fontSize: 13, fontWeight: 500, color: 'var(--text-2)' }}>
              Vendas de hoje — {hoje.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
            </div>

            {vendasHoje.length === 0 ? (
              <div className="empty" style={{ padding: '40px 0' }}>
                <p>Nenhuma venda registrada hoje.</p>
              </div>
            ) : (
              <>
                {/* Desktop */}
                <div className="fc-table-desktop">
                  <table>
                    <thead>
                      <tr><th>Horário</th><th>Cliente</th><th>Origem</th><th>Itens</th><th>Pagamento</th><th>Total</th><th className="no-print"></th></tr>
                    </thead>
                    <tbody>
                      {[...vendasHoje].sort((a, b) => new Date(b.criadaEm).getTime() - new Date(a.criadaEm).getTime()).map(v => (
                        <tr key={v.id}>
                          <td style={{ color: 'var(--text-3)', fontSize: 12 }}>
                            {new Date(v.criadaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td style={{ fontSize: 13 }}>{v.nomeCliente || '—'}</td>
                          <td style={{ fontSize: 12 }}>
                            {v.origemNome ? <span className="badge badge-accent">{v.origemNome}</span> : <span style={{ color: 'var(--text-3)' }}>—</span>}
                          </td>
                          <td style={{ fontSize: 12, color: 'var(--text-2)' }}>
                            <ItensDaVenda itens={v.itens} formatarQtd={i => fmtQtdItem(i.produtoId, i.quantidade)}
                          onCancelar={i => setConfirmCancelItem({ vendaId: v.id, itemId: i.id!, nome: i.nomeProduto })}
                          podeCancelar={i => !!i.id && podeCancelarItem(v.itens, i)} />
                          </td>
                          <td>
                            {renderFormas(v)}
                          </td>
                          <td style={{ fontWeight: 600, color: 'var(--green)' }}>{fmt(v.totalFinal)}</td>
                          <td className="no-print">
                            <button className="btn-ghost" title="Excluir venda" style={{ color: 'var(--red)' }}
                              onClick={() => setConfirmDelVenda({
                                id: v.id, total: v.totalFinal, data: new Date(v.criadaEm),
                                hora: new Date(v.criadaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
                              })}>
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile */}
                <div className="fc-cards-mobile">
                  {[...vendasHoje].sort((a, b) => new Date(b.criadaEm).getTime() - new Date(a.criadaEm).getTime()).map(v => (
                    <div key={v.id} className="fc-card-mobile">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <span style={{ fontSize: 12, color: 'var(--text-3)' }}>
                            {new Date(v.criadaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <span style={{ marginLeft: 8, fontSize: 13 }}>{v.nomeCliente || '—'}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontWeight: 700, color: 'var(--green)' }}>{fmt(v.totalFinal)}</span>
                          <button className="btn-ghost no-print" title="Excluir venda" style={{ color: 'var(--red)' }}
                            onClick={() => setConfirmDelVenda({
                              id: v.id, total: v.totalFinal, data: new Date(v.criadaEm),
                              hora: new Date(v.criadaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
                            })}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      {v.origemNome && (
                        <div style={{ marginTop: 4 }}>
                          <span className="badge badge-accent" style={{ fontSize: 10 }}>{v.origemNome}</span>
                        </div>
                      )}
                      <div style={{ marginTop: 6, fontSize: 12, color: 'var(--text-2)' }}>
                        <ItensDaVenda itens={v.itens} formatarQtd={i => fmtQtdItem(i.produtoId, i.quantidade)}
                          onCancelar={i => setConfirmCancelItem({ vendaId: v.id, itemId: i.id!, nome: i.nomeProduto })}
                          podeCancelar={i => !!i.id && podeCancelarItem(v.itens, i)} />
                      </div>
                      <div style={{ marginTop: 6 }}>
                        {renderFormas(v)}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Recebimentos da carteira (fiado) feitos hoje — já contam no total do dia */}
          {recebimentosHoje.length > 0 && (
            <div className="card" style={{ marginTop: 16, padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', fontSize: 13, fontWeight: 500, color: 'var(--text-2)' }}>
                👛 Recebido da carteira hoje
              </div>
              {recebimentosHoje.map(r => (
                <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '10px 20px', borderBottom: '1px solid var(--border)', fontSize: 13 }}>
                  <div>
                    <strong>{r.clienteNome}</strong>
                    <span className={`badge badge-${r.forma === 'pix' ? 'blue' : r.forma === 'dinheiro' ? 'green' : 'accent'}`} style={{ marginLeft: 8 }}>
                      {LABEL_PAG[r.forma] ?? r.forma}
                    </span>
                    <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>
                      {r.abateu.length === 0 ? 'pagamento adiantado' : 'quitou venda de ' + r.abateu.map(a => {
                        const v = vendas.find(x => x.id === a.vendaId);
                        return v ? new Date(v.criadaEm).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '—';
                      }).filter((d, i, arr) => arr.indexOf(d) === i).join(', ')}
                    </div>
                  </div>
                  <span style={{ fontWeight: 600, color: 'var(--green)' }}>{fmt(r.valor)}</span>
                </div>
              ))}
            </div>
          )}

          {/* Total resumo no rodapé */}
          {vendasHoje.length > 0 && (
            <div className="card" style={{ marginTop: 16, padding: '14px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--text-2)' }}>
                  {vendasHoje.length} venda(s) · {(() => {
                    const itens = vendasHoje.flatMap(v => itensAtivos(v.itens));
                    let un = 0;
                    const frac: Record<string, number> = {};
                    itens.forEach(i => {
                      const prod = produtos.find(p => p.id === i.produtoId);
                      if (prod?.tipoVenda === 'fracionado') {
                        const u = prod.unidadeMedida ?? '';
                        frac[u] = (frac[u] ?? 0) + i.quantidade;
                      } else {
                        un += i.quantidade;
                      }
                    });
                    const partes = [
                      un > 0 ? `${un} itens` : '',
                      ...Object.entries(frac).map(([u, v]) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${u}`),
                    ].filter(Boolean);
                    return partes.length > 0 ? partes.join(' · ') + ' vendidos' : '0 itens vendidos';
                  })()}
                </span>
                <span style={{ fontWeight: 700, fontSize: 16, color: 'var(--green)' }}>{fmt(totalHoje)}</span>
              </div>
              {ajusteCaixaHoje !== 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>Total do dia</span>
                  <span style={{ fontWeight: 700, fontSize: 18 }}>{fmt(totalHoje + ajusteCaixaHoje)}</span>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ── DIÁRIO ── */}
      {aba === 'diario' && (
        <>
          <div className="fc-nav">
            <button className="btn-secondary fc-nav-btn" onClick={() => navMes(-1)}><ChevronLeft size={16} /></button>
            <span className="fc-nav-label">{MESES[mesRef]} {anoRef}</span>
            <button className="btn-secondary fc-nav-btn" onClick={() => navMes(1)}><ChevronRight size={16} /></button>
          </div>

          <div className="fc-stats">
            <div className="stat-card">
              <div className="stat-label"><TrendingUp size={12} style={{ verticalAlign: -1 }} /> Total do mês</div>
              <div className="stat-value" style={{ color: 'var(--green)' }}>{fmt(totalEntMes)}</div>
              <div className="stat-sub">{diasFluxo.filter(d => d.qtdVendas > 0).reduce((s, d) => s + d.qtdVendas, 0)} vendas</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><DollarSign size={12} style={{ verticalAlign: -1 }} /> Média por dia</div>
              <div className="stat-value" style={{ fontSize: 20 }}>{fmt(mediaVendaDia)}</div>
              <div className="stat-sub">{diasComVenda} dia(s) com vendas</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><TrendingDown size={12} style={{ verticalAlign: -1 }} /> Descontos</div>
              <div className="stat-value" style={{ fontSize: 20, color: 'var(--red)' }}>{fmt(totalDescMes)}</div>
              <div className="stat-sub">no mês</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><DollarSign size={12} style={{ verticalAlign: -1 }} /> Lucro do mês</div>
              <div className="stat-value" style={{ fontSize: 20, color: 'var(--accent)' }}>{fmt(totalLucroMes)}</div>
              <div className="stat-sub">vendas − custo</div>
            </div>
          </div>

          {/* Gráfico diário melhorado */}
          <div className="card fc-chart-card">
            <div className="fc-chart-title">Vendas por dia — {MESES[mesRef]} {anoRef}</div>
            <div className="fc-chart">
              {diasFluxo.map(d => (
                <div key={d.label} className={`fc-col${d.isHoje ? ' hoje' : ''}${d.isFuturo ? ' futuro' : ''}`}>
                  <div className="fc-col-valor">
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, width: '100%', flex: 1 }}>
                      <div className="fc-bar-wrap" style={{ position: 'relative', flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end' }}>
                        {d.entradas > 0 && <span className="fc-col-tip">{fmt(d.entradas)}</span>}
                        <div className="fc-bar fc-bar-entradas"
                          style={{ height: `${Math.max(d.entradas > 0 ? 4 : 0, (d.entradas / maxDia) * 100)}%`, width: '100%' }} />
                      </div>
                      <div className="fc-bar-wrap" style={{ position: 'relative', flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end' }}>
                        {d.lucro > 0 && <span className="fc-col-tip">{fmt(d.lucro)}</span>}
                        <div className="fc-bar fc-bar-lucro"
                          style={{ height: `${Math.max(d.lucro > 0 ? 4 : 0, (d.lucro / maxDia) * 100)}%`, width: '100%', background: 'var(--accent)' }} />
                      </div>
                    </div>
                  </div>
                  <div className="fc-col-label">{d.dia.getDate()}</div>
                  {d.isHoje && <div className="fc-hoje-dot" />}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 16, justifyContent: 'center', fontSize: 11, color: 'var(--text-3)', marginTop: 10 }}>
              <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--green)', marginRight: 4 }} />Entradas</span>
              <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--accent)', marginRight: 4 }} />Lucro</span>
            </div>
          </div>

          {/* Tabela diária — desktop */}
          <div className="card fc-table-desktop" style={{ padding: 0, overflow: 'hidden', marginTop: 16 }}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Dia</th><th>Qtd. vendas</th><th>Descontos</th><th>Lucro</th><th>Ajuste caixa</th><th>Entradas</th><th>Total</th><th>Barra</th><th></th></tr>
                </thead>
                <tbody>
                  {diasFluxo.filter(d => d.qtdVendas > 0 || d.ajusteCaixa !== 0 || d.recebidoCarteira > 0).map(d => (
                    <tr key={d.label} onClick={() => setDiaDetalhado(d.dia)}
                      style={{ cursor: 'pointer', ...(d.isHoje ? { background: 'var(--accent-bg)' } : {}) }}>
                      <td>
                        <span style={{ fontWeight: d.isHoje ? 600 : 400 }}>
                          {fmtDia(d.dia)}
                          {d.isHoje && <span className="badge badge-accent" style={{ marginLeft: 8, fontSize: 10 }}>Hoje</span>}
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-2)' }}>{d.qtdVendas}</td>
                      <td style={{ color: 'var(--red)', fontSize: 13 }}>{d.descontos > 0 ? `− ${fmt(d.descontos)}` : '—'}</td>
                      <td style={{ fontWeight: 600, color: 'var(--accent)' }}>{fmt(d.lucro)}</td>
                      <td style={{ fontSize: 13, color: d.ajusteCaixa === 0 ? 'var(--text-3)' : d.ajusteCaixa > 0 ? 'var(--green)' : 'var(--red)' }}>
                        {d.ajusteCaixa === 0 ? '—' : `${d.ajusteCaixa > 0 ? '+' : ''}${fmt(d.ajusteCaixa)}`}
                      </td>
                      <td style={{ fontWeight: 600, color: 'var(--green)' }}>{fmt(d.entradas)}</td>
                      <td style={{ fontWeight: 700 }}>{fmt(d.total)}</td>
                      <td style={{ width: 120 }}>
                        <div style={{ height: 6, background: 'var(--bg-3)', borderRadius: 3, overflow: 'hidden' }}>
                          <div style={{ height: '100%', borderRadius: 3, background: 'var(--green)', width: `${(d.entradas / maxDia) * 100}%`, opacity: 0.8 }} />
                        </div>
                      </td>
                      <td style={{ width: 100 }}>
                        <button className="btn-ghost" style={{ fontSize: 12 }} onClick={e => { e.stopPropagation(); setDiaDetalhado(d.dia); }}>
                          Detalhes
                        </button>
                      </td>
                    </tr>
                  ))}
                  {diasFluxo.filter(d => d.qtdVendas > 0 || d.ajusteCaixa !== 0 || d.recebidoCarteira > 0).length === 0 && (
                    <tr><td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-3)', padding: '32px 0' }}>Nenhuma venda neste mês.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cards mobile — dias */}
          <div className="fc-cards-mobile" style={{ marginTop: 16 }}>
            {diasFluxo.filter(d => d.qtdVendas > 0 || d.ajusteCaixa !== 0 || d.recebidoCarteira > 0).length === 0 ? (
              <div className="card" style={{ textAlign: 'center', color: 'var(--text-3)', padding: '32px' }}>Nenhuma venda neste mês.</div>
            ) : diasFluxo.filter(d => d.qtdVendas > 0 || d.ajusteCaixa !== 0 || d.recebidoCarteira > 0).map(d => (
              <div key={d.label} className="fc-card-mobile" onClick={() => setDiaDetalhado(d.dia)}
                style={{ cursor: 'pointer', ...(d.isHoje ? { background: 'var(--accent-bg)', borderColor: 'var(--accent-border)' } : {}) }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{fmtDia(d.dia)}</span>
                    {d.isHoje && <span className="badge badge-accent" style={{ marginLeft: 8, fontSize: 10 }}>Hoje</span>}
                  </div>
                  <span style={{ fontWeight: 700, color: 'var(--green)' }}>{fmt(d.entradas)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 12, color: 'var(--text-3)' }}>
                  <span>{d.qtdVendas} venda(s)</span>
                  {d.descontos > 0 && <span style={{ color: 'var(--red)' }}>− {fmt(d.descontos)} desc.</span>}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2, fontSize: 12 }}>
                  <span style={{ color: 'var(--text-3)' }}>Lucro</span>
                  <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{fmt(d.lucro)}</span>
                </div>
                {d.ajusteCaixa !== 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2, fontSize: 12 }}>
                    <span style={{ color: 'var(--text-3)' }}>Ajuste de caixa</span>
                    <span style={{ color: d.ajusteCaixa > 0 ? 'var(--green)' : 'var(--red)', fontWeight: 600 }}>
                      {d.ajusteCaixa > 0 ? '+' : ''}{fmt(d.ajusteCaixa)}
                    </span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, paddingTop: 4, borderTop: '1px solid var(--border)', fontSize: 13 }}>
                  <span style={{ fontWeight: 600 }}>Total</span>
                  <span style={{ fontWeight: 700 }}>{fmt(d.total)}</span>
                </div>
                <div style={{ marginTop: 8, height: 4, background: 'var(--bg-3)', borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{ height: '100%', borderRadius: 2, background: 'var(--green)', width: `${(d.entradas / maxDia) * 100}%` }} />
                </div>
                <button className="btn-secondary" style={{ width: '100%', marginTop: 10, fontSize: 12 }}
                  onClick={e => { e.stopPropagation(); setDiaDetalhado(d.dia); }}>
                  Ver detalhes das vendas
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ── MENSAL ── */}
      {aba === 'mensal' && (
        <>
          <div className="fc-nav">
            <button className="btn-secondary fc-nav-btn" onClick={() => navAno(-1)}><ChevronLeft size={16} /></button>
            <span className="fc-nav-label">{anoRef}</span>
            <button className="btn-secondary fc-nav-btn" onClick={() => navAno(1)}><ChevronRight size={16} /></button>
          </div>

          <div className="fc-stats">
            <div className="stat-card">
              <div className="stat-label"><TrendingUp size={12} style={{ verticalAlign: -1 }} /> Total do ano</div>
              <div className="stat-value" style={{ color: 'var(--green)' }}>{fmt(totalEntAno)}</div>
              <div className="stat-sub">{mesesFluxo.reduce((s, m) => s + m.qtdVendas, 0)} vendas</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Melhor mês</div>
              <div className="stat-value" style={{ fontSize: 16 }}>
                {mesesFluxo.reduce((best, m) => m.entradas > best.entradas ? m : best, mesesFluxo[0]).label}
              </div>
              <div className="stat-sub">{fmt(Math.max(...mesesFluxo.map(m => m.entradas)))}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><TrendingDown size={12} style={{ verticalAlign: -1 }} /> Descontos no ano</div>
              <div className="stat-value" style={{ fontSize: 20, color: 'var(--red)' }}>{fmt(totalDescAno)}</div>
              <div className="stat-sub">total concedido</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><DollarSign size={12} style={{ verticalAlign: -1 }} /> Lucro do ano</div>
              <div className="stat-value" style={{ fontSize: 20, color: 'var(--accent)' }}>{fmt(totalLucroAno)}</div>
              <div className="stat-sub">vendas − custo</div>
            </div>
          </div>

          {/* Gráfico mensal melhorado */}
          <div className="card fc-chart-card">
            <div className="fc-chart-title">Vendas por mês — {anoRef}</div>
            <div className="fc-chart fc-chart-mensal">
              {mesesFluxo.map(m => {
                const isMesAtual = m.mes === hoje.getMonth() && anoRef === hoje.getFullYear();
                const isFuturo   = anoRef > hoje.getFullYear() || (anoRef === hoje.getFullYear() && m.mes > hoje.getMonth());
                return (
                  <div key={m.mes} className={`fc-col${isMesAtual ? ' hoje' : ''}${isFuturo ? ' futuro' : ''}`}>
                    <div className="fc-col-valor">
                      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, width: '100%', flex: 1 }}>
                        <div className="fc-bar-wrap" style={{ position: 'relative', flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end' }}>
                        {m.entradas > 0 && <span className="fc-col-tip">{fmt(m.entradas)}</span>}
                        <div className="fc-bar fc-bar-entradas"
                          style={{ height: `${Math.max(m.entradas > 0 ? 4 : 0, (m.entradas / maxMes) * 100)}%`, width: '100%' }} />
                      </div>
                      <div className="fc-bar-wrap" style={{ position: 'relative', flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end' }}>
                        {m.lucro > 0 && <span className="fc-col-tip">{fmt(m.lucro)}</span>}
                        <div className="fc-bar fc-bar-lucro"
                          style={{ height: `${Math.max(m.lucro > 0 ? 4 : 0, (m.lucro / maxMes) * 100)}%`, width: '100%', background: 'var(--accent)' }} />
                      </div>
                      </div>
                    </div>
                    <div className="fc-col-label">{m.label}</div>
                    {isMesAtual && <div className="fc-hoje-dot" />}
                  </div>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 16, justifyContent: 'center', fontSize: 11, color: 'var(--text-3)', marginTop: 10 }}>
              <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--green)', marginRight: 4 }} />Entradas</span>
              <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--accent)', marginRight: 4 }} />Lucro</span>
            </div>
          </div>

          {/* Tabela mensal — desktop */}
          <div className="card fc-table-desktop" style={{ padding: 0, overflow: 'hidden', marginTop: 16 }}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Mês</th><th>Vendas</th><th>Descontos</th><th>Lucro</th><th>Ajuste caixa</th><th>Entradas</th><th>Total</th><th>Barra</th></tr>
                </thead>
                <tbody>
                  {mesesFluxo.map(m => {
                    const isMesAtual = m.mes === hoje.getMonth() && anoRef === hoje.getFullYear();
                    return (
                      <tr key={m.mes} style={isMesAtual ? { background: 'var(--accent-bg)' } : {}}>
                        <td>
                          <span style={{ fontWeight: isMesAtual ? 600 : 400 }}>
                            {MESES[m.mes]}
                            {isMesAtual && <span className="badge badge-accent" style={{ marginLeft: 8, fontSize: 10 }}>Atual</span>}
                          </span>
                        </td>
                        <td style={{ color: 'var(--text-2)' }}>{m.qtdVendas}</td>
                        <td style={{ color: 'var(--red)', fontSize: 13 }}>{m.descontos > 0 ? `− ${fmt(m.descontos)}` : '—'}</td>
                        <td style={{ fontWeight: 600, color: m.entradas > 0 ? 'var(--accent)' : 'var(--text-3)' }}>
                          {m.entradas > 0 ? fmt(m.lucro) : '—'}
                        </td>
                        <td style={{ fontSize: 13, color: m.ajusteCaixa === 0 ? 'var(--text-3)' : m.ajusteCaixa > 0 ? 'var(--green)' : 'var(--red)' }}>
                          {m.ajusteCaixa === 0 ? '—' : `${m.ajusteCaixa > 0 ? '+' : ''}${fmt(m.ajusteCaixa)}`}
                        </td>
                        <td style={{ fontWeight: 600, color: m.entradas > 0 ? 'var(--green)' : 'var(--text-3)' }}>
                          {m.entradas > 0 ? fmt(m.entradas) : '—'}
                        </td>
                        <td style={{ fontWeight: 700 }}>{m.total !== 0 ? fmt(m.total) : '—'}</td>
                        <td style={{ width: 120 }}>
                          <div style={{ height: 6, background: 'var(--bg-3)', borderRadius: 3, overflow: 'hidden' }}>
                            <div style={{ height: '100%', borderRadius: 3, background: 'var(--green)', width: `${(m.entradas / maxMes) * 100}%`, opacity: 0.8 }} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cards mobile — meses */}
          <div className="fc-cards-mobile" style={{ marginTop: 16 }}>
            {mesesFluxo.map(m => {
              const isMesAtual = m.mes === hoje.getMonth() && anoRef === hoje.getFullYear();
              return (
                <div key={m.mes} className="fc-card-mobile"
                  style={isMesAtual ? { background: 'var(--accent-bg)', borderColor: 'var(--accent-border)' } : {}}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <span style={{ fontWeight: 600, fontSize: 13 }}>{MESES[m.mes]}</span>
                      {isMesAtual && <span className="badge badge-accent" style={{ marginLeft: 8, fontSize: 10 }}>Atual</span>}
                    </div>
                    <span style={{ fontWeight: 700, color: m.entradas > 0 ? 'var(--green)' : 'var(--text-3)' }}>
                      {m.entradas > 0 ? fmt(m.entradas) : '—'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 12, color: 'var(--text-3)' }}>
                    <span>{m.qtdVendas} venda(s)</span>
                    {m.descontos > 0 && <span style={{ color: 'var(--red)' }}>− {fmt(m.descontos)} desc.</span>}
                  </div>
                  {m.entradas > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2, fontSize: 12 }}>
                      <span style={{ color: 'var(--text-3)' }}>Lucro</span>
                      <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{fmt(m.lucro)}</span>
                    </div>
                  )}
                  {m.ajusteCaixa !== 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2, fontSize: 12 }}>
                      <span style={{ color: 'var(--text-3)' }}>Ajuste de caixa</span>
                      <span style={{ color: m.ajusteCaixa > 0 ? 'var(--green)' : 'var(--red)', fontWeight: 600 }}>
                        {m.ajusteCaixa > 0 ? '+' : ''}{fmt(m.ajusteCaixa)}
                      </span>
                    </div>
                  )}
                  {m.total !== 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, paddingTop: 4, borderTop: '1px solid var(--border)', fontSize: 13 }}>
                      <span style={{ fontWeight: 600 }}>Total</span>
                      <span style={{ fontWeight: 700 }}>{fmt(m.total)}</span>
                    </div>
                  )}
                  {m.entradas > 0 && (
                    <div style={{ marginTop: 8, height: 4, background: 'var(--bg-3)', borderRadius: 2, overflow: 'hidden' }}>
                      <div style={{ height: '100%', borderRadius: 2, background: 'var(--green)', width: `${(m.entradas / maxMes) * 100}%` }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal detalhe do dia */}
      {diaDetalhado && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setDiaDetalhado(null)}>
          <div className="modal" style={{ maxWidth: 640 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>
                Vendas — {diaDetalhado.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
              </h2>
              <button className="btn-ghost" onClick={() => setDiaDetalhado(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, padding: '10px 14px', background: 'var(--bg-3)', borderRadius: 8 }}>
                <span style={{ fontSize: 13, color: 'var(--text-2)' }}>{vendasDiaDetalhado.length} venda(s)</span>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 700, color: 'var(--green)' }}>
                    {fmt(vendasDiaDetalhado.reduce((s, v) => s + v.totalFinal, 0))}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--accent)' }}>
                    Lucro: {fmt(vendasDiaDetalhado.reduce((s, v) => s + calcularLucroVenda(v, produtos), 0))}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {[...vendasDiaDetalhado].sort((a, b) => new Date(b.criadaEm).getTime() - new Date(a.criadaEm).getTime()).map(v => (
                  <div key={v.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <span style={{ fontSize: 12, color: 'var(--text-3)' }}>
                          {new Date(v.criadaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span style={{ marginLeft: 8, fontSize: 13, fontWeight: 500 }}>{v.nomeCliente || 'Sem cliente'}</span>
                        {v.origemNome && (
                          <span className="badge badge-accent" style={{ fontSize: 10, marginLeft: 6 }}>{v.origemNome}</span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 700, color: 'var(--green)' }}>{fmt(v.totalFinal)}</span>
                        {podeExcluirDiaDetalhado && (
                          <button className="btn-ghost" title="Excluir venda" style={{ color: 'var(--red)' }}
                            onClick={() => setConfirmDelVenda({
                              id: v.id, total: v.totalFinal, data: new Date(v.criadaEm),
                              hora: new Date(v.criadaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
                            })}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div style={{ marginTop: 6, fontSize: 12, color: 'var(--text-2)' }}>
                      <ItensDaVenda itens={v.itens} formatarQtd={i => fmtQtdItem(i.produtoId, i.quantidade)}
                          onCancelar={i => setConfirmCancelItem({ vendaId: v.id, itemId: i.id!, nome: i.nomeProduto })}
                          podeCancelar={i => !!i.id && podeCancelarItem(v.itens, i)} />
                    </div>
                    <div style={{ marginTop: 8 }}>
                      {renderFormas(v, true)}
                    </div>
                  </div>
                ))}
              </div>

              {diaDetalhado && carteira.recebimentos.some(r => mesmoDia(r.data, diaDetalhado)) && (
                <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-2)', marginBottom: 10 }}>👛 Recebido da carteira</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {carteira.recebimentos.filter(r => mesmoDia(r.data, diaDetalhado)).map(r => (
                      <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px', fontSize: 13 }}>
                        <span>{r.clienteNome} <span style={{ color: 'var(--text-3)' }}>· {LABEL_PAG[r.forma] ?? r.forma}</span></span>
                        <span style={{ fontWeight: 600, color: 'var(--green)' }}>+{fmt(r.valor)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {movimentosDiaDetalhado.length > 0 && (
                <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-2)', marginBottom: 10 }}>↕️ Entradas e sangrias</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {movimentosDiaDetalhado.map(m => (
                      <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 12px' }}>
                        <div>
                          <span style={{ fontWeight: 600, fontSize: 13, color: m.tipo === 'entrada' ? 'var(--green)' : 'var(--red)' }}>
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
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setDiaDetalhado(null)}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal editar movimento */}
      {editandoMovimento && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setEditandoMovimento(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Editar movimento</h2>
              <button className="btn-ghost" onClick={() => setEditandoMovimento(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="cx-tipo-toggle">
                  <button type="button" className={formEditMov.tipo === 'entrada' ? 'active' : ''} onClick={() => setFormEditMov(f => ({ ...f, tipo: 'entrada' }))}>Entrada</button>
                  <button type="button" className={formEditMov.tipo === 'saida' ? 'active' : ''} onClick={() => setFormEditMov(f => ({ ...f, tipo: 'saida' }))}>Sangria</button>
                </div>
                <div className="form-group">
                  <label className="form-label">Valor (R$) *</label>
                  <InputMoeda value={formEditMov.valor} onChange={v => setFormEditMov(f => ({ ...f, valor: v }))} placeholder="0,00" />
                </div>
                <div className="form-group">
                  <label className="form-label">Data</label>
                  <input type="date" value={formEditMov.data} max={dataLocalISO()}
                    onChange={e => setFormEditMov(f => ({ ...f, data: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Origem <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                  <select value={formEditMov.origemVendaId} onChange={e => setFormEditMov(f => ({ ...f, origemVendaId: e.target.value }))}>
                    <option value="">Não informar</option>
                    {origens.map(o => <option key={o.id} value={o.id}>{o.nome}</option>)}
                  </select>
                </div>
                {temFinanceiro && contas.length > 0 && (
                  <div className="form-group">
                    <label className="form-label">Conta bancária <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                    <select value={formEditMov.contaBancariaId} onChange={e => setFormEditMov(f => ({ ...f, contaBancariaId: e.target.value }))}>
                      <option value="">Não lançar no Financeiro</option>
                      {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                    </select>
                  </div>
                )}
                <div className="form-group">
                  <label className="form-label">Observação <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                  <input value={formEditMov.observacao} onChange={e => setFormEditMov(f => ({ ...f, observacao: e.target.value }))} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setEditandoMovimento(null)}>Cancelar</button>
              <button className="btn-primary" onClick={salvarEdicaoMovimento} disabled={salvandoEditMov}>
                {salvandoEditMov ? 'Salvando...' : 'Salvar alterações'}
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

      {/* Confirmar exclusão de venda */}
      {confirmDelVenda && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setConfirmDelVenda(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Excluir venda</h2>
              <button className="btn-ghost" onClick={() => setConfirmDelVenda(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Excluir a venda de <strong style={{ color: 'var(--text-1)' }}>{confirmDelVenda.data.toLocaleDateString('pt-BR')}</strong>,{' '}
                das <strong style={{ color: 'var(--text-1)' }}>{confirmDelVenda.hora}</strong>, de{' '}
                <strong style={{ color: 'var(--text-1)' }}>{fmt(confirmDelVenda.total)}</strong>?
              </p>
              <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 8 }}>
                O estoque dos produtos vendidos é devolvido automaticamente, assim como o uso de plano/agendamento
                e o crédito de loja usado, se houver. Só é possível excluir vendas do mês atual.
                A venda não se perde: dá para restaurá-la em <strong>Vendas excluídas</strong>.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setConfirmDelVenda(null)}>Cancelar</button>
              <button className="btn-danger" onClick={excluirVenda} disabled={excluindoVenda}>
                {excluindoVenda ? 'Excluindo...' : 'Excluir venda'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar cancelamento de um item */}
      {confirmCancelItem && (
        <div className="modal-overlay" role="presentation" onClick={e => e.target === e.currentTarget && setConfirmCancelItem(null)}
          onKeyDown={e => e.key === 'Escape' && setConfirmCancelItem(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Cancelar item</h2>
              <button className="btn-ghost" onClick={() => setConfirmCancelItem(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Cancelar <strong style={{ color: 'var(--text-1)' }}>{confirmCancelItem.nome}</strong> nesta venda?
              </p>
              <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 8 }}>
                A venda continua com os outros itens. O valor do item sai do total e do caixa (primeiro da carteira do cliente, depois das formas de
                pagamento, da última para a primeira) e o estoque volta. O item fica riscado, com o selo "Cancelado", o dia e o seu nome.
                Dá para desfazer em <strong>Vendas excluídas</strong>.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setConfirmCancelItem(null)}>Voltar</button>
              <button className="btn-danger" onClick={cancelarItemDaVenda} disabled={cancelandoItem}>
                {cancelandoItem ? 'Cancelando...' : 'Cancelar item'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
