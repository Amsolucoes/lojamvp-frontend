import { useState, useEffect, useMemo } from 'react';
import { Calendar, Check, Mail, FileCheck, Pencil, Trash2, X, Plus, DollarSign, Send, ChevronLeft, ChevronRight, AlertTriangle, Star, CopyPlus, Search, MessageCircle } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { formatarTelefone, formatarCpf, formatarCep, buscarEnderecoEstruturado } from '../../utils/mascaras';
import { InputMoeda } from '../../components/InputMoeda';
import { contemTexto } from '../../utils/texto';
import { AvaliacaoDaEstadia } from './AvaliacaoDaEstadia';
import { comOcultaNoSite, linkDeAvaliacao, type AvaliacaoDaEstadia as AvaliacaoDaEstadiaDados } from '../../utils/avaliacaoChacara';
import { dataLocalISO } from '../../utils/data';

type Reserva = {
  id: number;
  dataInicio: string;
  dataFim: string;
  pessoas: number;
  clienteNome: string;
  clienteEmail: string;
  clienteTelefone: string;
  clienteDocumento: string | null;
  clienteCep: string | null;
  clienteEndereco: string | null;
  clienteNumero: string | null;
  clienteCidade: string | null;
  horaEntrada: string | null;
  horaSaida: string | null;
  valor: number;
  valorPago: number;
  status: string;
  expiraEm: string | null;
  contratoEnviadoEm: string | null;
  criadoEm: string;
  valorPrejuizo: number | null;
  observacaoPrejuizo: string | null;
  notaCliente: number | null;
  comentarioCliente: string | null;
  motivoCancelamento: string | null;
  avaliacaoChacara?: AvaliacaoDaEstadiaDados | null;
};

function fmt(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
function fmtData(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

const STATUS_LABEL: Record<string, { label: string; cor: string }> = {
  pendente_pagamento: { label: 'Pendente', cor: 'var(--yellow)' },
  confirmada: { label: 'Confirmada', cor: 'var(--green)' },
  confirmada_parcial: { label: 'Parcial (sinal pago)', cor: 'var(--yellow)' },
  cancelada: { label: 'Cancelada', cor: 'var(--red)' },
  expirada: { label: 'Expirada', cor: 'var(--text-3)' },
};

function labelStatus(r: Reserva) {
  const base = STATUS_LABEL[r.status] ?? { label: r.status, cor: 'var(--text-3)' };
  if (r.status === 'cancelada' && r.motivoCancelamento) {
    return { label: r.motivoCancelamento, cor: base.cor };
  }
  return base;
}

export function ListaReservasChacara() {
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [confirmando, setConfirmando] = useState<number | null>(null);
  const [filtro, setFiltro] = useState<'todas' | 'pendente_pagamento' | 'confirmada'>('todas');
  const [buscaReserva, setBuscaReserva] = useState('');
  const buscando = buscaReserva.trim().length > 0;
  const hoje = new Date();
  const [periodoTipo, setPeriodoTipo] = useState<'mes' | 'todos'>('mes');
  const [mesRef, setMesRef] = useState(hoje.getMonth());
  const [anoRef, setAnoRef] = useState(hoje.getFullYear());

  function navMes(delta: number) {
    let nm = mesRef + delta, na = anoRef;
    if (nm < 0) { nm = 11; na--; }
    if (nm > 11) { nm = 0; na++; }
    setMesRef(nm); setAnoRef(na);
  }
  const { sucesso, erro: toastErro } = useToast();

  type Horario = { id: number; tipo: 'entrada' | 'saida'; hora: string; ajuste: number };
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const horariosEntrada = horarios.filter(h => h.tipo === 'entrada');
  const horariosSaida = horarios.filter(h => h.tipo === 'saida');

  const [modalEditar, setModalEditar] = useState<Reserva | null>(null);
  const [formEditar, setFormEditar] = useState({
    dataInicio: '', dataFim: '', pessoas: 1, clienteNome: '', clienteEmail: '', clienteTelefone: '',
    clienteDocumento: '', clienteCep: '', clienteEndereco: '', clienteNumero: '', clienteCidade: '',
    horaEntrada: '', horaSaida: '',
  });
  const [ajustarValorManual, setAjustarValorManual] = useState(false);
  const [valorManual, setValorManual] = useState(0);
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);
  const [erroEdicao, setErroEdicao] = useState('');

  const [modalExcluir, setModalExcluir] = useState<Reserva | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const [modalNova, setModalNova] = useState(false);
  const [formNova, setFormNova] = useState({
    dataInicio: '', dataFim: '', pessoas: 1, clienteNome: '', clienteEmail: '', clienteTelefone: '',
    clienteDocumento: '', clienteCep: '', clienteEndereco: '', clienteNumero: '', clienteCidade: '',
    horaEntrada: '', horaSaida: '',
    valor: 0, valorPago: 0,
  });
  const [salvandoNova, setSalvandoNova] = useState(false);
  const [erroNova, setErroNova] = useState('');
  const [buscandoCepNova, setBuscandoCepNova] = useState(false);

  const [modalPagamento, setModalPagamento] = useState<Reserva | null>(null);
  const [valorPagamento, setValorPagamento] = useState(0);
  const [salvandoPagamento, setSalvandoPagamento] = useState(false);
  const [erroPagamento, setErroPagamento] = useState('');

  const [paginaAtual, setPaginaAtual] = useState(1);
  const ITENS_POR_PAGINA = 5;

  const [slugLoja, setSlugLoja] = useState('');

  const [modalPerdidas, setModalPerdidas] = useState(false);
  const [perdidas, setPerdidas] = useState<Reserva[]>([]);
  const [totalPerdidas, setTotalPerdidas] = useState(0);
  const [carregandoPerdidas, setCarregandoPerdidas] = useState(false);
  const [paginaPerdidas, setPaginaPerdidas] = useState(1);
  const [periodoPerdidasTipo, setPeriodoPerdidasTipo] = useState<'mes' | 'todos'>('todos');
  const [mesPerdidas, setMesPerdidas] = useState(hoje.getMonth());
  const [anoPerdidas, setAnoPerdidas] = useState(hoje.getFullYear());
  const [marcandoExpirada, setMarcandoExpirada] = useState<number | null>(null);
  const PERDIDAS_POR_PAGINA = 10;

  useEffect(() => {
    carregar();
    api.get<any>('/api/loja/situacao').then(res => setSlugLoja(res?.slug ?? '')).catch(() => {});
    api.get<Horario[]>('/api/chacara/horarios').then(setHorarios).catch(() => {});
  }, []);

  useEffect(() => {
    window.addEventListener('pullToRefresh', carregar);
    return () => window.removeEventListener('pullToRefresh', carregar);
  }, []);

  useEffect(() => {
    setPaginaAtual(1);
  }, [filtro, periodoTipo, mesRef, anoRef, buscaReserva]);

  function carregar() {
    setCarregando(true);
    api.get<Reserva[]>('/api/chacara/reservas')
      .then(setReservas)
      .catch(() => toastErro('Erro ao carregar reservas.'))
      .finally(() => setCarregando(false));
  }

  const [modalConfirmar, setModalConfirmar] = useState<Reserva | null>(null);
  const [valorEntrada, setValorEntrada] = useState(0);

  function abrirConfirmacao(r: Reserva) {
    setValorEntrada(r.valor); // sugestão inicial: valor cheio, dono ajusta se for só entrada
    setModalConfirmar(r);
  }

  async function confirmar() {
    if (!modalConfirmar) return;
    setConfirmando(modalConfirmar.id);
    try {
      await api.patch(`/api/chacara/reservas/${modalConfirmar.id}/confirmar`, { valorPago: valorEntrada });
      sucesso('Reserva confirmada! E-mail e contrato enviados.');
      setModalConfirmar(null);
      carregar();
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setConfirmando(null);
    }
  }

  const [enviandoContrato, setEnviandoContrato] = useState<number | null>(null);
  const [mantendoNegociacao, setMantendoNegociacao] = useState<number | null>(null);

  function carregarPerdidas() {
    setCarregandoPerdidas(true);
    const params = new URLSearchParams({ pagina: String(paginaPerdidas), porPagina: String(PERDIDAS_POR_PAGINA) });
    if (periodoPerdidasTipo === 'mes') {
      params.set('mes', String(mesPerdidas + 1));
      params.set('ano', String(anoPerdidas));
    }
    api.get<{ itens: Reserva[]; total: number }>(`/api/chacara/reservas/perdidas?${params.toString()}`)
      .then(res => { setPerdidas(res.itens); setTotalPerdidas(res.total); })
      .catch(() => toastErro('Erro ao carregar reservas perdidas.'))
      .finally(() => setCarregandoPerdidas(false));
  }

  function abrirPerdidas() {
    setPaginaPerdidas(1);
    setModalPerdidas(true);
  }

  useEffect(() => {
    if (modalPerdidas) carregarPerdidas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalPerdidas, paginaPerdidas, periodoPerdidasTipo, mesPerdidas, anoPerdidas]);

  function navMesPerdidas(delta: number) {
    let nm = mesPerdidas + delta, na = anoPerdidas;
    if (nm < 0) { nm = 11; na--; }
    if (nm > 11) { nm = 0; na++; }
    setMesPerdidas(nm); setAnoPerdidas(na);
    setPaginaPerdidas(1);
  }

  const [reativando, setReativando] = useState<number | null>(null);

  async function reativarReserva(r: Reserva) {
    setReativando(r.id);
    try {
      await api.patch(`/api/chacara/reservas/${r.id}/reativar`, {});
      sucesso('Reserva reativada — 15 minutos pra pagar de novo.');
      carregar();
      if (modalPerdidas) carregarPerdidas();
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setReativando(null);
    }
  }

  async function marcarComoExpirada(r: Reserva) {
    setMarcandoExpirada(r.id);
    try {
      await api.patch(`/api/chacara/reservas/${r.id}/marcar-expirada`, {});
      sucesso('Reserva marcada como expirada.');
      carregar();
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setMarcandoExpirada(null);
    }
  }

  async function desfazerNegociacao(r: Reserva) {
    setMantendoNegociacao(r.id);
    try {
      await api.patch(`/api/chacara/reservas/${r.id}/desfazer-negociacao`, {});
      sucesso('Negociação desfeita — a reserva volta a expirar em 15 minutos.');
      carregar();
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setMantendoNegociacao(null);
    }
  }

  const [modalPrejuizo, setModalPrejuizo] = useState<Reserva | null>(null);
  const [formPrejuizo, setFormPrejuizo] = useState({ valor: 0, observacao: '' });
  const [salvandoPrejuizo, setSalvandoPrejuizo] = useState(false);

  const [modalAvaliarCliente, setModalAvaliarCliente] = useState<Reserva | null>(null);
  const [formAvaliarCliente, setFormAvaliarCliente] = useState({ nota: 0, comentario: '' });
  const [salvandoAvaliacaoCliente, setSalvandoAvaliacaoCliente] = useState(false);

  async function copiarLinkAvaliacao(r: Reserva) {
    if (!slugLoja) {
      toastErro('Configure o link (slug) da chácara em Configurações antes de usar isso.');
      return;
    }
    try {
      await navigator.clipboard.writeText(linkDeAvaliacao(slugLoja, r.id));
      sucesso('Link de avaliação copiado!');
    } catch {
      toastErro('Não consegui copiar o link. Copie manualmente: ' + linkDeAvaliacao(slugLoja, r.id));
    }
  }

  const [salvandoSiteId, setSalvandoSiteId] = useState<number | null>(null);
  async function alternarAvaliacaoSite(r: Reserva, oculta: boolean) {
    setSalvandoSiteId(r.id);
    try {
      await api.patch(`/api/chacara/reservas/${r.id}/avaliacao-site`, { oculta });
      setReservas(lista => comOcultaNoSite(lista, r.id, oculta));
      sucesso(oculta ? 'Comentário oculto do site.' : 'Comentário visível no site.');
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setSalvandoSiteId(null);
    }
  }

  function abrirAvaliarCliente(r: Reserva) {
    setFormAvaliarCliente({ nota: r.notaCliente ?? 0, comentario: r.comentarioCliente ?? '' });
    setModalAvaliarCliente(r);
  }

  async function salvarAvaliacaoCliente() {
    if (!modalAvaliarCliente) return;
    setSalvandoAvaliacaoCliente(true);
    try {
      await api.patch(`/api/chacara/reservas/${modalAvaliarCliente.id}/avaliar-cliente`, {
        nota: formAvaliarCliente.nota || null,
        comentario: formAvaliarCliente.comentario.trim() || null,
      });
      sucesso('Avaliação salva.');
      setModalAvaliarCliente(null);
      carregar();
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setSalvandoAvaliacaoCliente(false);
    }
  }

  function abrirPrejuizo(r: Reserva) {
    setFormPrejuizo({
      valor: r.valorPrejuizo ?? 0,
      observacao: r.observacaoPrejuizo ?? '',
    });
    setModalPrejuizo(r);
  }

  async function salvarPrejuizo() {
    if (!modalPrejuizo) return;
    setSalvandoPrejuizo(true);
    try {
      await api.patch(`/api/chacara/reservas/${modalPrejuizo.id}/prejuizo`, {
        valor: formPrejuizo.valor ? formPrejuizo.valor : null,
        observacao: formPrejuizo.observacao.trim() || null,
      });
      sucesso('Registro salvo.');
      setModalPrejuizo(null);
      carregar();
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setSalvandoPrejuizo(false);
    }
  }

  async function manterEmNegociacao(r: Reserva) {
    setMantendoNegociacao(r.id);
    try {
      await api.patch(`/api/chacara/reservas/${r.id}/manter-negociacao`, {});
      sucesso('Reserva mantida em negociação — não expira mais sozinha.');
      carregar();
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setMantendoNegociacao(null);
    }
  }

  // Reserva expirada: abre o WhatsApp do cliente perguntando se ainda quer a data
  function perguntarSeAindaQuer(r: Reserva) {
    const digitos = (r.clienteTelefone ?? '').replace(/\D/g, '');
    if (!digitos) {
      toastErro('Reserva sem telefone cadastrado. Edite a reserva para adicionar o telefone do cliente.');
      return;
    }
    const numero = digitos.startsWith('55') ? digitos : `55${digitos}`;
    const texto =
      `Olá, ${r.clienteNome}! Tudo bem? A sua reserva da chácara para ${fmtData(r.dataInicio)} a ${fmtData(r.dataFim)} expirou por falta de pagamento. ` +
      `Você ainda tem interesse nessa data? Se sim, me avise que eu verifico a disponibilidade e te passo como confirmar.` +
      (slugLoja ? `\n\nSe preferir, acesse o site da chácara e faça a sua reserva: https://app.aldevsoftware.com.br/chacara-site/${slugLoja}` : '');
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(texto)}`, '_blank');
  }

  // Reserva expirada: antes de mandar o contrato, pede confirmação (as datas podem já estar com outro cliente)
  const [avisoExpirada, setAvisoExpirada] = useState<{ reserva: Reserva; via: 'email' | 'whatsapp' } | null>(null);

  function pedirEnvioContrato(r: Reserva, via: 'email' | 'whatsapp') {
    if (r.status === 'expirada') { setAvisoExpirada({ reserva: r, via }); return; }
    if (via === 'email') enviarContrato(r); else enviarContratoWhatsapp(r);
  }

  function confirmarEnvioExpirada() {
    if (!avisoExpirada) return;
    const { reserva, via } = avisoExpirada;
    setAvisoExpirada(null);
    if (via === 'email') enviarContrato(reserva); else enviarContratoWhatsapp(reserva);
  }

  async function enviarContrato(r: Reserva) {
    if (!r.clienteEmail) {
      toastErro('Reserva sem e-mail cadastrado. Edite a reserva para adicionar um e-mail antes de enviar o contrato.');
      return;
    }
    setEnviandoContrato(r.id);
    try {
      await api.post(`/api/chacara/reservas/${r.id}/enviar-contrato`, {});
      sucesso('Contrato enviado por e-mail.');
      carregar();
    } catch (e) {
      toastErro((e as Error).message);
    } finally {
      setEnviandoContrato(null);
    }
  }

  // Contrato em PDF pelo WhatsApp. O WhatsApp não aceita anexo por link, então:
  //  • celular/tablet: abre o menu de compartilhar do aparelho com o PDF já anexado (escolhe WhatsApp e o contato);
  //  • computador: baixa o PDF e abre a conversa do cliente com a mensagem pronta, e você anexa o arquivo.
  const [enviandoWhats, setEnviandoWhats] = useState<number | null>(null);

  async function enviarContratoWhatsapp(r: Reserva) {
    const texto = `Olá, ${r.clienteNome}! Segue em anexo o contrato de locação da chácara (${fmtData(r.dataInicio)} a ${fmtData(r.dataFim)}). Qualquer dúvida, estou à disposição.`;
    const nomeArquivo = `Contrato - ${r.clienteNome}.pdf`;
    const celular = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const compartilhaArquivo = celular && typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [new File([''], 'x.pdf', { type: 'application/pdf' })] });

    // No computador abre a aba já no clique (depois de esperar o PDF o navegador bloquearia o pop-up)
    const aba = compartilhaArquivo ? null : window.open('', '_blank');

    setEnviandoWhats(r.id);
    try {
      const blob = await api.download(`/api/chacara/reservas/${r.id}/contrato-pdf`);
      const arquivo = new File([blob], nomeArquivo, { type: 'application/pdf' });

      if (compartilhaArquivo) {
        try {
          await navigator.share({ files: [arquivo], text: texto });
          return;
        } catch (e) {
          if ((e as DOMException).name === 'AbortError') return; // cancelou o menu de compartilhar
          // não deu para compartilhar: segue para o baixar + abrir conversa
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = nomeArquivo;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);

      const digitos = (r.clienteTelefone ?? '').replace(/\D/g, '');
      const numero = digitos ? (digitos.startsWith('55') ? digitos : `55${digitos}`) : '';
      const link = `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
      if (aba) aba.location.href = link; else window.open(link, '_blank');
      sucesso('PDF baixado. No WhatsApp, clique no clipe, escolha Documento e selecione o arquivo.');
    } catch (e) {
      aba?.close();
      toastErro((e as Error).message);
    } finally {
      setEnviandoWhats(null);
    }
  }

  async function registrarPagamento() {
    if (!modalPagamento) return;
    setErroPagamento('');
    if (valorPagamento <= 0) {
      setErroPagamento('Informe um valor maior que zero.');
      return;
    }
    setSalvandoPagamento(true);
    try {
      await api.patch(`/api/chacara/reservas/${modalPagamento.id}/registrar-pagamento`, { valor: valorPagamento });
      sucesso('Pagamento registrado.');
      setModalPagamento(null);
      carregar();
    } catch (e) {
      setErroPagamento((e as Error).message);
    } finally {
      setSalvandoPagamento(false);
    }
  }

  const [buscandoCepEdicao, setBuscandoCepEdicao] = useState(false);

  async function buscarEnderecoPorCepEdicao(valor: string) {
    setBuscandoCepEdicao(true);
    const resultado = await buscarEnderecoEstruturado(valor);
    if (resultado) setFormEditar(f => ({ ...f, clienteEndereco: resultado.endereco, clienteCidade: resultado.cidade }));
    setBuscandoCepEdicao(false);
  }

  async function buscarEnderecoPorCepNova(valor: string) {
    setBuscandoCepNova(true);
    const resultado = await buscarEnderecoEstruturado(valor);
    if (resultado) setFormNova(f => ({ ...f, clienteEndereco: resultado.endereco, clienteCidade: resultado.cidade }));
    setBuscandoCepNova(false);
  }

  function abrirEdicao(r: Reserva) {
    setFormEditar({
      dataInicio: r.dataInicio.slice(0, 10),
      dataFim: r.dataFim.slice(0, 10),
      pessoas: r.pessoas,
      clienteNome: r.clienteNome,
      clienteEmail: r.clienteEmail,
      clienteTelefone: r.clienteTelefone,
      clienteDocumento: r.clienteDocumento ?? '',
      clienteCep: r.clienteCep ?? '',
      clienteEndereco: r.clienteEndereco ?? '',
      clienteNumero: r.clienteNumero ?? '',
      clienteCidade: r.clienteCidade ?? '',
      horaEntrada: r.horaEntrada ?? '',
      horaSaida: r.horaSaida ?? '',
    });
    setAjustarValorManual(false);
    setValorManual(r.valor);
    setErroEdicao('');
    setModalEditar(r);
  }

  async function salvarEdicao() {
    if (!modalEditar) return;
    setErroEdicao('');
    setSalvandoEdicao(true);
    try {
      const res = await api.put<{ aviso?: string | null }>(`/api/chacara/reservas/${modalEditar.id}`, {
        ...formEditar,
        valorManual: ajustarValorManual ? valorManual : null,
      });
      if (res?.aviso) {
        toastErro(res.aviso);
      } else {
        sucesso('Reserva atualizada.');
      }
      setModalEditar(null);
      carregar();
    } catch (e) {
      setErroEdicao((e as Error).message);
    } finally {
      setSalvandoEdicao(false);
    }
  }

  async function confirmarExclusao() {
    if (!modalExcluir) return;
    setExcluindo(true);
    try {
      await api.delete(`/api/chacara/reservas/${modalExcluir.id}`);
      sucesso('Reserva excluída.');
      setModalExcluir(null);
      carregar();
    } catch (e) {
      toastErro((e as Error).message);
      setModalExcluir(null);
    } finally {
      setExcluindo(false);
    }
  }

  function abrirNova() {
    setFormNova({
      dataInicio: '', dataFim: '', pessoas: 1, clienteNome: '', clienteEmail: '', clienteTelefone: '',
      clienteDocumento: '', clienteCep: '', clienteEndereco: '', clienteNumero: '', clienteCidade: '',
      horaEntrada: '', horaSaida: '',
      valor: 0, valorPago: 0,
    });
    setErroNova('');
    setBuscaCliente('');
    setModalNova(true);
  }

  // ── Reaproveitar dados de quem já alugou ──────────────────────────────
  // Junta as reservas do mesmo cliente (CPF, senão telefone, senão nome) e usa os dados da mais recente.
  type ClienteAnterior = { chave: string; reserva: Reserva; qtd: number };
  const clientesAnteriores = useMemo<ClienteAnterior[]>(() => {
    const mapa = new Map<string, ClienteAnterior>();
    for (const r of reservas) {
      const doc = (r.clienteDocumento ?? '').replace(/\D/g, '');
      const tel = (r.clienteTelefone ?? '').replace(/\D/g, '');
      const chave = doc || tel || r.clienteNome.trim().toLowerCase();
      const atual = mapa.get(chave);
      if (!atual) mapa.set(chave, { chave, reserva: r, qtd: 1 });
      else {
        atual.qtd++;
        if (r.criadoEm > atual.reserva.criadoEm) atual.reserva = r;
      }
    }
    return [...mapa.values()].sort((a, b) => a.reserva.clienteNome.localeCompare(b.reserva.clienteNome, 'pt-BR'));
  }, [reservas]);

  // Busca por nome, e-mail, telefone ou CPF (telefone/CPF ignoram pontos, traços e parênteses)
  function bateBusca(r: Reserva, termo: string) {
    const digitos = termo.replace(/\D/g, '');
    return contemTexto(r.clienteNome, termo) || contemTexto(r.clienteEmail, termo) ||
      (digitos !== '' && ((r.clienteTelefone ?? '').replace(/\D/g, '').includes(digitos) ||
                          (r.clienteDocumento ?? '').replace(/\D/g, '').includes(digitos)));
  }

  const [buscaCliente, setBuscaCliente] = useState('');
  const sugestoesCliente = buscaCliente.trim().length < 2 ? [] : clientesAnteriores.filter(c => bateBusca(c.reserva, buscaCliente)).slice(0, 6);


  function dadosDoCliente(r: Reserva) {
    return {
      clienteNome: r.clienteNome, clienteEmail: r.clienteEmail ?? '',
      clienteTelefone: formatarTelefone(r.clienteTelefone ?? ''),
      clienteDocumento: r.clienteDocumento ?? '', clienteCep: r.clienteCep ?? '',
      clienteEndereco: r.clienteEndereco ?? '', clienteNumero: r.clienteNumero ?? '',
      clienteCidade: r.clienteCidade ?? '',
    };
  }

  function usarDadosDoCliente(r: Reserva) {
    setFormNova(f => ({ ...f, ...dadosDoCliente(r) }));
    setBuscaCliente('');
    sucesso(`Dados de ${r.clienteNome} copiados. Agora é só informar as datas.`);
  }

  // Atalho na lista: abre a nova reserva já com os dados do cliente da reserva escolhida
  function novaReservaParaCliente(r: Reserva) {
    abrirNova();
    setFormNova(f => ({ ...f, ...dadosDoCliente(r) }));
  }

  async function salvarNova() {
    if (!formNova.dataInicio || !formNova.dataFim || !formNova.clienteNome.trim()) {
      setErroNova('Preencha datas e nome do cliente.');
      return;
    }
    setSalvandoNova(true);
    setErroNova('');
    try {
      await api.post('/api/chacara/reservas', formNova);
      sucesso('Reserva criada como confirmada.');
      setModalNova(false);
      carregar();
    } catch (e) {
      setErroNova((e as Error).message);
    } finally {
      setSalvandoNova(false);
    }
  }

  const listaCompleta = reservas.filter(r => {
    if (filtro !== 'todas' && r.status !== filtro) return false;
    // Com busca ativa, procura em todas as datas (ignora o mês escolhido)
    if (buscando) return bateBusca(r, buscaReserva);
    if (periodoTipo === 'mes') {
      const chaveRef = `${anoRef}-${String(mesRef + 1).padStart(2, '0')}`;
      const bateInicio = r.dataInicio.slice(0, 7) === chaveRef;
      const bateFim = r.dataFim.slice(0, 7) === chaveRef;
      if (!bateInicio && !bateFim) return false;
    }
    return true;
  });

  // Na visão por mês, ordena pela data da reserva (mais próxima primeiro)
  if (!buscando && periodoTipo === 'mes') {
    listaCompleta.sort((x, y) => x.dataInicio.localeCompare(y.dataInicio) || x.dataFim.localeCompare(y.dataFim) || x.id - y.id);
  }

  const totalPaginas = Math.max(1, Math.ceil(listaCompleta.length / ITENS_POR_PAGINA));
  const paginaSegura = Math.min(paginaAtual, totalPaginas);
  const lista = listaCompleta.slice((paginaSegura - 1) * ITENS_POR_PAGINA, paginaSegura * ITENS_POR_PAGINA);

  if (carregando) return <div className="page"><p>Carregando...</p></div>;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Reservas</h1>
          <p className="page-subtitle">Acompanhe e confirme as reservas da chácara</p>
        </div>
        <div className="page-header-acoes">
          <button className="btn-secondary" onClick={abrirPerdidas}>
            <X size={15} /> Reservas Perdidas
          </button>
          <button className="btn-primary" onClick={abrirNova}>
            <Plus size={15} /> Nova reserva manual
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 14, marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', minWidth: 230, flex: '1 1 230px' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)', pointerEvents: 'none' }} />
            <input style={{ paddingLeft: 32, paddingRight: buscando ? 30 : undefined }} value={buscaReserva}
              placeholder="Buscar por nome, CPF ou telefone" onChange={e => setBuscaReserva(e.target.value)} />
            {buscando && (
              <button className="btn-ghost" title="Limpar busca" onClick={() => setBuscaReserva('')}
                style={{ position: 'absolute', right: 2, top: '50%', transform: 'translateY(-50%)', padding: 4 }}><X size={14} /></button>
            )}
          </div>
          {buscando ? (
            <span style={{ fontSize: 12, color: 'var(--text-3)' }}>Buscando em todas as datas · {listaCompleta.length} {listaCompleta.length === 1 ? 'resultado' : 'resultados'}</span>
          ) : (<>
          <div className="cx-tipo-toggle">
            <button className={periodoTipo === 'mes' ? 'active' : ''} onClick={() => setPeriodoTipo('mes')}>Mês</button>
            <button className={periodoTipo === 'todos' ? 'active' : ''} onClick={() => setPeriodoTipo('todos')}>Todos</button>
          </div>
          {periodoTipo === 'mes' && (
            <>
              <button className="btn-secondary" onClick={() => navMes(-1)} style={{ padding: '6px 10px' }}><ChevronLeft size={16} /></button>
              <span style={{ fontWeight: 600, fontSize: 15, textTransform: 'capitalize' }}>{MESES[mesRef]} {anoRef}</span>
              <button className="btn-secondary" onClick={() => navMes(1)} style={{ padding: '6px 10px' }}><ChevronRight size={16} /></button>
            </>
          )}
          </>)}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(['todas', 'pendente_pagamento', 'confirmada'] as const).map(f => (
            <button key={f} className={filtro === f ? 'btn-primary' : 'btn-secondary'}
              style={{ fontSize: 12, padding: '6px 14px' }}
              onClick={() => setFiltro(f)}>
              {f === 'todas' ? 'Todas' : STATUS_LABEL[f].label}
            </button>
          ))}
        </div>
      </div>

      {lista.length === 0 ? (
        <div className="card"><div className="empty" style={{ padding: '30px 0' }}><p>Nenhuma reserva encontrada.</p></div></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {lista.map(r => {
            const statusInfo = labelStatus(r);
            const expirada = r.status === 'expirada';
            return (
              <div key={r.id} className="card" style={{ padding: 16, opacity: expirada ? 0.6 : 1, borderColor: expirada ? 'var(--border)' : undefined }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                      {r.clienteNome}
                      {r.valorPrejuizo != null && r.valorPrejuizo > 0 && (
                        <span title={`Prejuízo: ${fmt(r.valorPrejuizo)}${r.observacaoPrejuizo ? ' — ' + r.observacaoPrejuizo : ''}`}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, fontWeight: 600, color: 'var(--red)', background: 'rgba(248,113,113,0.12)', padding: '2px 8px', borderRadius: 10 }}>
                          <AlertTriangle size={11} /> {fmt(r.valorPrejuizo)}
                        </span>
                      )}
                      {r.notaCliente != null && (
                        <span title={r.comentarioCliente ?? ''}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, fontWeight: 600, color: 'var(--accent)', background: 'var(--accent-bg)', padding: '2px 8px', borderRadius: 10 }}>
                          <Star size={11} fill="currentColor" /> {r.notaCliente}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>{r.clienteEmail} · {r.clienteTelefone}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 12, color: 'var(--text-2)' }}>
                      <Calendar size={13} /> {fmtData(r.dataInicio)} — {fmtData(r.dataFim)} · {r.pessoas} pessoa(s)
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>{fmt(r.valor)}</div>
                    {(r.status === 'confirmada' || r.status === 'confirmada_parcial') && r.valorPago < r.valor && (
                      <div style={{ fontSize: 11, color: 'var(--yellow)' }}>
                        Pago: {fmt(r.valorPago)} · Falta: {fmt(r.valor - r.valorPago)}
                      </div>
                    )}
                    {(r.status === 'confirmada' || r.status === 'confirmada_parcial') && r.valorPago >= r.valor && (
                      <div style={{ fontSize: 11, color: 'var(--green)' }}>Pago integralmente</div>
                    )}
                    <span style={{ fontSize: 12, fontWeight: 600, color: statusInfo.cor }}>{statusInfo.label}</span>
                  </div>
                </div>

                <AvaliacaoDaEstadia avaliacao={r.avaliacaoChacara} status={r.status} dataFim={r.dataFim} hoje={dataLocalISO()} onCopiarLink={() => { void copiarLinkAvaliacao(r); }}
                  onAlternarSite={oculta => { void alternarAvaliacaoSite(r, oculta); }} salvandoSite={salvandoSiteId === r.id} />

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)', flexWrap: 'wrap', gap: 10 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-3)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {r.contratoEnviadoEm ? (
                        <><FileCheck size={13} color="var(--green)" /> Contrato enviado em {fmtData(r.contratoEnviadoEm)}</>
                      ) : (
                        <><Mail size={13} /> Contrato ainda não enviado</>
                      )}
                    </span>
                    <button className="btn-ghost" style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, padding: '4px 8px' }}
                      onClick={() => pedirEnvioContrato(r, 'email')} disabled={enviandoContrato === r.id}>
                      <Send size={12} /> {enviandoContrato === r.id ? 'Enviando...' : (r.contratoEnviadoEm ? 'Reenviar' : 'Enviar')} contrato
                    </button>
                    <button className="btn-ghost" style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, padding: '4px 8px', color: 'var(--green)' }}
                      title="Enviar o contrato em PDF pelo WhatsApp"
                      onClick={() => pedirEnvioContrato(r, 'whatsapp')} disabled={enviandoWhats === r.id}>
                      <MessageCircle size={12} /> {enviandoWhats === r.id ? 'Gerando PDF...' : 'Contrato por WhatsApp'}
                    </button>
                    {r.status === 'expirada' && (
                      <button className="btn-ghost" style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, padding: '4px 8px', color: 'var(--green)' }}
                        title="Perguntar pelo WhatsApp se o cliente ainda quer a data"
                        onClick={() => perguntarSeAindaQuer(r)}>
                        <MessageCircle size={12} /> Ainda quer a data? (WhatsApp)
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn-ghost" title="Editar" onClick={() => abrirEdicao(r)}>
                      <Pencil size={14} />
                    </button>
                    <button className="btn-ghost" title="Nova reserva com os dados deste cliente" onClick={() => novaReservaParaCliente(r)}>
                      <CopyPlus size={14} />
                    </button>
                    <button className="btn-ghost" title={r.valorPrejuizo ? 'Editar prejuízo' : 'Registrar prejuízo'}
                      style={{ color: r.valorPrejuizo ? 'var(--red)' : undefined }}
                      onClick={() => abrirPrejuizo(r)}>
                      <AlertTriangle size={14} />
                    </button>
                    <button className="btn-ghost" title={r.notaCliente ? 'Editar avaliação do cliente' : 'Avaliar cliente'}
                      style={{ color: r.notaCliente ? 'var(--accent)' : undefined }}
                      onClick={() => abrirAvaliarCliente(r)}>
                      <Star size={14} />
                    </button>
                    {r.status === 'confirmada' && (
                      <button className="btn-ghost" title="Copiar link de avaliação da chácara"
                        onClick={() => { void copiarLinkAvaliacao(r); }}>
                        <Send size={14} />
                      </button>
                    )}
                    <button className="btn-ghost" title="Excluir" style={{ color: 'var(--red)' }} onClick={() => setModalExcluir(r)}>
                      <Trash2 size={14} />
                    </button>
                    {r.status === 'expirada' && (
                      <button className="btn-secondary" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}
                        onClick={() => reativarReserva(r)} disabled={reativando === r.id}>
                        <Calendar size={13} /> {reativando === r.id ? 'Reativando...' : 'Reativar'}
                      </button>
                    )}
                    {r.status === 'pendente_pagamento' && (
                      r.expiraEm ? (
                        <>
                          <button className="btn-secondary" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}
                            onClick={() => manterEmNegociacao(r)} disabled={mantendoNegociacao === r.id}>
                            <Calendar size={13} /> {mantendoNegociacao === r.id ? 'Salvando...' : 'Manter em negociação'}
                          </button>
                          <button className="btn-ghost" style={{ fontSize: 12, color: 'var(--text-3)' }}
                            onClick={() => marcarComoExpirada(r)} disabled={marcandoExpirada === r.id}
                            title="Marcar como expirada agora, sem esperar o prazo">
                            {marcandoExpirada === r.id ? 'Salvando...' : 'Marcar expirada'}
                          </button>
                        </>
                      ) : (
                        <button className="btn-ghost" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--accent)' }}
                          onClick={() => desfazerNegociacao(r)} disabled={mantendoNegociacao === r.id}
                          title="Clique para voltar a expirar automaticamente">
                          🤝 {mantendoNegociacao === r.id ? 'Salvando...' : 'Em negociação'}
                        </button>
                      )
                    )}
                    {r.status === 'pendente_pagamento' && (
                      <button className="btn-primary" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}
                        onClick={() => abrirConfirmacao(r)} disabled={confirmando === r.id}>
                        <Check size={13} /> {confirmando === r.id ? 'Confirmando...' : 'Confirmar pagamento'}
                      </button>
                    )}
                    {(r.status === 'confirmada' || r.status === 'confirmada_parcial') && r.valorPago < r.valor && (
                      <button className="btn-primary" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}
                        onClick={() => { setValorPagamento(r.valor - r.valorPago); setModalPagamento(r); }}>
                        <DollarSign size={13} /> Registrar saldo
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {listaCompleta.length > ITENS_POR_PAGINA && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, marginTop: 16 }}>
          <button className="btn-secondary" disabled={paginaSegura <= 1} onClick={() => setPaginaAtual(p => Math.max(1, p - 1))} style={{ padding: '4px 10px' }}>Anterior</button>
          <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{paginaSegura} / {totalPaginas}</span>
          <button className="btn-secondary" disabled={paginaSegura >= totalPaginas} onClick={() => setPaginaAtual(p => Math.min(totalPaginas, p + 1))} style={{ padding: '4px 10px' }}>Próxima</button>
        </div>
      )}

      {/* Modal editar reserva */}
      {modalEditar && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalEditar(null)}>
          <div className="modal" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Editar reserva</h2>
              <button className="btn-ghost" onClick={() => setModalEditar(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Data início</label>
                    <input type="date" value={formEditar.dataInicio}
                      onChange={e => setFormEditar(f => ({ ...f, dataInicio: e.target.value }))} />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Data fim</label>
                    <input type="date" value={formEditar.dataFim} min={formEditar.dataInicio}
                      onChange={e => setFormEditar(f => ({ ...f, dataFim: e.target.value }))} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Pessoas</label>
                  <input type="number" min={1} value={formEditar.pessoas}
                    onChange={e => setFormEditar(f => ({ ...f, pessoas: Number(e.target.value) }))} style={{ width: 100 }} />
                </div>
                <div className="form-group">
                  <label className="form-label">Nome do cliente</label>
                  <input value={formEditar.clienteNome}
                    onChange={e => setFormEditar(f => ({ ...f, clienteNome: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">E-mail</label>
                  <input type="email" value={formEditar.clienteEmail}
                    onChange={e => setFormEditar(f => ({ ...f, clienteEmail: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Telefone</label>
                  <input value={formEditar.clienteTelefone}
                    onChange={e => setFormEditar(f => ({ ...f, clienteTelefone: formatarTelefone(e.target.value) }))}
                    inputMode="tel" maxLength={16} />
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">CPF</label>
                    <input value={formEditar.clienteDocumento}
                      onChange={e => setFormEditar(f => ({ ...f, clienteDocumento: formatarCpf(e.target.value) }))}
                      inputMode="numeric" maxLength={14} />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">CEP</label>
                    <input value={formEditar.clienteCep}
                      onChange={e => setFormEditar(f => ({ ...f, clienteCep: formatarCep(e.target.value) }))}
                      onBlur={e => buscarEnderecoPorCepEdicao(e.target.value)}
                      inputMode="numeric" maxLength={9} />
                    {buscandoCepEdicao && <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>Buscando...</p>}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div className="form-group" style={{ flex: 2 }}>
                    <label className="form-label">Endereço (rua, bairro)</label>
                    <input value={formEditar.clienteEndereco}
                      onChange={e => setFormEditar(f => ({ ...f, clienteEndereco: e.target.value }))}
                      maxLength={150} />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Número</label>
                    <input value={formEditar.clienteNumero}
                      onChange={e => setFormEditar(f => ({ ...f, clienteNumero: e.target.value }))}
                      maxLength={20} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Cidade</label>
                  <input value={formEditar.clienteCidade}
                    onChange={e => setFormEditar(f => ({ ...f, clienteCidade: e.target.value }))}
                    placeholder="Cidade - UF" maxLength={100} />
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Horário de entrada</label>
                    <select value={formEditar.horaEntrada}
                      onChange={e => setFormEditar(f => ({ ...f, horaEntrada: e.target.value }))}>
                      <option value="">Sem horário fixo</option>
                      {horariosEntrada.map(h => (
                        <option key={h.id} value={h.hora}>{h.hora}{h.ajuste !== 0 ? ` (${h.ajuste < 0 ? '-' : '+'}${fmt(Math.abs(h.ajuste))})` : ''}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Horário de saída (dia seguinte)</label>
                    <select value={formEditar.horaSaida}
                      onChange={e => setFormEditar(f => ({ ...f, horaSaida: e.target.value }))}>
                      <option value="">Sem horário fixo</option>
                      {horariosSaida.map(h => (
                        <option key={h.id} value={h.hora}>{h.hora}{h.ajuste !== 0 ? ` (${h.ajuste < 0 ? '-' : '+'}${fmt(Math.abs(h.ajuste))})` : ''}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                  <input type="checkbox" checked={ajustarValorManual}
                    style={{ width: 16, height: 16, margin: 0 }}
                    onChange={e => setAjustarValorManual(e.target.checked)} />
                  Ajustar valor manualmente (ex: desconto)
                </label>

                {ajustarValorManual && (
                  <div className="form-group">
                    <label className="form-label">Valor final (R$)</label>
                    <InputMoeda value={valorManual} onChange={setValorManual} placeholder="0,00" />
                  </div>
                )}
              </div>
              {erroEdicao && <p style={{ color: 'var(--red)', fontSize: 13, marginTop: 12 }}>{erroEdicao}</p>}
              <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 10 }}>
                {ajustarValorManual
                  ? 'O valor acima será usado exatamente como digitado, sem recalcular pela regra de preço.'
                  : 'O valor será recalculado automaticamente com base nas novas datas e quantidade de pessoas.'}
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalEditar(null)}>Cancelar</button>
              <button className="btn-primary" onClick={salvarEdicao} disabled={salvandoEdicao}>
                {salvandoEdicao ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal nova reserva manual */}
      {modalNova && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalNova(false)}>
          <div className="modal" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Nova reserva manual</h2>
              <button className="btn-ghost" onClick={() => setModalNova(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 14 }}>
                Use para datas já fechadas com o cliente por fora. A reserva entra direto como <strong>confirmada</strong>, sem enviar e-mail ou contrato automaticamente.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {clientesAnteriores.length > 0 && (
                  <div className="form-group" style={{ position: 'relative' }}>
                    <label className="form-label">Já alugou antes? Buscar cliente</label>
                    <div style={{ position: 'relative' }}>
                      <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)', pointerEvents: 'none' }} />
                      <input style={{ paddingLeft: 32 }} value={buscaCliente} placeholder="Nome, telefone ou CPF para copiar os dados"
                        onChange={e => setBuscaCliente(e.target.value)} />
                    </div>
                    {buscaCliente.trim().length >= 2 && (
                      <div style={{ marginTop: 6, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', background: 'var(--bg-2)' }}>
                        {sugestoesCliente.length === 0 ? (
                          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-3)' }}>Nenhum cliente encontrado.</div>
                        ) : sugestoesCliente.map(c => (
                          <button key={c.chave} type="button" onClick={() => usarDadosDoCliente(c.reserva)}
                            style={{ display: 'block', width: '100%', textAlign: 'left', padding: '9px 12px', background: 'transparent', border: 'none', borderBottom: '1px solid var(--border)', cursor: 'pointer', color: 'var(--text-1)' }}>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{c.reserva.clienteNome}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-3)' }}>
                              {formatarTelefone(c.reserva.clienteTelefone ?? '') || 'sem telefone'} · {c.qtd} {c.qtd === 1 ? 'reserva' : 'reservas'} · última em {fmtData(c.reserva.dataInicio)}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 10 }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Data início</label>
                    <input type="date" value={formNova.dataInicio}
                      onChange={e => setFormNova(f => ({ ...f, dataInicio: e.target.value }))} />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Data fim</label>
                    <input type="date" value={formNova.dataFim} min={formNova.dataInicio}
                      onChange={e => setFormNova(f => ({ ...f, dataFim: e.target.value }))} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Pessoas</label>
                  <input type="number" min={1} value={formNova.pessoas}
                    onChange={e => setFormNova(f => ({ ...f, pessoas: Number(e.target.value) }))} style={{ width: 100 }} />
                </div>
                <div className="form-group">
                  <label className="form-label">Nome do cliente</label>
                  <input value={formNova.clienteNome}
                    onChange={e => setFormNova(f => ({ ...f, clienteNome: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">E-mail (opcional)</label>
                  <input type="email" value={formNova.clienteEmail}
                    onChange={e => setFormNova(f => ({ ...f, clienteEmail: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Telefone (opcional)</label>
                  <input value={formNova.clienteTelefone}
                    onChange={e => setFormNova(f => ({ ...f, clienteTelefone: formatarTelefone(e.target.value) }))}
                    inputMode="tel" maxLength={16} />
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">CPF (opcional)</label>
                    <input value={formNova.clienteDocumento}
                      onChange={e => setFormNova(f => ({ ...f, clienteDocumento: formatarCpf(e.target.value) }))}
                      inputMode="numeric" maxLength={14} />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">CEP (opcional)</label>
                    <input value={formNova.clienteCep}
                      onChange={e => setFormNova(f => ({ ...f, clienteCep: formatarCep(e.target.value) }))}
                      onBlur={e => buscarEnderecoPorCepNova(e.target.value)}
                      inputMode="numeric" maxLength={9} />
                    {buscandoCepNova && <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>Buscando...</p>}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div className="form-group" style={{ flex: 2 }}>
                    <label className="form-label">Endereço (rua, bairro)</label>
                    <input value={formNova.clienteEndereco}
                      onChange={e => setFormNova(f => ({ ...f, clienteEndereco: e.target.value }))}
                      maxLength={150} />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Número</label>
                    <input value={formNova.clienteNumero}
                      onChange={e => setFormNova(f => ({ ...f, clienteNumero: e.target.value }))}
                      maxLength={20} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Cidade</label>
                  <input value={formNova.clienteCidade}
                    onChange={e => setFormNova(f => ({ ...f, clienteCidade: e.target.value }))}
                    placeholder="Cidade - UF" maxLength={100} />
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Horário de entrada</label>
                    <select value={formNova.horaEntrada}
                      onChange={e => setFormNova(f => ({ ...f, horaEntrada: e.target.value }))}>
                      <option value="">Sem horário fixo</option>
                      {horariosEntrada.map(h => (
                        <option key={h.id} value={h.hora}>{h.hora}{h.ajuste !== 0 ? ` (${h.ajuste < 0 ? '-' : '+'}${fmt(Math.abs(h.ajuste))})` : ''}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label className="form-label">Horário de saída (dia seguinte)</label>
                    <select value={formNova.horaSaida}
                      onChange={e => setFormNova(f => ({ ...f, horaSaida: e.target.value }))}>
                      <option value="">Sem horário fixo</option>
                      {horariosSaida.map(h => (
                        <option key={h.id} value={h.hora}>{h.hora}{h.ajuste !== 0 ? ` (${h.ajuste < 0 ? '-' : '+'}${fmt(Math.abs(h.ajuste))})` : ''}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Valor combinado (R$)</label>
                  <InputMoeda value={formNova.valor} onChange={v => setFormNova(f => ({ ...f, valor: v }))} placeholder="0,00" />
                  <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                    Valor livre — não é calculado automaticamente, use o valor combinado com o cliente (com desconto ou não).
                  </p>
                </div>
                <div className="form-group">
                  <label className="form-label">Valor já pago (R$)</label>
                  <InputMoeda value={formNova.valorPago} onChange={v => setFormNova(f => ({ ...f, valorPago: v }))} placeholder="0,00" />
                  <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                    Deixe igual ao valor combinado se já recebeu tudo, ou menor se só recebeu a entrada.
                  </p>
                </div>
              </div>
              {erroNova && <p style={{ color: 'var(--red)', fontSize: 13, marginTop: 12 }}>{erroNova}</p>}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalNova(false)}>Cancelar</button>
              <button className="btn-primary" onClick={salvarNova} disabled={salvandoNova}>
                {salvandoNova ? 'Salvando...' : 'Criar reserva confirmada'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal confirmar com entrada */}
      {modalConfirmar && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalConfirmar(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Confirmar reserva</h2>
              <button className="btn-ghost" onClick={() => setModalConfirmar(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 12 }}>
                Valor total da reserva: <strong>{fmt(modalConfirmar.valor)}</strong>
              </p>
              <div className="form-group">
                <label className="form-label">Valor recebido agora (entrada ou total)</label>
                <InputMoeda value={valorEntrada} onChange={setValorEntrada} placeholder="0,00" />
              </div>
              <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 8 }}>
                Se for só a entrada, o saldo fica registrado como pendente e você pode registrar o pagamento do restante depois.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalConfirmar(null)}>Cancelar</button>
              <button className="btn-primary" onClick={confirmar} disabled={confirmando === modalConfirmar.id}>
                {confirmando === modalConfirmar.id ? 'Confirmando...' : 'Confirmar reserva'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal registrar saldo */}
      {modalPagamento && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalPagamento(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Registrar pagamento</h2>
              <button className="btn-ghost" onClick={() => setModalPagamento(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 12 }}>
                Já pago: <strong>{fmt(modalPagamento.valorPago)}</strong> de {fmt(modalPagamento.valor)} — falta {fmt(modalPagamento.valor - modalPagamento.valorPago)}
              </p>
              <div className="form-group">
                <label className="form-label">Valor recebido agora (R$)</label>
                <InputMoeda value={valorPagamento} onChange={setValorPagamento} placeholder="0,00" />
              </div>
              {erroPagamento && <p style={{ color: 'var(--red)', fontSize: 13, marginTop: 10 }}>{erroPagamento}</p>}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalPagamento(null)}>Cancelar</button>
              <button className="btn-primary" onClick={registrarPagamento} disabled={salvandoPagamento}>
                {salvandoPagamento ? 'Salvando...' : 'Registrar pagamento'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal registrar prejuízo */}
      {modalPrejuizo && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalPrejuizo(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>⚠️ Registrar prejuízo</h2>
              <button className="btn-ghost" onClick={() => setModalPrejuizo(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 14 }}>
                Reserva de <strong>{modalPrejuizo.clienteNome}</strong> — registro interno, não gera cobrança automática.
              </p>
              <div className="form-group">
                <label className="form-label">Valor do prejuízo (R$)</label>
                <InputMoeda value={formPrejuizo.valor} onChange={v => setFormPrejuizo(f => ({ ...f, valor: v }))} placeholder="0,00" />
              </div>
              <div className="form-group" style={{ marginTop: 12 }}>
                <label className="form-label">O que aconteceu</label>
                <textarea rows={3} value={formPrejuizo.observacao}
                  onChange={e => setFormPrejuizo(f => ({ ...f, observacao: e.target.value }))}
                  placeholder="Ex: sumiu a roupa de cama e a colcha" />
              </div>
              <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 8 }}>
                Deixe o valor em branco e salve pra remover o aviso desta reserva.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalPrejuizo(null)}>Cancelar</button>
              <button className="btn-primary" onClick={salvarPrejuizo} disabled={salvandoPrejuizo}>
                {salvandoPrejuizo ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal avaliar cliente */}
      {modalAvaliarCliente && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalAvaliarCliente(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>⭐ Avaliar cliente</h2>
              <button className="btn-ghost" onClick={() => setModalAvaliarCliente(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 14 }}>
                Como foi a experiência com <strong>{modalAvaliarCliente.clienteNome}</strong>?
              </p>
              <div style={{ display: 'flex', gap: 4, marginBottom: 16 }}>
                {[1, 2, 3, 4, 5].map(n => (
                  <button key={n} type="button" onClick={() => setFormAvaliarCliente(f => ({ ...f, nota: n }))}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                    <Star size={28} fill={n <= formAvaliarCliente.nota ? 'var(--accent)' : 'none'}
                      color={n <= formAvaliarCliente.nota ? 'var(--accent)' : 'var(--border)'} />
                  </button>
                ))}
              </div>
              <div className="form-group">
                <label className="form-label">Comentário (opcional)</label>
                <textarea rows={3} value={formAvaliarCliente.comentario}
                  onChange={e => setFormAvaliarCliente(f => ({ ...f, comentario: e.target.value }))}
                  placeholder="Ex: cliente pontual, deixou tudo limpo" />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalAvaliarCliente(null)}>Cancelar</button>
              <button className="btn-primary" onClick={salvarAvaliacaoCliente} disabled={salvandoAvaliacaoCliente}>
                {salvandoAvaliacaoCliente ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal reservas perdidas */}
      {modalPerdidas && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalPerdidas(false)}>
          <div className="modal" style={{ maxWidth: 560 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Reservas Perdidas ({totalPerdidas})</h2>
              <button className="btn-ghost" onClick={() => setModalPerdidas(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
                <div className="cx-tipo-toggle">
                  <button className={periodoPerdidasTipo === 'todos' ? 'active' : ''} onClick={() => { setPeriodoPerdidasTipo('todos'); setPaginaPerdidas(1); }}>Todas</button>
                  <button className={periodoPerdidasTipo === 'mes' ? 'active' : ''} onClick={() => { setPeriodoPerdidasTipo('mes'); setPaginaPerdidas(1); }}>Por mês</button>
                </div>
                {periodoPerdidasTipo === 'mes' && (
                  <>
                    <button className="btn-secondary" onClick={() => navMesPerdidas(-1)} style={{ padding: '6px 10px' }}><ChevronLeft size={16} /></button>
                    <span style={{ fontWeight: 600, fontSize: 14, textTransform: 'capitalize' }}>{MESES[mesPerdidas]} {anoPerdidas}</span>
                    <button className="btn-secondary" onClick={() => navMesPerdidas(1)} style={{ padding: '6px 10px' }}><ChevronRight size={16} /></button>
                  </>
                )}
              </div>

              {carregandoPerdidas ? (
                <p style={{ fontSize: 13, color: 'var(--text-3)', textAlign: 'center', padding: '20px 0' }}>Carregando...</p>
              ) : perdidas.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-3)', textAlign: 'center', padding: '20px 0' }}>Nenhuma reserva perdida encontrada.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {perdidas.map(r => (
                    <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 8 }}>
                      <div>
                        <div style={{ fontWeight: 500, fontSize: 13 }}>{r.clienteNome}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{fmtData(r.dataInicio)} — {fmtData(r.dataFim)} · criada em {fmtData(r.criadoEm)}</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <strong style={{ fontSize: 13 }}>{fmt(r.valor)}</strong>
                        <button className="btn-ghost" style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, color: 'var(--green)' }}
                          title="Perguntar pelo WhatsApp se o cliente ainda quer a data"
                          onClick={() => perguntarSeAindaQuer(r)}>
                          <MessageCircle size={12} /> Ainda quer a data?
                        </button>
                        <button className="btn-ghost" style={{ fontSize: 11 }}
                          onClick={() => reativarReserva(r)} disabled={reativando === r.id}>
                          {reativando === r.id ? 'Reativando...' : 'Reativar'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {totalPerdidas > PERDIDAS_POR_PAGINA && (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, marginTop: 16 }}>
                  <button className="btn-secondary" disabled={paginaPerdidas <= 1} onClick={() => setPaginaPerdidas(p => Math.max(1, p - 1))} style={{ padding: '4px 10px' }}>Anterior</button>
                  <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{paginaPerdidas} / {Math.max(1, Math.ceil(totalPerdidas / PERDIDAS_POR_PAGINA))}</span>
                  <button className="btn-secondary" disabled={paginaPerdidas >= Math.ceil(totalPerdidas / PERDIDAS_POR_PAGINA)} onClick={() => setPaginaPerdidas(p => p + 1)} style={{ padding: '4px 10px' }}>Próxima</button>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalPerdidas(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal excluir reserva */}
      {avisoExpirada && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setAvisoExpirada(null)}>
          <div className="modal" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--yellow)' }}>Reserva expirada</h2>
              <button className="btn-ghost" onClick={() => setAvisoExpirada(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                A reserva de <strong style={{ color: 'var(--text-1)' }}>{avisoExpirada.reserva.clienteNome}</strong> ({fmtData(avisoExpirada.reserva.dataInicio)} — {fmtData(avisoExpirada.reserva.dataFim)}) está <strong>expirada</strong>:
                o prazo para pagamento passou e essas datas podem já estar livres para outro cliente.
              </p>
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7, marginTop: 10 }}>
                Tem certeza que quer enviar o contrato {avisoExpirada.via === 'email' ? 'por e-mail' : 'pelo WhatsApp'} mesmo assim?
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setAvisoExpirada(null)}>Cancelar</button>
              <button className="btn-primary" onClick={confirmarEnvioExpirada}>Enviar mesmo assim</button>
            </div>
          </div>
        </div>
      )}

      {modalExcluir && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalExcluir(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Excluir reserva</h2>
              <button className="btn-ghost" onClick={() => setModalExcluir(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Tem certeza que deseja excluir a reserva de <strong style={{ color: 'var(--text-1)' }}>{modalExcluir.clienteNome}</strong>?
                Essa ação não pode ser desfeita.
              </p>
              {modalExcluir.status === 'confirmada' && (
                <p style={{ color: 'var(--red)', fontSize: 13, marginTop: 10, fontWeight: 600 }}>
                  ⚠️ Esta reserva já está confirmada. Se o cliente já pagou de verdade, excluir aqui não desfaz o pagamento — apenas libera as datas no sistema.
                </p>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalExcluir(null)}>Cancelar</button>
              <button className="btn-danger" onClick={confirmarExclusao} disabled={excluindo}>
                {excluindo ? 'Excluindo...' : 'Excluir mesmo assim'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}