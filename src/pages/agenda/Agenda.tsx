import { useState, useEffect } from 'react';
import { Plus, X, ChevronLeft, ChevronRight, Clock, Check, Ban, Trash2, Calendar as CalIcon, User } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import './Agenda.css';
import { dataLocalISO } from '../../utils/data';

interface Servico {
  id: string;
  nome: string;
  categoria: string;
  preco: number;
  duracaoMin: number;
  ativo: boolean;
}

interface Profissional {
  id: string;
  nome: string;
}

interface Agendamento {
  id: string;
  servicoId: string;
  nomeServico: string;
  clienteId?: string;
  nomeCliente?: string;
  profissionalId?: string;
  nomeProfissional?: string;
  preco: number;
  dataHora: string;
  duracaoMin: number;
  status: string;
  observacao?: string;
  pago: boolean; 
}

function fmt(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function hojeStr() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// Retorna array com os 7 dias da semana que contém 'base' (domingo a sábado)
function diasDaSemana(base: Date): Date[] {
  const inicio = new Date(base);
  inicio.setDate(base.getDate() - base.getDay()); // volta pro domingo
  inicio.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(inicio);
    d.setDate(inicio.getDate() + i);
    return d;
  });
}

// Retorna todos os dias do mês de 'base', com padding pro grid começar no domingo
function diasDoMesGrid(base: Date): (Date | null)[] {
  const ano = base.getFullYear();
  const mes = base.getMonth();
  const primeiro = new Date(ano, mes, 1);
  const totalDias = new Date(ano, mes + 1, 0).getDate();
  const padInicio = primeiro.getDay(); // quantos vazios antes do dia 1
  const celulas: (Date | null)[] = [];
  for (let i = 0; i < padInicio; i++) celulas.push(null);
  for (let d = 1; d <= totalDias; d++) celulas.push(new Date(ano, mes, d));
  return celulas;
}

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Gera faixas de 30 min entre início e fim (ex: "08:00", "08:30"...)
function gerarFaixas(horaInicio: number, horaFim: number): string[] {
  const faixas: string[] = [];
  for (let h = horaInicio; h < horaFim; h++) {
    faixas.push(`${String(h).padStart(2, '0')}:00`);
    faixas.push(`${String(h).padStart(2, '0')}:30`);
  }
  return faixas;
}

// Extrai "HH:MM" direto da string, sem aplicar fuso
function horaLocal(iso: string): string {
  // formato esperado: "2026-07-01T08:30:00" (com ou sem Z/offset)
  const t = iso.includes('T') ? iso.split('T')[1] : iso.split(' ')[1] ?? '';
  const [h, m] = t.split(':');
  return `${(h ?? '00').padStart(2, '0')}:${(m ?? '00').padStart(2, '0')}`;
}

const STATUS_INFO: Record<string, { label: string; cor: string; bg: string }> = {
  agendado:  { label: 'Agendado',  cor: 'var(--blue, #6366f1)', bg: 'rgba(99,102,241,0.1)' },
  concluido: { label: 'Concluído', cor: 'var(--green)',         bg: 'var(--green-bg)' },
  cancelado: { label: 'Cancelado', cor: 'var(--red)',           bg: 'rgba(248,113,113,0.1)' },
};

export function Agenda() {
  const { clientes } = useApp();
  const { sucesso, erro } = useToast();
  const [dia, setDia] = useState<Date>(hojeStr());
  const [horaInicio, setHoraInicio] = useState(8);
  const [horaFim, setHoraFim] = useState(18);
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [profissionais, setProfissionais] = useState<Profissional[]>([]);
  const [modal, setModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({
    servicoId: '', clienteId: '', nomeCliente: '', preco: 0,
    hora: '08:00', duracaoMin: 30, observacao: '',
    profissionalId: '',
  });
  const [buscaCli, setBuscaCli] = useState('');
  const [showCli, setShowCli] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState<Agendamento | null>(null);
  // Regras do plano de assinatura do cliente (dias permitidos e total de usos no mês) para o dia do agendamento
  type InfoPlano = {
    temPlano: boolean; emDia: boolean; servicosIncluidos: string[]; planoNome?: string;
    limiteUsosMes?: number | null; usosNoMes?: number; usosAgendados?: number;
    diaPermitido?: boolean; diasPermitidosTexto?: string;
  };
  const [infoPlano, setInfoPlano] = useState<InfoPlano | null>(null);
  const [usoAgendamentoOriginal, setUsoAgendamentoOriginal] = useState(false);
  const faixas = gerarFaixas(horaInicio, horaFim);
  const [carregandoFaixa, setCarregandoFaixa] = useState(true);
  const [visao, setVisao] = useState<'dia' | 'semana' | 'mes'>('dia');
  const [pendentes, setPendentes] = useState<Agendamento[]>([]);
  const [modalPausa, setModalPausa] = useState(false);
  const [pausaAte, setPausaAte] = useState('');
  const [pausaMensagem, setPausaMensagem] = useState('');
  const [pausaAtiva, setPausaAtiva] = useState<{ pausaAte: string | null; pausaMensagem: string | null }>({ pausaAte: null, pausaMensagem: null });
  const [salvandoPausa, setSalvandoPausa] = useState(false);
  const [temFuncionarios, setTemFuncionarios] = useState(false);

  useEffect(() => {
    api.get<Servico[]>('/api/servicos').then(s => setServicos(s.filter(x => x.ativo))).catch(() => {});
  }, []);

  useEffect(() => {
    api.get<Profissional[]>('/api/funcionarios/ativos').then(setProfissionais).catch(() => {});
  }, []);

  useEffect(() => {
    api.get<any>('/api/loja/situacao').then(res => {
      if (typeof res?.agendaHoraInicio === 'number') setHoraInicio(res.agendaHoraInicio);
      if (typeof res?.agendaHoraFim === 'number') setHoraFim(res.agendaHoraFim);
      setPausaAtiva({ pausaAte: res?.pausaAte ?? null, pausaMensagem: res?.pausaMensagem ?? null });
      if (Array.isArray(res?.modulosAtivos)) setTemFuncionarios(res.modulosAtivos.includes('funcionarios'));
    }).catch(() => {}).finally(() => setCarregandoFaixa(false));
  }, []);

  function abrirModalPausa() {
    setPausaAte(pausaAtiva.pausaAte ? pausaAtiva.pausaAte.slice(0, 10) : '');
    setPausaMensagem(pausaAtiva.pausaMensagem ?? 'Estamos temporariamente fechados. Voltamos em breve!');
    setModalPausa(true);
  }

  async function salvarPausa(ativar: boolean) {
    setSalvandoPausa(true);
    try {
      const res = await api.patch<any>('/api/loja/pausa-agendamento', {
        ativar,
        pausaAte: ativar ? pausaAte : null,
        mensagem: ativar ? pausaMensagem : null,
      });
      setPausaAtiva({ pausaAte: res.pausaAte, pausaMensagem: res.pausaMensagem });
      sucesso(ativar ? 'Agendamentos pausados até a data escolhida.' : 'Pausa removida — agendamentos liberados.');
      setModalPausa(false);
    } catch (e) {
      erro((e as Error).message);
    } finally {
      setSalvandoPausa(false);
    }
  }

  useEffect(() => { carregar(); }, [dia, visao]);
  useEffect(() => { carregarPendentes(); }, []);

  useEffect(() => {
    function aoReceberPullToRefresh() {
      carregar();
      carregarPendentes();
    }
    window.addEventListener('pullToRefresh', aoReceberPullToRefresh);
    return () => window.removeEventListener('pullToRefresh', aoReceberPullToRefresh);
  }, [dia, visao]);

  function carregarPendentes() {
    api.get<Agendamento[]>('/api/agendamentos/pendentes').then(setPendentes).catch(() => {});
  }

  function carregar() {
    let url = '';
    if (visao === 'dia') {
      url = `/api/agendamentos?data=${ymd(dia)}`;
    } else if (visao === 'semana') {
      const semana = diasDaSemana(dia);
      url = `/api/agendamentos?de=${ymd(semana[0])}&ate=${ymd(semana[6])}`;
    } else {
      const ano = dia.getFullYear();
      const mes = dia.getMonth();
      const primeiro = new Date(ano, mes, 1);
      const ultimo = new Date(ano, mes + 1, 0);
      url = `/api/agendamentos?de=${ymd(primeiro)}&ate=${ymd(ultimo)}`;
    }
    api.get<Agendamento[]>(url).then(setAgendamentos).catch(() => {});
  }

  function navDia(delta: number) {
    const novo = new Date(dia);
    novo.setDate(novo.getDate() + delta);
    setDia(novo);
  }

  const ehHoje = dia.toDateString() === new Date().toDateString();

  function abrirNovo(hora?: string) {
    setUsoAgendamentoOriginal(false);
    setEditId(null);
    setForm({
      servicoId: servicos[0]?.id ?? '',
      clienteId: '', nomeCliente: '',
      preco: servicos[0]?.preco ?? 0,
      hora: hora ?? `${String(horaInicio).padStart(2, '0')}:00`,
      duracaoMin: servicos[0]?.duracaoMin ?? 30,
      observacao: '',
      profissionalId: '',
    });
    setBuscaCli('');
    setModal(true);
  }

  function abrirEditar(a: Agendamento) {
    setEditId(a.id);
    setUsoAgendamentoOriginal(a.status !== 'cancelado' && !(a as any).pago);
    setForm({
      servicoId: a.servicoId,
      clienteId: a.clienteId ?? '',
      nomeCliente: a.nomeCliente ?? '',
      preco: a.preco,
      hora: horaLocal(a.dataHora),
      duracaoMin: a.duracaoMin,
      observacao: a.observacao ?? '',
      profissionalId: a.profissionalId ?? '',
    });
    setBuscaCli(a.clienteId ? '' : (a.nomeCliente ?? ''));
    setModal(true);
  }

  useEffect(() => {
    if (!modal || !form.clienteId) { setInfoPlano(null); return; }
    const ymdDia = `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, '0')}-${String(dia.getDate()).padStart(2, '0')}`;
    let ativo = true;
    api.get<InfoPlano>(`/api/planos/cliente/${form.clienteId}?data=${ymdDia}`)
      .then(r => { if (ativo) setInfoPlano(r); })
      .catch(() => { if (ativo) setInfoPlano(null); });
    return () => { ativo = false; };
  }, [modal, form.clienteId, dia]);

  // Validação do plano: o serviço escolhido está incluso no plano do cliente?
  const planoCobre = !!(infoPlano?.temPlano && infoPlano.emDia && form.servicoId && infoPlano.servicosIncluidos.includes(form.servicoId));
  const usadosEAgendados = (infoPlano?.usosNoMes ?? 0) + (infoPlano?.usosAgendados ?? 0) - (editId && usoAgendamentoOriginal ? 1 : 0);
  const limitePlano = infoPlano?.limiteUsosMes ?? null;
  const erroPlano =
    planoCobre && infoPlano?.diaPermitido === false
      ? `O plano ${infoPlano.planoNome ? `"${infoPlano.planoNome}" ` : ''}só pode ser usado em: ${infoPlano.diasPermitidosTexto}. Escolha outro dia.`
      : planoCobre && limitePlano != null && usadosEAgendados + 1 > limitePlano
        ? `O plano permite ${limitePlano} uso(s) por mês e já há ${usadosEAgendados} usado(s) ou agendado(s) neste mês.`
        : '';

  async function salvar() {
    if (!form.servicoId) { erro('Escolha um serviço.'); return; }
    if (erroPlano) { erro(erroPlano); return; }
    setSaving(true);
    try {
      // Monta a data/hora como string local (sem conversão UTC, evita bug de fuso)
      const ano = dia.getFullYear();
      const mes = String(dia.getMonth() + 1).padStart(2, '0');
      const d = String(dia.getDate()).padStart(2, '0');
      const dataHoraLocal = `${ano}-${mes}-${d}T${form.hora}:00`;

      const payload = {
        servicoId: form.servicoId,
        clienteId: form.clienteId || null,
        nomeCliente: form.clienteId ? null : (form.nomeCliente || null),
        preco: form.preco,
        dataHora: dataHoraLocal,
        duracaoMin: form.duracaoMin,
        observacao: form.observacao || null,
        profissionalId: form.profissionalId || null,
      };

      if (editId) {
        await api.put(`/api/agendamentos/${editId}`, payload);
      } else {
        await api.post('/api/agendamentos', payload);
      }
      carregar();
      sucesso(editId ? 'Agendamento atualizado.' : 'Agendamento criado.');
      setModal(false);
    } catch (e) {
      erro('Erro ao salvar: ' + (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function mudarStatus(a: Agendamento, status: string) {
    try {
      await api.patch(`/api/agendamentos/${a.id}/status`, { status });
      carregar();
      sucesso(status === 'concluido' ? 'Marcado como concluído.' : status === 'cancelado' ? 'Agendamento cancelado.' : 'Reaberto.');
    } catch (e) {
      erro((e as Error).message);
    }
  }

  async function aprovarPendente(a: Agendamento) {
    try {
      await api.patch(`/api/agendamentos/${a.id}/status`, { status: 'agendado' });
      carregarPendentes();
      carregar();
      sucesso('Agendamento aprovado!');
    } catch (e) {
      erro((e as Error).message);
    }
  }

  async function recusarPendente(a: Agendamento) {
    try {
      await api.patch(`/api/agendamentos/${a.id}/status`, { status: 'cancelado' });
      carregarPendentes();
      carregar();
      sucesso('Agendamento recusado.');
    } catch (e) {
      erro((e as Error).message);
    }
  }

  async function excluir() {
    if (!confirmDel) return;
    try {
      await api.delete(`/api/agendamentos/${confirmDel.id}`);
      carregar();
      sucesso('Agendamento excluído.');
      setConfirmDel(null);
    } catch (e) {
      erro((e as Error).message);
      setConfirmDel(null);
    }
  }

  const cliFiltrados = clientes.filter(c =>
    c.nome.toLowerCase().includes(buscaCli.toLowerCase()) || c.telefone.includes(buscaCli)
  );

 // Minutos desde 00:00 do horário de início do agendamento
  function minInicio(a: Agendamento): number {
    const t = horaLocal(a.dataHora);
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  }

  // Para cada faixa, retorna os agendamentos com um flag "inicio" (true = começa aqui, false = continuação)
  function agsNaFaixa(faixa: string) {
    const [fh, fm] = faixa.split(':').map(Number);
    const inicioFaixa = fh * 60 + fm;
    const fimFaixa = inicioFaixa + 30;
    return agendamentos
      .map(a => {
        const ini = minInicio(a);
        const fimAg = ini + (a.duracaoMin || 30);
        // O agendamento aparece nesta faixa se ele se sobrepõe à janela da faixa
        const apareceAqui = ini < fimFaixa && fimAg > inicioFaixa;
        const comecaAqui = ini >= inicioFaixa && ini < fimFaixa;
        return apareceAqui ? { a, comecaAqui } : null;
      })
      .filter((x): x is { a: Agendamento; comecaAqui: boolean } => x !== null);
  }

  function mudarHoraInicio(v: number) {
    setHoraInicio(v);
    api.patch('/api/loja/agenda-horario', { horaInicio: v, horaFim }).catch(() => {});
  }

  function mudarHoraFim(v: number) {
    setHoraFim(v);
    api.patch('/api/loja/agenda-horario', { horaInicio, horaFim: v }).catch(() => {});
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Agenda</h1>
          <p className="page-subtitle">{agendamentos.length} agendamento(s)</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="cat-tabs">
            <button className={`cat-tab${visao === 'dia' ? ' active' : ''}`} onClick={() => setVisao('dia')}>Dia</button>
            <button className={`cat-tab${visao === 'semana' ? ' active' : ''}`} onClick={() => setVisao('semana')}>Semana</button>
            <button className={`cat-tab${visao === 'mes' ? ' active' : ''}`} onClick={() => setVisao('mes')}>Mês</button>
          </div>
          <button className={pausaAtiva.pausaAte ? 'btn-secondary' : 'btn-secondary'}
            style={pausaAtiva.pausaAte ? { color: 'var(--red)', borderColor: 'rgba(248,113,113,0.3)' } : {}}
            onClick={abrirModalPausa}>
            <Ban size={14} style={{ verticalAlign: -2 }} /> {pausaAtiva.pausaAte ? 'Pausa ativa' : 'Pausar agendamento'}
          </button>
          <button className="btn-primary" onClick={() => abrirNovo()}>
            <Plus size={15} style={{ verticalAlign: -2 }} /> Novo agendamento
          </button>
        </div>
      </div>

      {pausaAtiva.pausaAte && (
        <div className="card" style={{ marginBottom: 16, borderColor: 'rgba(248,113,113,0.3)', background: 'rgba(248,113,113,0.06)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Ban size={16} style={{ color: 'var(--red)' }} />
            <strong style={{ fontSize: 14 }}>Agendamentos online pausados</strong>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 6 }}>
            "{pausaAtiva.pausaMensagem}" — até {new Date(pausaAtiva.pausaAte).toLocaleDateString('pt-BR')}
          </p>
          <button className="btn-secondary" style={{ fontSize: 12, marginTop: 8 }} onClick={() => salvarPausa(false)}>
            Reativar agendamentos agora
          </button>
        </div>
      )}

      {/* Banner de pendentes de aprovação (agendamentos online) */}
      {pendentes.length > 0 && (
        <div className="card" style={{ marginBottom: 16, borderColor: 'var(--accent-border)', background: 'var(--accent-bg)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Clock size={16} style={{ color: 'var(--accent)' }} />
            <strong style={{ fontSize: 14 }}>
              {pendentes.length} agendamento(s) online aguardando sua aprovação
            </strong>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pendentes.map(p => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 12px', background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 8, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>
                    {p.nomeServico}
                    <span style={{ fontWeight: 400, color: 'var(--text-3)', marginLeft: 6 }}>{fmt(p.preco)}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-2)' }}>
                    {p.nomeCliente || 'Sem cliente'} · {new Date(p.dataHora).toLocaleDateString('pt-BR')} às {horaLocal(p.dataHora)}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <button className="btn-primary" style={{ fontSize: 12, padding: '6px 12px' }} onClick={() => aprovarPendente(p)}>
                    <Check size={13} style={{ verticalAlign: -2 }} /> Aprovar
                  </button>
                  <button className="btn-secondary" style={{ fontSize: 12, padding: '6px 12px', color: 'var(--red)' }} onClick={() => recusarPendente(p)}>
                    <Ban size={13} style={{ verticalAlign: -2 }} /> Recusar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Navegação de dia + faixa */}
      {visao === 'dia' && (
        <>
        <div className="card" style={{ padding: 14, marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button className="btn-secondary" onClick={() => navDia(-1)} style={{ padding: '6px 10px' }}><ChevronLeft size={16} /></button>
            <button className="btn-secondary" onClick={() => setDia(hojeStr())} style={{ padding: '6px 14px' }}>Hoje</button>
            <button className="btn-secondary" onClick={() => navDia(1)} style={{ padding: '6px 10px' }}><ChevronRight size={16} /></button>
            <span className="cap-primeira" style={{ fontWeight: 600, fontSize: 15, marginLeft: 8 }}>
              {dia.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
              {ehHoje && <span className="badge badge-accent" style={{ marginLeft: 8, fontSize: 10 }}>Hoje</span>}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <Clock size={14} style={{ color: 'var(--text-3)' }} />
            <span style={{ color: 'var(--text-3)' }}>Faixa:</span>
            <select value={horaInicio} onChange={e => mudarHoraInicio(+e.target.value)} style={{ width: 'auto', padding: '4px 8px' }}>
              {Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{String(i).padStart(2, '0')}:00</option>)}
            </select>
            <span style={{ color: 'var(--text-3)' }}>até</span>
            <select value={horaFim} onChange={e => mudarHoraFim(+e.target.value)} style={{ width: 'auto', padding: '4px 8px' }}>
              {Array.from({ length: 24 }, (_, i) => i + 1).map(i => <option key={i} value={i}>{String(i).padStart(2, '0')}:00</option>)}
            </select>
          </div>
        </div>

        {/* Grade de horários */}
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {carregandoFaixa ? (
            <div className="empty" style={{ padding: '40px 0' }}>
              <CalIcon size={32} /><p>Carregando agenda...</p>
            </div>
          ) : servicos.length === 0 ? (
            <div className="empty" style={{ padding: '40px 0' }}>
              <CalIcon size={32} /><p>Cadastre serviços antes de agendar.</p>
            </div>
          ) : (
            <div className="agenda-grade">
              {faixas.map(faixa => {
                const ags = agsNaFaixa(faixa);
                const temInicio = ags.some(x => x.comecaAqui);
                return (
                  <div key={faixa} className="agenda-linha">
                    <div className="agenda-hora">{faixa}</div>
                    <div className="agenda-slot">
                      {ags.length === 0 ? (
                        <button className="agenda-vazio" onClick={() => abrirNovo(faixa)}>
                          <Plus size={13} /> Agendar
                        </button>
                      ) : (
                        <>
                        {ags.map(({ a, comecaAqui }) => {
                          const info = STATUS_INFO[a.status] ?? STATUS_INFO.agendado;
                          // Faixa de continuação: versão discreta, sem ações
                          if (!comecaAqui) {
                            return (
                              <div key={a.id} className="agenda-card agenda-card-cont" style={{ borderLeft: `3px solid ${info.cor}`, background: info.bg, opacity: a.status === 'cancelado' ? 0.5 : 0.75 }}>
                                <span style={{ fontSize: 11, color: 'var(--text-3)', fontStyle: 'italic' }}>{a.nomeServico} (continuação)</span>
                              </div>
                            );
                          }
                          // Faixa de início: card completo
                          return (
                            <div key={a.id} className="agenda-card" style={{ borderLeft: `3px solid ${info.cor}`, background: info.bg, opacity: a.status === 'cancelado' ? 0.6 : 1 }}>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontWeight: 600, fontSize: 13 }}>
                                  {a.nomeServico}
                                  <span style={{ fontWeight: 400, color: 'var(--text-3)', marginLeft: 6 }}>{fmt(a.preco)}</span>
                                </div>
                                <div style={{ fontSize: 12, color: 'var(--text-2)' }}>
                                  {a.nomeCliente || 'Sem cliente'} · {a.duracaoMin}min
                                  {a.status === 'cancelado' && (
                                    <span style={{ marginLeft: 6, color: info.cor, fontWeight: 500 }}>· {info.label}</span>
                                  )}
                                  {a.status === 'concluido' && (
                                    a.pago
                                      ? <span style={{ marginLeft: 6, color: 'var(--green)', fontWeight: 600 }}>· 💰 Pago</span>
                                      : <span style={{ marginLeft: 6, color: '#d97706', fontWeight: 600 }}>· ⏳ Pendente</span>
                                  )}
                                </div>
                                {a.nomeProfissional && (
                                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 3, fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>
                                    <User size={12} style={{ verticalAlign: -1 }} /> {a.nomeProfissional}
                                  </div>
                                )}
                                {a.observacao && <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 2 }}>{a.observacao}</div>}
                              </div>
                              <div className="agenda-acoes">
                                {a.status !== 'concluido' && (
                                  <button className="btn-ghost" title="Concluir" style={{ color: 'var(--green)', padding: 4 }} onClick={() => mudarStatus(a, 'concluido')}><Check size={14} /></button>
                                )}
                                {!a.pago && a.status !== 'cancelado' && (
                                  <button className="btn-ghost" title="Cancelar" style={{ color: 'var(--red)', padding: 4 }} onClick={() => mudarStatus(a, 'cancelado')}><Ban size={14} /></button>
                                )}
                                <button className="btn-ghost" title="Editar" style={{ padding: 4 }} onClick={() => abrirEditar(a)}><span style={{ fontSize: 11 }}>✎</span></button>
                                {!a.pago && (
                                  <button className="btn-ghost" title="Excluir" style={{ color: 'var(--red)', padding: 4 }} onClick={() => setConfirmDel(a)}><Trash2 size={13} /></button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                        {temFuncionarios && temInicio && (
                          <button className="agenda-vazio" style={{ marginTop: 4, padding: '6px 8px', fontSize: 11 }} onClick={() => abrirNovo(faixa)}>
                            <Plus size={12} /> Agendar outro
                          </button>
                        )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </>
      )}

      {/* ── VISÃO SEMANA ── */}
      {visao === 'semana' && (
        <>
          <div className="card" style={{ padding: 14, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <button className="btn-secondary" onClick={() => { const d = new Date(dia); d.setDate(d.getDate() - 7); setDia(d); }} style={{ padding: '6px 10px' }}><ChevronLeft size={16} /></button>
            <button className="btn-secondary" onClick={() => setDia(hojeStr())} style={{ padding: '6px 14px' }}>Hoje</button>
            <button className="btn-secondary" onClick={() => { const d = new Date(dia); d.setDate(d.getDate() + 7); setDia(d); }} style={{ padding: '6px 10px' }}><ChevronRight size={16} /></button>
            <span style={{ fontWeight: 600, fontSize: 14, marginLeft: 8 }}>
              {diasDaSemana(dia)[0].toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} — {diasDaSemana(dia)[6].toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {diasDaSemana(dia).map(d => {
              const doDia = agendamentos
                .filter(a => ymd(new Date(a.dataHora)) === ymd(d))
                .sort((a, b) => a.dataHora.localeCompare(b.dataHora));
              const ehHojeDia = d.toDateString() === new Date().toDateString();
              return (
                <div key={ymd(d)} className="card" style={{ padding: 0, overflow: 'hidden' }}>
                  <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: ehHojeDia ? 'var(--accent-bg)' : 'transparent' }}>
                    <span className="cap-primeira" style={{ fontWeight: 600, fontSize: 13 }}>
                      {d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })}
                      {ehHojeDia && <span className="badge badge-accent" style={{ marginLeft: 8, fontSize: 10 }}>Hoje</span>}
                    </span>
                    <button className="btn-ghost" style={{ fontSize: 12, padding: '2px 8px' }} onClick={() => { setDia(new Date(d)); setVisao('dia'); }}>Ver dia →</button>
                  </div>
                  {doDia.length === 0 ? (
                    <div style={{ padding: '14px', fontSize: 12, color: 'var(--text-3)' }}>Nenhum agendamento.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      {doDia.map(a => {
                        const info = STATUS_INFO[a.status] ?? STATUS_INFO.agendado;
                        return (
                          <div key={a.id} style={{ padding: '8px 14px', borderBottom: '1px solid var(--border)', borderLeft: `3px solid ${info.cor}`, opacity: a.status === 'cancelado' ? 0.6 : 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <div style={{ minWidth: 0 }}>
                              <span style={{ fontWeight: 600, fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>{horaLocal(a.dataHora)}</span>
                              <span style={{ marginLeft: 8, fontSize: 13 }}>{a.nomeServico}</span>
                              <div style={{ fontSize: 12, color: 'var(--text-2)' }}>{a.nomeCliente || 'Sem cliente'} · {fmt(a.preco)}</div>
                            </div>
                            <button className="btn-ghost" title="Editar" style={{ padding: 4, flexShrink: 0 }} onClick={() => { setDia(new Date(d)); abrirEditar(a); }}><span style={{ fontSize: 11 }}>✎</span></button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ── VISÃO MÊS ── */}
      {visao === 'mes' && (
        <>
          <div className="card" style={{ padding: 14, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <button className="btn-secondary" onClick={() => { const d = new Date(dia); d.setMonth(d.getMonth() - 1); setDia(d); }} style={{ padding: '6px 10px' }}><ChevronLeft size={16} /></button>
            <button className="btn-secondary" onClick={() => setDia(hojeStr())} style={{ padding: '6px 14px' }}>Hoje</button>
            <button className="btn-secondary" onClick={() => { const d = new Date(dia); d.setMonth(d.getMonth() + 1); setDia(d); }} style={{ padding: '6px 10px' }}><ChevronRight size={16} /></button>
            <span className="cap-primeira" style={{ fontWeight: 600, fontSize: 15, marginLeft: 8 }}>
              {dia.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
            </span>
          </div>

          <div className="card" style={{ padding: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginBottom: 8 }}>
              {['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(d => (
                <div key={d} style={{ textAlign: 'center', fontSize: 11, fontWeight: 600, color: 'var(--text-3)' }}>{d}</div>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
              {diasDoMesGrid(dia).map((d, i) => {
                if (!d) return <div key={`v${i}`} />;
                const qtd = agendamentos.filter(a => ymd(new Date(a.dataHora)) === ymd(d) && a.status !== 'cancelado').length;
                const ehHojeDia = d.toDateString() === new Date().toDateString();
                return (
                  <button key={ymd(d)}
                    onClick={() => { setDia(new Date(d)); setVisao('dia'); }}
                    style={{
                      aspectRatio: '1', border: '1px solid var(--border)', borderRadius: 8,
                      background: ehHojeDia ? 'var(--accent-bg)' : 'transparent',
                      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                      gap: 4, cursor: 'pointer', padding: 4,
                    }}>
                    <span style={{ fontSize: 13, fontWeight: ehHojeDia ? 700 : 400 }}>{d.getDate()}</span>
                    {qtd > 0 && (
                      <span className="badge badge-accent" style={{ fontSize: 9, padding: '1px 5px' }}>{qtd}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Modal novo/editar */}
      {modal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(false)}>
          <div className="modal" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>{editId ? 'Editar agendamento' : 'Novo agendamento'}</h2>
              <button className="btn-ghost" onClick={() => setModal(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Serviço */}
                <div className="form-group">
                  <label className="form-label">Serviço *</label>
                  <select value={form.servicoId} onChange={e => {
                      const s = servicos.find(x => x.id === e.target.value);
                      setForm(f => ({ ...f, servicoId: e.target.value, preco: s?.preco ?? f.preco, duracaoMin: s?.duracaoMin ?? f.duracaoMin }));
                    }}>
                    {servicos.map(s => <option key={s.id} value={s.id}>{s.nome} — {fmt(s.preco)}</option>)}
                  </select>
                </div>

                {/* Cliente (cadastrado ou avulso) */}
                <div className="form-group">
                  <label className="form-label">Cliente</label>
                  {form.clienteId ? (
                    <div className="cx-cliente-sel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--accent-bg)', border: '1px solid var(--accent-border)', borderRadius: 6, padding: '8px 12px' }}>
                      <span style={{ fontSize: 13, fontWeight: 500 }}>{clientes.find(c => c.id === form.clienteId)?.nome}</span>
                      <button className="btn-ghost" onClick={() => setForm(f => ({ ...f, clienteId: '' }))}><X size={13} /></button>
                    </div>
                  ) : (
                    <div style={{ position: 'relative' }}>
                      <input placeholder="Buscar cliente ou digite um nome avulso"
                        value={buscaCli}
                        onChange={e => { setBuscaCli(e.target.value); setForm(f => ({ ...f, nomeCliente: e.target.value })); setShowCli(true); }}
                        onFocus={() => setShowCli(true)}
                        onBlur={() => setTimeout(() => setShowCli(false), 150)} />
                      {showCli && buscaCli && cliFiltrados.length > 0 && (
                        <div className="cx-dropdown" style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'var(--bg-2)', border: '1px solid var(--border-2)', borderRadius: 8, zIndex: 50, maxHeight: 200, overflowY: 'auto' }}>
                          {cliFiltrados.slice(0, 5).map(c => (
                            <button key={c.id} className="cx-dropdown-item" style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 12px', background: 'transparent', borderBottom: '1px solid var(--border)' }}
                              onMouseDown={() => { setForm(f => ({ ...f, clienteId: c.id, nomeCliente: '' })); setBuscaCli(''); setShowCli(false); }}>
                              <div style={{ fontSize: 13, fontWeight: 500 }}>{c.nome}</div>
                              <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{c.telefone}</div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>Deixe um nome digitado para cliente avulso, ou escolha um cadastrado.</p>
                </div>

                 {/* Profissional */}
                {profissionais.length > 0 && (
                  <div className="form-group">
                    <label className="form-label">Profissional</label>
                    <select value={form.profissionalId} onChange={e => setForm(f => ({ ...f, profissionalId: e.target.value }))}>
                      <option value="">Sem profissional definido</option>
                      {profissionais.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                    </select>
                  </div>
                )}

                {/* Hora + duração + preço */}
                <div className="agenda-form-row">
                  <div className="form-group">
                    <label className="form-label">Hora</label>
                    <input type="time" value={form.hora} onChange={e => setForm(f => ({ ...f, hora: e.target.value }))} />
                  </div>
                 <div className="form-group">
                    <label className="form-label">Duração (min)</label>
                    <input type="number" min={5} step={5}
                      value={form.duracaoMin === 0 ? '' : form.duracaoMin}
                      onChange={e => setForm(f => ({ ...f, duracaoMin: e.target.value === '' ? 0 : +e.target.value }))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Preço (R$)</label>
                    <input type="number" min={0} step={0.01} value={form.preco === 0 ? '' : form.preco} onChange={e => setForm(f => ({ ...f, preco: e.target.value === '' ? 0 : +e.target.value }))} />
                  </div>
                </div>

                {/* Regras do plano */}
                {planoCobre && (
                  erroPlano ? (
                    <div style={{ fontSize: 12, color: 'var(--red)', background: 'var(--red-bg)', border: '1px solid color-mix(in srgb, var(--red) 30%, transparent)', borderRadius: 8, padding: '8px 12px' }}>
                      {erroPlano}
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: 'var(--text-2)', background: 'var(--accent-bg)', border: '1px solid var(--accent-border)', borderRadius: 8, padding: '8px 12px' }}>
                      Serviço incluso no plano{infoPlano?.planoNome ? ` "${infoPlano.planoNome}"` : ''}
                      {limitePlano != null ? ` · ${usadosEAgendados + 1}/${limitePlano} uso(s) neste mês com este agendamento` : ''}
                      {infoPlano?.diasPermitidosTexto ? ` · dias: ${infoPlano.diasPermitidosTexto}` : ''}
                    </div>
                  )
                )}

                {/* Observação */}
                <div className="form-group">
                  <label className="form-label">Observação</label>
                  <input value={form.observacao} onChange={e => setForm(f => ({ ...f, observacao: e.target.value }))} placeholder="Ex: alguma preferência ou observação" />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModal(false)}>Cancelar</button>
              <button className="btn-primary" onClick={salvar} disabled={saving || !!erroPlano}>
                {saving ? 'Salvando...' : editId ? 'Salvar' : 'Agendar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal pausa de agendamento */}
      {modalPausa && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalPausa(false)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Pausar agendamento online</h2>
              <button className="btn-ghost" onClick={() => setModalPausa(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 16 }}>
                Enquanto ativo, clientes não conseguem marcar novos horários pelo link público. Os agendamentos já existentes não são afetados.
              </p>
              <div className="form-group" style={{ marginBottom: 14 }}>
                <label className="form-label">Volta a funcionar em</label>
                <input type="date" value={pausaAte} onChange={e => setPausaAte(e.target.value)} min={dataLocalISO()} />
              </div>
              <div className="form-group">
                <label className="form-label">Mensagem para o cliente</label>
                <textarea rows={3} value={pausaMensagem} onChange={e => setPausaMensagem(e.target.value)}
                  placeholder="Ex: Estamos fechados temporariamente por motivo de força maior. Voltamos em breve!"
                  style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit' }} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalPausa(false)}>Cancelar</button>
              <button className="btn-primary" disabled={!pausaAte || salvandoPausa} onClick={() => salvarPausa(true)}>
                {salvandoPausa ? 'Salvando...' : 'Ativar pausa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm delete */}
      {confirmDel && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setConfirmDel(null)}>
          <div className="modal" style={{ maxWidth: 380 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Excluir agendamento</h2>
              <button className="btn-ghost" onClick={() => setConfirmDel(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Excluir o agendamento de <strong style={{ color: 'var(--text-1)' }}>{confirmDel.nomeServico}</strong>
                {confirmDel.nomeCliente && <> para <strong style={{ color: 'var(--text-1)' }}>{confirmDel.nomeCliente}</strong></>}?
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setConfirmDel(null)}>Cancelar</button>
              <button className="btn-danger" onClick={excluir}>Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}