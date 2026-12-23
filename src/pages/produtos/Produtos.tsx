import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Plus, Search, Edit2, Trash2, Package, X, ChevronDown, Barcode } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Produto, ComponenteKit } from '../../types';
import { api } from '../../services/api';
import { totalVariacoes } from '../../utils/estoque';
import { sufixoUnidade } from '../../utils/unidade';
import { KitItensEditor } from '../../components/KitItensEditor';
import { somaPrecosDoKit, estoqueDoKit, validarItensDoKit, descontoDoKit } from '../../utils/kit';
import { useToast } from '../../context/ToastContext';
import { InputMoeda } from '../../components/InputMoeda';
import { VendasDoProdutoModal } from '../../components/VendasDoProdutoModal';
import { AcoesDaLinha } from '../../components/AcoesDaLinha';
import { BarraFixaMobile } from '../../components/BarraFixaMobile';
import { useIsMobile } from '../../hooks/useIsMobile';
import { FotoDoProduto } from '../../components/FotoDoProduto';
import { MiniaturaProduto } from '../../components/MiniaturaProduto';
import { AlteracaoFoto, enviarAlteracaoDaFoto, lojaTemFotos } from '../../utils/fotoProduto';
import { TEXTO_GERAR_CODIGO, dicaDoBotaoGerar } from '../../utils/codigoBarras';
import './Produtos.css';
import { Paginacao } from '@/components/Paginacao';

interface Variacao {
  id?: string;
  tamanho?: string;
  cor?: string;
  outroCampo?: string;
  codigoBarras?: string;
  estoque: number;
  estoqueMinimo: number;
  ativo?: boolean;
}

function fmt(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function fmtEstoque(p: any): string {
  if (p.tipoVenda === 'fracionado') {
    const v = (p.estoque ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
    return `${v} ${p.unidadeMedida}`;
  }
  return `${p.estoque} ${sufixoUnidade(p.tipoVenda, p.estoque)}`;
}

type FormData = Omit<Produto, 'id' | 'criadoEm'>;
const EMPTY: FormData = {
  nome: '', categoria: '', precoCusto: 0, precoVenda: 0,
  estoque: 0, estoqueMinimo: 3, codigoBarras: '', descricao: '', ativo: true,
  tipoVenda: 'unidade', unidadeMedida: 'un', marcaId: null, fornecedorId: null,
};

export function Produtos() {
  const navigate = useNavigate();
  const location = useLocation();
  const { produtos, fornecedores, deleteProduto, recarregar, fotosProdutoDisponivel } = useApp();
  const isMobile = useIsMobile();
  const mostrarFotos = fotosProdutoDisponivel && lojaTemFotos(produtos);   // a coluna de foto só aparece depois que a loja cadastra a primeira foto
  const [temOrdemServico, setTemOrdemServico] = useState(false);
  const [marcas, setMarcas] = useState<{ id: string; nome: string }[]>([]);
  const [marcaFiltro, setMarcaFiltro] = useState<string>('todas');
  const [fornecedorFiltro, setFornecedorFiltro] = useState<string>('todos'); // 'todos' | 'sem' | id
  const [modalMarcas, setModalMarcas] = useState(false);
  const [novaMarcaNome, setNovaMarcaNome] = useState('');
  const [editandoMarcaId, setEditandoMarcaId] = useState<string | null>(null);
  const [editMarcaNome, setEditMarcaNome] = useState('');
  const [confirmExcluirMarca, setConfirmExcluirMarca] = useState<{ id: string; nome: string } | null>(null);
  const [busca, setBusca]         = useState('');
  const [catFiltro, setCat]       = useState<string>('todas');
  const [catMenuAberto, setCatMenuAberto] = useState(false);
  const catMenuRef = useRef<HTMLDivElement>(null);
  const [acoesMenuAberto, setAcoesMenuAberto] = useState(false);
  const acoesMenuRef = useRef<HTMLDivElement>(null);
  const [statusFiltro, setStatus] = useState<'todos' | 'ativo' | 'inativo'>('todos');
  const [modal, setModal]         = useState<'novo' | 'editar' | null>(null);
  const [vendasDoProduto, setVendasDoProduto] = useState<{ id: string; nome: string } | null>(null);
  const [editId, setEditId]       = useState<string | null>(null);
  const [form, setForm]           = useState<FormData>(EMPTY);
  const [alteracaoFoto, setAlteracaoFoto] = useState<AlteracaoFoto>(null);   // foto nova/remoção pedida no cadastro (vai ao salvar)
  const [confirmDel, setDel]      = useState<string | null>(null);
  const [cats, setCats] = useState<{id: string; nome: string; tipoTamanho?: string; usaTamanho?: boolean; usaCor?: boolean; tamanhosPersonalizados?: string}[]>([]);
  const [variacoes, setVariacoes] = useState<Variacao[]>([]);
  const [kitItens, setKitItens] = useState<ComponenteKit[]>([]); // itens do kit sendo editado (tipo de venda "kit")
  const [estoqueInicial, setEstoqueInicial] = useState(0); // estoque do produto quando o modal de edição abriu
  const [usarCodigoPorVariacao, setUsarCodigoPorVariacao] = useState(false);
  const [camposExtras, setCamposExtras] = useState<any[]>([]);
  const [temVariacoes, setTemVariacoes] = useState(false);
  const [tipoTamanho, setTipoTamanho] = useState<string>('letra');
  const [modalCat, setModalCat] = useState(false);
  const [modalGerenciar, setModalGerenciar] = useState(false);
  const [editCatId, setEditCatId] = useState<string | null>(null);
  const [catForm, setCatForm] = useState({ nome: '', modo: 'tamanho_cor', tipoTamanho: 'letra', tamanhosPersonalizados: '' });
  const [savingCat, setSavingCat] = useState(false);
  const [paginaAtual, setPaginaAtual] = useState(1);
  const [porPagina, setPorPagina] = useState(10);
  const { sucesso, erro, aviso } = useToast();
  const [catParaExcluir, setCatParaExcluir] = useState<any>(null);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [confirmStatusLote, setConfirmStatusLote] = useState<boolean | null>(null);
  const [aplicandoStatusLote, setAplicandoStatusLote] = useState(false);

  const TAMANHOS_LETRA = ['PP', 'P', 'M', 'G', 'GG', 'XG'];
  const TAMANHOS_NUMERO = ['32', '34', '36', '38', '40', '42', '44', '46'];

    const lucro = (p: Produto) => {
    if (p.precoCusto === 0) return null;
    return ((p.precoVenda - p.precoCusto) / p.precoCusto * 100).toFixed(0);
  };

  // Estoque calculado por variações
  const estoqueVariacoes    = variacoes.reduce((s, v) => s + v.estoque, 0);
  const estoqueMinVariacoes = variacoes.reduce((s, v) => s + v.estoqueMinimo, 0);
  const ehKit               = form.tipoVenda === 'kit';
  const temVarsNoModal      = !ehKit && temVariacoes && variacoes.length > 0;
  // Produtos que podem entrar num kit: ativos, que não sejam kits, nem o próprio kit, nem tenham grade (tamanho/cor)
  const candidatosKit = produtos.filter(p => p.ativo && p.tipoVenda !== 'kit' && p.id !== editId && !(p.variacoes ?? []).some(v => v.ativo));
  const produtoPorId = (id: string) => produtos.find(p => p.id === id);
  const somaItensKit = somaPrecosDoKit(kitItens, id => produtoPorId(id)?.precoVenda ?? 0);
  const descontoKit = descontoDoKit(form.precoVenda, somaItensKit);
  const estoqueVirtualKit = estoqueDoKit(kitItens, id => produtoPorId(id)?.estoque ?? 0);

  // Config da categoria selecionada
  const catAtual = cats.find(c => c.nome === form.categoria);
  const catUsaTamanho = catAtual?.usaTamanho ?? true;
  const catUsaCor = catAtual?.usaCor ?? true;
  const catSemGrade = catAtual ? (!catUsaTamanho && !catUsaCor) : false;

  // Lista de tamanhos conforme o tipo
  const tamanhosDisponiveis = (() => {
    if (catAtual?.tipoTamanho === 'personalizado' && catAtual?.tamanhosPersonalizados) {
      return catAtual.tamanhosPersonalizados.split(',').map(t => t.trim()).filter(Boolean);
    }
    return tipoTamanho === 'numero' ? TAMANHOS_NUMERO : TAMANHOS_LETRA;
  })();

  

  const fornecedorOk = (p: Produto) =>
    fornecedorFiltro === 'todos' || (fornecedorFiltro === 'sem' ? !p.fornecedorId : p.fornecedorId === fornecedorFiltro);
  const fornecedoresOrdenados = [...fornecedores].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const lista = produtos.filter(p => {
    const ok     = p.nome.toLowerCase().includes(busca.toLowerCase()) ||
                   (p.codigoBarras?.includes(busca) ?? false);
    const catOk  = catFiltro === 'todas' || p.categoria === catFiltro;
    const statOk = statusFiltro === 'todos' || (statusFiltro === 'ativo' ? p.ativo : !p.ativo);
    const marcaOk = marcaFiltro === 'todas' || p.marcaId === marcaFiltro;
    const fornOk = fornecedorOk(p);
    return ok && catOk && statOk && marcaOk && fornOk;
  });

  // Usa select com busca quando passar de 10 categorias — com poucas, pills
  // continuam mais rápidas de clicar direto.
  const usarSelectCategoria = cats.length > 10;
  const catsOrdenadas = [...cats].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  // Contagem por categoria respeita busca/status/marca já aplicados, mas
  // ignora o próprio filtro de categoria — assim cada opção mostra quantos
  // produtos apareceriam SE ela fosse escolhida.
  const produtosParaContagem = produtos.filter(p => {
    const ok = p.nome.toLowerCase().includes(busca.toLowerCase()) || (p.codigoBarras?.includes(busca) ?? false);
    const statOk = statusFiltro === 'todos' || (statusFiltro === 'ativo' ? p.ativo : !p.ativo);
    const marcaOk = marcaFiltro === 'todas' || p.marcaId === marcaFiltro;
    return ok && statOk && marcaOk && fornecedorOk(p);
  });
  const contagemPorCategoria: Record<string, number> = {};
  produtosParaContagem.forEach(p => { contagemPorCategoria[p.categoria] = (contagemPorCategoria[p.categoria] ?? 0) + 1; });

  const totalPaginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const paginaSegura = Math.min(paginaAtual, totalPaginas);
  const listaPaginada = lista.slice((paginaSegura - 1) * porPagina, paginaSegura * porPagina);

  const idsFiltrados = lista.map(p => p.id);
  const todosFiltradosSelecionados = idsFiltrados.length > 0 && idsFiltrados.every(id => selecionados.has(id));

  function toggleSelecionado(id: string) {
    setSelecionados(prev => {
      const novo = new Set(prev);
      if (novo.has(id)) novo.delete(id); else novo.add(id);
      return novo;
    });
  }

  function toggleSelecionarTodosFiltrados() {
    setSelecionados(prev => {
      if (todosFiltradosSelecionados) {
        const novo = new Set(prev);
        idsFiltrados.forEach(id => novo.delete(id));
        return novo;
      }
      return new Set([...prev, ...idsFiltrados]);
    });
  }

  async function aplicarStatusLote(ativo: boolean) {
    const qtd = selecionados.size;
    setAplicandoStatusLote(true);
    try {
      const res = await api.put<{ atualizados?: number; ignorados?: number }>('/api/produtos/status-em-lote', { ids: Array.from(selecionados), ativo });
      await recarregar();
      setSelecionados(new Set());
      setConfirmStatusLote(null);
      const ignorados = res?.ignorados ?? 0;
      if (ignorados > 0) {
        aviso(`${qtd - ignorados} produto(s) inativado(s). ${ignorados} não foi(ram) inativado(s) porque faz(em) parte de kit ativo: inative o kit antes.`);
      } else {
        sucesso(`${qtd} produto(s) ${ativo ? 'ativado(s)' : 'inativado(s)'} com sucesso.`);
      }
    } catch (e) {
      erro('Erro ao atualizar produtos: ' + (e as Error).message);
    } finally {
      setAplicandoStatusLote(false);
    }
  }

  function carregarCategorias() {
    api.get<any[]>('/api/categorias').then(res => {
      if (res.length > 0) {
        setCats(res);
        setForm(f => ({ ...f, categoria: f.categoria || res[0].nome }));
      }
    }).catch(() => {});
  }

  async function salvarCategoria() {
    if (!catForm.nome.trim()) { erro('Digite o nome da categoria.'); return; }
    setSavingCat(true);
    try {
      const payload = {
        nome: catForm.nome.trim(),
        tipoTamanho: catForm.tipoTamanho,
        usaTamanho: catForm.modo === 'tamanho_cor' || catForm.modo === 'so_tamanho',
        usaCor: catForm.modo === 'tamanho_cor' || catForm.modo === 'so_cor',
        tamanhosPersonalizados: catForm.tipoTamanho === 'personalizado' ? catForm.tamanhosPersonalizados : null,
      };
      let nova: any;
      if (editCatId) {
        nova = await api.put<any>(`/api/categorias/${editCatId}`, payload);
      } else {
        nova = await api.post<any>('/api/categorias', payload);
      }
      await carregarCategorias();
      await recarregar();
      setForm(f => ({ ...f, categoria: nova.nome }));
      setTipoTamanho(nova.tipoTamanho ?? 'letra');
      sucesso(editCatId ? 'Categoria atualizada.' : 'Categoria criada.');
      setModalCat(false);
      setEditCatId(null);
    } catch (e) {
      erro('Erro ao salvar categoria: ' + (e as Error).message);
    } finally {
      setSavingCat(false);
    }
  }

  function abrirEditarCategoria(c: any) {
    setEditCatId(c.id);
    const modo = (!c.usaTamanho && !c.usaCor) ? 'sem_grade'
      : (c.usaTamanho && c.usaCor) ? 'tamanho_cor'
      : c.usaTamanho ? 'so_tamanho'
      : 'so_cor';

    setCatForm({
      nome: c.nome,
      modo,
      tipoTamanho: c.tipoTamanho ?? 'letra',
      tamanhosPersonalizados: c.tamanhosPersonalizados ?? '',
    });
    setModalGerenciar(false);
    setModalCat(true);
  }

  function pedirExcluirCategoria(c: any) {
    setCatParaExcluir(c);
  }

  async function confirmarExcluirCategoria() {
    if (!catParaExcluir) return;
    try {
      await api.delete(`/api/categorias/${catParaExcluir.id}`);
      await carregarCategorias();
      await recarregar();
      sucesso('Categoria excluída com sucesso.');
      setCatParaExcluir(null);
    } catch (e) {
      erro((e as Error).message);
      setCatParaExcluir(null);
    }
  }

  function codigosVariacoes(p: Produto): string[] {
    return (p.variacoes ?? []).map(v => v.codigoBarras).filter((c): c is string => !!c);
  }

  // Chegou de "Vendas excluídas → Recriar produto": abre o cadastro já preenchido com o que a venda guardou (nome, código e preço)
  useEffect(() => {
    const novo = (location.state as { novoProduto?: { nome: string; codigoBarras: string; precoVenda: number } } | null)?.novoProduto;
    if (!novo || cats.length === 0) return;
    abrirNovo();
    setForm(f => ({ ...f, nome: novo.nome, codigoBarras: novo.codigoBarras, precoVenda: novo.precoVenda }));
    navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state, cats.length]);

  function abrirNovo() {
    const catInicial = cats[0];
    setForm({ ...EMPTY, categoria: catInicial?.nome ?? '' });
    setTipoTamanho(catInicial?.tipoTamanho ?? 'letra');
    setVariacoes([]);
    setKitItens([]);
    setUsarCodigoPorVariacao(false);
    setAlteracaoFoto(null);
    setEditId(null);
    setModal('novo');
  }

  function abrirEditar(p: Produto) {
    setForm({ ...p });
    setKitItens((p.componentes ?? []).map(c => ({ produtoId: c.produtoId, quantidade: c.quantidade })));
    setEstoqueInicial(p.estoque ?? 0);
    setAlteracaoFoto(null);
    setEditId(p.id);
    setModal('editar');
    const cat = cats.find(c => c.nome === p.categoria);
    setTipoTamanho(cat?.tipoTamanho ?? 'letra');
    api.get<any[]>(`/api/produtos/${p.id}/variacoes`).then(res => {
      const lista = res.map((v: any) => ({
        id: v.id, tamanho: v.tamanho, cor: v.cor,
        outroCampo: v.outroCampo, codigoBarras: v.codigoBarras, estoque: v.estoque,
        estoqueMinimo: v.estoqueMinimo, ativo: v.ativo,
      }));
      setVariacoes(lista);
      setUsarCodigoPorVariacao(lista.some((v: Variacao) => !!v.codigoBarras));
    }).catch(() => setVariacoes([]));
  }

  // Gera EAN-13 interno da loja (prefixo 2). Não vale para NF-e/marketplace, mas funciona em leitor e etiqueta.
  const [gerandoCodigo, setGerandoCodigo] = useState(false);
  async function buscarCodigos(qtd: number): Promise<string[]> {
    const emUso = [form.codigoBarras, ...variacoes.map(v => v.codigoBarras)].filter((c): c is string => !!c);
    const r = await api.get<{ codigos: string[] }>(
      `/api/produtos/gerar-codigos?quantidade=${qtd}&ignorar=${encodeURIComponent(emUso.join(','))}`);
    return r.codigos;
  }

  async function gerarCodigoProduto() {
    setGerandoCodigo(true);
    try {
      const [codigo] = await buscarCodigos(1);
      setForm(f => ({ ...f, codigoBarras: codigo }));
    } catch (e) {
      erro('Não foi possível gerar o código: ' + (e as Error).message);
    } finally { setGerandoCodigo(false); }
  }

  async function gerarCodigosVariacoes() {
    const faltando = variacoes.filter(v => !v.codigoBarras).length;
    if (faltando === 0) { aviso('Todas as variações já têm código de barras.'); return; }
    setGerandoCodigo(true);
    try {
      const codigos = await buscarCodigos(faltando);
      let k = 0;
      setVariacoes(prev => prev.map(v => v.codigoBarras ? v : { ...v, codigoBarras: codigos[k++] }));
      setUsarCodigoPorVariacao(true);
      sucesso(`${faltando} código${faltando > 1 ? 's' : ''} gerado${faltando > 1 ? 's' : ''}.`);
    } catch (e) {
      erro('Não foi possível gerar os códigos: ' + (e as Error).message);
    } finally { setGerandoCodigo(false); }
  }

  async function salvar() {
    if (!form.nome.trim()) return;
    const erroKit = ehKit ? validarItensDoKit(kitItens) : null;
    if (erroKit) { aviso(erroKit); return; }
    try {
      let produtoId: string;
      // O kit não tem estoque próprio nem grade: só vai a lista de itens
      const corpo = ehKit ? { ...form, estoque: 0, componentes: kitItens.map(i => ({ produtoId: i.produtoId, quantidade: Number(i.quantidade) })) } : form;
      if (modal === 'novo') {
        const novo = await api.post<any>('/api/produtos', corpo);
        produtoId = novo.id;
      } else if (editId) {
        await api.put(`/api/produtos/${editId}`, corpo);
        produtoId = editId;
        // O cadastro não altera o estoque: se o campo foi mudado, registra como ajuste (com histórico), como na tela Estoque.
        // Produto com grade tem o estoque calculado pelas variações, então não entra aqui.
        const novoEstoque = Number(form.estoque) || 0;
        if (!ehKit && !temVarsNoModal && novoEstoque !== estoqueInicial) {
          await api.post('/api/estoque/ajuste', {
            produtoId: editId, quantidade: novoEstoque, tipo: 'ajuste', observacao: 'Ajuste pelo cadastro do produto',
          });
        }
      } else return;

      for (const v of ehKit ? [] : variacoes) {
        const payload = usarCodigoPorVariacao ? v : { ...v, codigoBarras: '' };
        if (v.id) await api.put(`/api/produtos/${produtoId}/variacoes/${v.id}`, payload);
        else      await api.post(`/api/produtos/${produtoId}/variacoes`, payload);
      }

      // A foto vai depois de salvar o produto; se ela falhar, o produto já está salvo e a pessoa é avisada
      let erroFoto: string | null = null;
      try { await enviarAlteracaoDaFoto(produtoId, alteracaoFoto); } catch (ef) { erroFoto = (ef as Error).message; }

      await recarregar();
      if (erroFoto) aviso(`Produto salvo, mas a foto não foi enviada: ${erroFoto}`);
      else sucesso(modal === 'novo' ? 'Produto cadastrado.' : 'Produto atualizado.');
      setModal(null);
    } catch (e) {
      const err = e as Error & { status?: number };
      if (err.status === 409) {
        aviso(err.message);
      } else {
        erro('Erro ao salvar: ' + err.message);
      }
    }
  }

  function confirmarDelete(id: string) { setDel(id); }
  
  async function executarDelete() {
    if (!confirmDel) return;
    const nome = produtos.find(p => p.id === confirmDel)?.nome ?? 'Produto';
    try {
      // Produto com vendas não pode ser excluído: avisa e abre a lista das vendas para a pessoa resolver (excluir a venda ou cancelar o item)
      let totalVendas = 0;
      try {
        totalVendas = (await api.get<{ total: number }>(`/api/vendas/por-produto/${confirmDel}?pagina=1&tamanho=1`)).total;
      } catch { /* sem permissão ou sem conexão: segue com a exclusão normal, que mostra o motivo */ }
      if (totalVendas > 0) {
        aviso(`"${nome}" tem ${totalVendas} venda(s). Resolva as vendas para poder excluir o produto.`);
        setVendasDoProduto({ id: confirmDel, nome });
        setDel(null);
        return;
      }
      await deleteProduto(confirmDel);
      sucesso(`"${nome}" excluído com sucesso.`);
      setDel(null);
    } catch (e) {
      erro((e as Error).message);
      setDel(null);
    }
  }

  useEffect(() => {
    carregarCategorias();

    api.get<any[]>('/api/perfis/loja/campos-extras').then(res => {
      setCamposExtras(res);
      const temTamanhoOuCor = res.some(c => c.chave === 'tamanho' || c.chave === 'cor');
      setTemVariacoes(temTamanhoOuCor);
    }).catch(() => {});

    api.get<any>('/api/loja/situacao')
      .then(res => setTemOrdemServico(Array.isArray(res?.modulosAtivos) && res.modulosAtivos.includes('ordem_servico')))
      .catch(() => {});

    carregarMarcas();
  }, []);

  function carregarMarcas() {
    api.get<{ id: string; nome: string }[]>('/api/marcas').then(setMarcas).catch(() => {});
  }

  async function criarMarca() {
    if (!novaMarcaNome.trim()) return;
    try {
      await api.post('/api/marcas', { nome: novaMarcaNome.trim() });
      setNovaMarcaNome('');
      carregarMarcas();
    } catch (e) {
      erro((e as Error).message);
    }
  }

  function iniciarEdicaoMarca(m: { id: string; nome: string }) {
    setEditandoMarcaId(m.id);
    setEditMarcaNome(m.nome);
  }

  async function salvarEdicaoMarca(id: string) {
    if (!editMarcaNome.trim()) return;
    try {
      await api.put(`/api/marcas/${id}`, { nome: editMarcaNome.trim() });
      setEditandoMarcaId(null);
      carregarMarcas();
    } catch (e) {
      erro((e as Error).message);
    }
  }

  async function excluirMarca() {
    if (!confirmExcluirMarca) return;
    try {
      await api.delete(`/api/marcas/${confirmExcluirMarca.id}`);
      sucesso('Marca excluída.');
      setConfirmExcluirMarca(null);
      carregarMarcas();
    } catch (e) {
      erro((e as Error).message);
      setConfirmExcluirMarca(null);
    }
  }

  useEffect(() => {
    setPaginaAtual(1);
  }, [busca, catFiltro, statusFiltro, fornecedorFiltro, marcaFiltro, porPagina]);

  useEffect(() => {
    function aoClicarFora(e: MouseEvent) {
      if (catMenuRef.current && !catMenuRef.current.contains(e.target as Node)) setCatMenuAberto(false);
      if (acoesMenuRef.current && !acoesMenuRef.current.contains(e.target as Node)) setAcoesMenuAberto(false);
    }
    document.addEventListener('mousedown', aoClicarFora);
    return () => document.removeEventListener('mousedown', aoClicarFora);
  }, []);

  const acoesCabecalho = (
        <div className="prod-header-actions">
          {/* Desktop: botões separados */}
          <div className="prod-actions-desktop">
            <button className="btn-secondary" onClick={() => navigate('/produtos/precificacao')}>
              Precificação
            </button>
            <button className="btn-secondary" onClick={() => setModalGerenciar(true)}>
              Gerenciar categorias
            </button>
            {temOrdemServico && (
              <button className="btn-secondary" onClick={() => setModalMarcas(true)}>
                Gerenciar marcas
              </button>
            )}
          </div>
          {/* Mobile: menu "Mais ações" */}
          <div className="cat-select-wrap prod-actions-mobile" ref={acoesMenuRef}>
            <button type="button" className="cat-select-btn" onClick={() => setAcoesMenuAberto(v => !v)}>
              <span>Gerenciar</span>
              <ChevronDown size={14} style={{ transform: acoesMenuAberto ? 'rotate(180deg)' : undefined, transition: 'transform .15s' }} />
            </button>
            {acoesMenuAberto && (
              <div className="cat-select-menu">
                <button type="button" className="cat-select-item"
                  onClick={() => { setAcoesMenuAberto(false); navigate('/produtos/precificacao'); }}>
                  <span>Precificação</span>
                </button>
                <button type="button" className="cat-select-item"
                  onClick={() => { setAcoesMenuAberto(false); setModalGerenciar(true); }}>
                  <span>Gerenciar categorias</span>
                </button>
                {temOrdemServico && (
                  <button type="button" className="cat-select-item"
                    onClick={() => { setAcoesMenuAberto(false); setModalMarcas(true); }}>
                    <span>Gerenciar marcas</span>
                  </button>
                )}
              </div>
            )}
          </div>
          <button className="btn-primary" onClick={abrirNovo}>
            <Plus size={15} style={{ verticalAlign: -2 }} /> Novo produto
          </button>
        </div>
  );

  const resumoCatalogo = (() => {
        const ativos = produtos.filter(p => p.ativo);
        const emFalta = ativos.filter(p => {
          const vars = (p as any).variacoes?.filter((v: any) => v.ativo);
          if (vars?.length > 0) return vars.some((v: any) => v.estoque <= v.estoqueMinimo);
          return p.estoque <= p.estoqueMinimo;
        }).length;
        const valorEstoque = ativos.reduce((t, p) => {
          const vars = (p as any).variacoes?.filter((v: any) => v.ativo);
          const qtd = vars?.length > 0 ? vars.reduce((s2: number, v: any) => s2 + (v.estoque || 0), 0) : (p.estoque || 0);
          return t + qtd * (p.precoCusto || 0);
        }, 0);
        return (
          <div className="dash-stats" style={{ marginBottom: 16 }}>
            <div className="stat-card"><div className="stat-label">Produtos</div><div className="stat-value">{produtos.length}</div><div className="stat-sub">{ativos.length} ativos · {produtos.length - ativos.length} inativos</div></div>
            <div className="stat-card" style={emFalta > 0 ? { borderColor: 'rgba(251,191,36,0.35)' } : undefined}>
              <div className="stat-label">Estoque baixo</div>
              <div className="stat-value" style={emFalta > 0 ? { color: 'var(--yellow)' } : undefined}>{emFalta}</div>
              <div className="stat-sub">no mínimo ou abaixo</div>
            </div>
            <div className="stat-card"><div className="stat-label">Valor em estoque</div><div className="stat-value">{fmt(valorEstoque)}</div><div className="stat-sub">a preço de custo</div></div>
          </div>
        );
      })();

  const filtrosDesktop = (
      <div className="prod-filters">
        <div className="search-wrap">
          <Search size={14} className="search-icon" />
          <input className="search-input" placeholder="Buscar por nome ou código..."
            value={busca} onChange={e => setBusca(e.target.value)} />
        </div>
        <div className="prod-filtros-mob">
        {usarSelectCategoria ? (
          <div className="cat-select-wrap" ref={catMenuRef}>
            <button type="button" className="cat-select-btn" onClick={() => setCatMenuAberto(v => !v)}>
              <span>Categoria: {catFiltro === 'todas' ? 'todas' : catFiltro}</span>
              <ChevronDown size={14} style={{ transform: catMenuAberto ? 'rotate(180deg)' : undefined, transition: 'transform .15s' }} />
            </button>
            {catMenuAberto && (
              <div className="cat-select-menu">
                <button type="button" className={`cat-select-item${catFiltro === 'todas' ? ' active' : ''}`}
                  onClick={() => { setCat('todas'); setCatMenuAberto(false); }}>
                  <span>Todas</span><span className="cat-select-count">{produtosParaContagem.length}</span>
                </button>
                {catsOrdenadas.map(c => (
                  <button type="button" key={c.id} className={`cat-select-item${catFiltro === c.nome ? ' active' : ''}`}
                    onClick={() => { setCat(c.nome); setCatMenuAberto(false); }}>
                    <span>{c.nome}</span><span className="cat-select-count">{contagemPorCategoria[c.nome] ?? 0}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="cat-tabs">
            <button className={`cat-tab${catFiltro === 'todas' ? ' active' : ''}`} onClick={() => setCat('todas')}>Todas</button>
            {cats.map(c => (
              <button key={c.id} className={`cat-tab${catFiltro === c.nome ? ' active' : ''}`} onClick={() => setCat(c.nome)}>
                {c.nome}
              </button>
            ))}
          </div>
        )}
        <div className="cat-tabs">
          <button className={`cat-tab${statusFiltro === 'todos'   ? ' active' : ''}`} onClick={() => setStatus('todos')}>Todos</button>
          <button className={`cat-tab${statusFiltro === 'ativo'   ? ' active' : ''}`} onClick={() => setStatus('ativo')}>Ativos</button>
          <button className={`cat-tab${statusFiltro === 'inativo' ? ' active' : ''}`} onClick={() => setStatus('inativo')}>Inativos</button>
        </div>
        {temOrdemServico && marcas.length > 0 && (
          <div className="cat-tabs">
            <button className={`cat-tab${marcaFiltro === 'todas' ? ' active' : ''}`} onClick={() => setMarcaFiltro('todas')}>Todas marcas</button>
            {marcas.map(m => (
              <button key={m.id} className={`cat-tab${marcaFiltro === m.id ? ' active' : ''}`} onClick={() => setMarcaFiltro(m.id)}>
                {m.nome}
              </button>
            ))}
          </div>
        )}
        </div>

        {/* Desktop: filtros em select */}
        <div className="prod-filtros-desk">
          <select className="prod-filtro-select" value={catFiltro} onChange={e => setCat(e.target.value)} aria-label="Categoria">
            <option value="todas">Todas as categorias ({produtosParaContagem.length})</option>
            {catsOrdenadas.map(c => <option key={c.id} value={c.nome}>{c.nome} ({contagemPorCategoria[c.nome] ?? 0})</option>)}
          </select>
          <select className="prod-filtro-select" value={statusFiltro} onChange={e => setStatus(e.target.value as 'todos' | 'ativo' | 'inativo')} aria-label="Status">
            <option value="todos">Ativos e inativos</option>
            <option value="ativo">Somente ativos</option>
            <option value="inativo">Somente inativos</option>
          </select>
          {temOrdemServico && marcas.length > 0 && (
            <select className="prod-filtro-select" value={marcaFiltro} onChange={e => setMarcaFiltro(e.target.value)} aria-label="Marca">
              <option value="todas">Todas as marcas</option>
              {marcas.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          )}
        </div>

        <select className="prod-filtro-select" value={fornecedorFiltro} onChange={e => setFornecedorFiltro(e.target.value)} aria-label="Fornecedor">
          <option value="todos">Todos os fornecedores</option>
          <option value="sem">Sem fornecedor</option>
          {fornecedoresOrdenados.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
        </select>
      </div>
  );

  // Celular: botões, busca e filtros numa barra presa no topo. Categoria e fornecedor em select; status em pílulas, numa linha abaixo.
  const barraCelular = (
    <BarraFixaMobile classe="prod-barra-mobile">
      {acoesCabecalho}
      <div className="search-wrap prod-busca-mobile">
        <Search size={14} className="search-icon" />
        <input className="search-input" placeholder="Buscar por nome ou código..." value={busca} onChange={e => setBusca(e.target.value)} />
      </div>
      <div className="prod-selects-mobile">
        <select className="prod-filtro-select" value={catFiltro} onChange={e => setCat(e.target.value)} aria-label="Categoria">
          <option value="todas">Categorias</option>
          {catsOrdenadas.map(c => <option key={c.id} value={c.nome}>{c.nome} ({contagemPorCategoria[c.nome] ?? 0})</option>)}
        </select>
        <select className="prod-filtro-select" value={fornecedorFiltro} onChange={e => setFornecedorFiltro(e.target.value)} aria-label="Fornecedor">
          <option value="todos">Fornecedores</option>
          <option value="sem">Sem fornecedor</option>
          {fornecedoresOrdenados.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
        </select>
        {temOrdemServico && marcas.length > 0 && (
          <select className="prod-filtro-select" value={marcaFiltro} onChange={e => setMarcaFiltro(e.target.value)} aria-label="Marca">
            <option value="todas">Todas as marcas</option>
            {marcas.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        )}
      </div>
      <div className="cat-tabs prod-status-mobile">
        <button className={`cat-tab${statusFiltro === 'todos' ? ' active' : ''}`} onClick={() => setStatus('todos')}>Todos</button>
        <button className={`cat-tab${statusFiltro === 'ativo' ? ' active' : ''}`} onClick={() => setStatus('ativo')}>Ativos</button>
        <button className={`cat-tab${statusFiltro === 'inativo' ? ' active' : ''}`} onClick={() => setStatus('inativo')}>Inativos</button>
      </div>
    </BarraFixaMobile>
  );

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Produtos</h1>
          <p className="page-subtitle">{produtos.length} produto(s) cadastrado(s)</p>
        </div>
        {!isMobile && acoesCabecalho}
      </div>

      {isMobile && barraCelular}
      {resumoCatalogo}

      {!isMobile && filtrosDesktop}

      {/* Ação em massa */}
      {selecionados.size > 0 && (
        <div className="card prod-bulk-bar">
          <span>{selecionados.size} selecionado(s)</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-secondary" onClick={() => setConfirmStatusLote(true)}>Ativar selecionados</button>
            <button className="btn-secondary" onClick={() => setConfirmStatusLote(false)}>Inativar selecionados</button>
            <button className="btn-ghost" onClick={() => setSelecionados(new Set())}>Limpar seleção</button>
          </div>
        </div>
      )}

      {/* Tabela */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {lista.length === 0 ? (
          <div className="empty" style={{ padding: '40px 0' }}>
            <Package size={32} /><p>Nenhum produto encontrado.</p>
          </div>
        ) : (
          <>
            {/* Tabela — desktop */}
            <div className="table-wrap prod-table-desktop">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 32 }}>
                      <input type="checkbox" className="prod-checkbox" checked={todosFiltradosSelecionados} onChange={toggleSelecionarTodosFiltrados} />
                    </th>
                    {mostrarFotos && <th style={{ width: 56 }}></th>}<th>Produto</th>{temOrdemServico && <th>Marca</th>}<th>Categoria</th><th>Cód. barras</th><th>Fornecedor</th><th>Custo</th>
                    <th>Venda</th><th>Margem</th><th>Estoque</th><th>Mín.</th>
                    <th>Status</th><th className="acoes-celula">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {listaPaginada.map(p => (
                    <tr key={p.id}>
                      <td>
                        <input type="checkbox" className="prod-checkbox" checked={selecionados.has(p.id)} onChange={() => toggleSelecionado(p.id)} />
                      </td>
                      {mostrarFotos && <td><MiniaturaProduto miniUrl={p.fotoMiniaturaUrl} fotoUrl={p.fotoUrl} nome={p.nome} tamanho={44} ampliavel /></td>}
                      <td>
                        <div className="prod-nome">{p.nome}</div>
                      </td>
                      {temOrdemServico && <td style={{ color: 'var(--text-2)' }}>{p.nomeMarca || '—'}</td>}
                      <td><span className="badge badge-accent">{cats.find(c => c.nome === p.categoria)?.nome ?? p.categoria}</span></td>
                      <td>
                        {p.codigoBarras ? <span className="prod-cod" style={{ margin: 0 }}>{p.codigoBarras}</span>
                          : codigosVariacoes(p).length > 0
                            ? <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                {codigosVariacoes(p).map(c => <span key={c} className="prod-cod" style={{ margin: 0 }}>{c}</span>)}
                              </div>
                            : <span style={{ color: 'var(--text-3)' }}>—</span>}
                      </td>
                      <td style={{ color: p.nomeFornecedor ? 'var(--text-2)' : 'var(--text-3)', whiteSpace: 'nowrap' }}>{p.nomeFornecedor || 'Sem fornecedor'}</td>
                      <td style={{ color: 'var(--text-2)' }}>{fmt(p.precoCusto)}</td>
                      <td style={{ fontWeight: 500 }}>{fmt(p.precoVenda)}</td>
                      <td>{lucro(p) && <span className="badge badge-green">+{lucro(p)}%</span>}</td>
                      <td>
                        {(p as any).variacoes?.length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {(p as any).variacoes.map((v: any) => (
                              <span key={v.id} style={{ fontSize: 11, color: v.estoque <= v.estoqueMinimo ? 'var(--red)' : 'var(--green)' }}>
                                {[v.tamanho, v.cor].filter(Boolean).join('/')} — {v.estoque} un.
                              </span>
                            ))}
                            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-1)', borderTop: '1px solid var(--border)', paddingTop: 2, marginTop: 2, whiteSpace: 'nowrap' }}>
                              Total — {totalVariacoes((p as any).variacoes)} un.
                            </span>
                          </div>
                        ) : (
                          <span className={p.estoque <= p.estoqueMinimo ? 'estoque-baixo' : 'estoque-ok'}>
                            {fmtEstoque(p)}
                          </span>
                        )}
                      </td>
                      <td style={{ color: 'var(--text-2)' }}>{fmtEstoque({ ...p, estoque: p.estoqueMinimo })}</td>
                      <td><span className={`badge ${p.ativo ? 'badge-green' : 'badge-red'}`}>{p.ativo ? 'Ativo' : 'Inativo'}</span></td>
                      <td className="acoes-celula">
                        <AcoesDaLinha nome={p.nome} onEditar={() => abrirEditar(p)} onExcluir={() => confirmarDelete(p.id)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Cards — mobile */}
            <div className="prod-cards-mobile">
              {listaPaginada.map(p => (
                <div key={p.id} className="prod-card-mobile">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <input type="checkbox" className="prod-checkbox" checked={selecionados.has(p.id)} onChange={() => toggleSelecionado(p.id)} style={{ marginTop: 3 }} />
                      {mostrarFotos && <MiniaturaProduto miniUrl={p.fotoMiniaturaUrl} fotoUrl={p.fotoUrl} nome={p.nome} tamanho={52} ampliavel />}
                      <div>
                        <div className="prod-nome">{p.nome}{temOrdemServico && p.nomeMarca ? ` — ${p.nomeMarca}` : ''}</div>
                        {p.codigoBarras && <div className="prod-cod">{p.codigoBarras}</div>}
                        <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 2 }}>{p.nomeFornecedor || 'Sem fornecedor'}</div>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                    <span className="badge badge-accent">{cats.find(c => c.nome === p.categoria)?.nome ?? p.categoria}</span>
                    <span className={`badge ${p.ativo ? 'badge-green' : 'badge-red'}`}>{p.ativo ? 'Ativo' : 'Inativo'}</span>
                    {lucro(p) && <span className="badge badge-green">+{lucro(p)}%</span>}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 13 }}>
                    <span style={{ color: 'var(--text-3)' }}>Custo: <strong style={{ color: 'var(--text-2)' }}>{fmt(p.precoCusto)}</strong></span>
                    <span style={{ color: 'var(--text-3)' }}>Venda: <strong style={{ color: 'var(--text-1)', fontWeight: 600 }}>{fmt(p.precoVenda)}</strong></span>
                  </div>
                  <div style={{ marginTop: 8 }}>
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
                      <span className={p.estoque <= p.estoqueMinimo ? 'estoque-baixo' : 'estoque-ok'} style={{ fontSize: 12 }}>
                        Estoque: {fmtEstoque(p)} <span style={{ color: 'var(--text-3)' }}>(mín. {fmtEstoque({ ...p, estoque: p.estoqueMinimo })})</span>
                      </span>
                    )}
                  </div>
                  <AcoesDaLinha variante="cartao" nome={p.nome} onEditar={() => abrirEditar(p)} onExcluir={() => confirmarDelete(p.id)} />
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Paginação */}
      {lista.length > 0 && (
        <Paginacao
          paginaAtual={paginaSegura}
          totalItens={lista.length}
          porPagina={porPagina}
          onMudarPagina={setPaginaAtual}
          onMudarPorPagina={setPorPagina}
          opcoesPorPagina={[5, 10, 20, 50]}
        />
      )}

      {/* Modal ativar/inativar em lote */}
      {confirmStatusLote !== null && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setConfirmStatusLote(null)}>
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>{confirmStatusLote ? 'Ativar produtos' : 'Inativar produtos'}</h2>
              <button className="btn-ghost" onClick={() => setConfirmStatusLote(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Isso vai {confirmStatusLote ? 'ativar' : 'inativar'}{' '}
                <strong style={{ color: 'var(--text-1)' }}>{selecionados.size} produto(s)</strong> selecionado(s).
                {!confirmStatusLote && ' Produtos inativos somem das telas de venda, mas continuam no histórico e podem ser reativados a qualquer momento.'}
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setConfirmStatusLote(null)}>Cancelar</button>
              <button className="btn-primary" onClick={() => aplicarStatusLote(confirmStatusLote)} disabled={aplicandoStatusLote}>
                {aplicandoStatusLote ? 'Aplicando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal novo/editar */}
      {modal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(null)}>
          <div className="modal" style={{ maxWidth: 800 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>
                {modal === 'novo' ? 'Novo produto' : 'Editar produto'}
              </h2>
              <button className="btn-ghost" onClick={() => setModal(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                {fotosProdutoDisponivel && (
                  <div className="form-group" style={{ gridColumn: '1/-1' }}>
                    <label className="form-label">Foto do produto</label>
                    <FotoDoProduto nome={form.nome} fotoAtualUrl={modal === 'editar' ? (form as any).fotoUrl : null} alteracao={alteracaoFoto} aoAlterar={setAlteracaoFoto} />
                  </div>
                )}
                <div className="form-group" style={{ gridColumn: '1/-1' }}>
                  <label className="form-label">Nome *</label>
                  <input value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} placeholder="Ex: Camiseta Básica" />
                </div>
                <div className="form-group">
                  <label className="form-label">Categoria</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <select style={{ flex: 1 }} value={form.categoria} onChange={e => {
                        const nomeCat = e.target.value;
                        const cat = cats.find(c => c.nome === nomeCat);
                        setForm(f => ({ ...f, categoria: nomeCat }));
                        setTipoTamanho(cat?.tipoTamanho ?? 'letra');
                      }}>
                      {cats.map(c => <option key={c.id} value={c.nome}>{c.nome}</option>)}
                    </select>
                    <button type="button" className="btn-secondary" title="Nova categoria"
                      style={{ padding: '0 12px' }}
                      onClick={() => { setEditCatId(null); setCatForm({ nome: '', modo: 'tamanho_cor', tipoTamanho: 'letra', tamanhosPersonalizados: '' }); setModalCat(true); }}>
                      <Plus size={15} />
                    </button>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Código de barras</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input value={form.codigoBarras} style={{ flex: 1, minWidth: 0 }}
                      onChange={e => setForm(f => ({ ...f, codigoBarras: e.target.value }))} placeholder="Opcional" />
                    {/* A explicação aparece ao passar o mouse; fica no <span> porque botão desabilitado não mostra dica */}
                    <span title={dicaDoBotaoGerar(!!form.codigoBarras)} style={{ display: 'flex' }}>
                      <button type="button" className="btn-secondary" style={{ padding: '0 12px', display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}
                        disabled={gerandoCodigo || !!form.codigoBarras}
                        onClick={gerarCodigoProduto}>
                        <Barcode size={15} /> Gerar
                      </button>
                    </span>
                  </div>
                  {/* No celular não existe "passar o mouse": a explicação continua escrita; no computador ela vira dica do botão */}
                  <p className="dica-gerar-codigo" style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                    {TEXTO_GERAR_CODIGO}
                  </p>
                </div>
                {temOrdemServico && (
                  <div className="form-group">
                    <label className="form-label">Marca</label>
                    <select value={form.marcaId ?? ''} onChange={e => setForm(f => ({ ...f, marcaId: e.target.value || null }))}>
                      <option value="">Sem marca</option>
                      {marcas.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
                    </select>
                  </div>
                )}
                <div className="form-group">
                  <label className="form-label">Fornecedor <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(opcional)</span></label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <select style={{ flex: 1 }} value={form.fornecedorId ?? ''} onChange={e => setForm(f => ({ ...f, fornecedorId: e.target.value || null }))}>
                      <option value="">Sem fornecedor</option>
                      {fornecedores.filter(fr => fr.ativo).map(fr => <option key={fr.id} value={fr.id}>{fr.nome}</option>)}
                    </select>
                    <button type="button" className="btn-secondary" onClick={() => navigate('/fornecedores')}>Gerenciar</button>
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Tipo de venda</label>
                  <select value={form.tipoVenda ?? 'unidade'} onChange={e => {
                      const tv = e.target.value;
                      setForm(f => ({ ...f, tipoVenda: tv, unidadeMedida: tv === 'unidade' || tv === 'kit' ? 'un' : tv === 'par' ? 'par' : (f.unidadeMedida === 'un' || f.unidadeMedida === 'par' ? 'kg' : f.unidadeMedida) }));
                    }}>
                    <option value="unidade">Por unidade</option>
                    <option value="par">Por par (brincos, meias...)</option>
                    <option value="fracionado">Fracionado (peso/volume)</option>
                    <option value="kit">Kit promocional (vários produtos)</option>
                  </select>
                </div>
                {form.tipoVenda === 'fracionado' && (
                  <div className="form-group">
                    <label className="form-label">Unidade de medida</label>
                    <select value={form.unidadeMedida ?? 'kg'} onChange={e => setForm(f => ({ ...f, unidadeMedida: e.target.value }))}>
                      <option value="kg">Quilograma (kg)</option>
                      <option value="g">Grama (g)</option>
                      <option value="L">Litro (L)</option>
                      <option value="ml">Mililitro (ml)</option>
                      <option value="m">Metro (m)</option>
                    </select>
                  </div>
                )}
                {!ehKit && (
                <div className="form-group">
                  <label className="form-label">
                    Preço de custo (R$){form.tipoVenda === 'fracionado' ? ` por ${form.unidadeMedida}` : ''}
                  </label>
                  <InputMoeda value={form.precoCusto} placeholder="0,00"
                    onChange={v => setForm(f => ({ ...f, precoCusto: v }))} />
                </div>
                )}
                <div className="form-group">
                  <label className="form-label">
                    Preço de venda (R$){form.tipoVenda === 'fracionado' ? ` por ${form.unidadeMedida}` : ''}
                  </label>
                  <InputMoeda value={form.precoVenda} placeholder="0,00"
                    onChange={v => setForm(f => ({ ...f, precoVenda: v }))} />
                  {ehKit && kitItens.length > 0 && (
                    <p style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 4 }}>
                      Soma dos itens separados: <strong>{fmt(somaItensKit)}</strong>
                      {descontoKit && (
                        descontoKit.valor > 0
                          ? ` — desconto de ${fmt(descontoKit.valor)} (${descontoKit.percentual}%)`
                          : descontoKit.valor < 0 ? ' — o kit está mais caro que os itens separados' : ' — sem desconto'
                      )}
                    </p>
                  )}
                </div>

                {/* Itens do kit */}
                {ehKit && (
                  <KitItensEditor itens={kitItens} onChange={setKitItens} candidatos={candidatosKit}
                    nomeDe={id => produtoPorId(id)?.nome} estoqueVirtual={estoqueVirtualKit} />
                )}

                {/* Estoque — desabilitado se tem variações; o kit não tem estoque próprio */}
                {!ehKit && (<>
                <div className="form-group">
                  <label className="form-label">
                    Estoque atual{form.tipoVenda === 'fracionado' ? ` (${form.unidadeMedida})` : ''}
                  </label>
                  <input type="number" min={0} step={form.tipoVenda === 'fracionado' ? 0.001 : 1}
                    value={temVarsNoModal ? estoqueVariacoes : (form.estoque === 0 ? '' : form.estoque)}
                    disabled={temVarsNoModal}
                    onChange={e => setForm(f => ({ ...f, estoque: e.target.value === '' ? 0 : +e.target.value }))}
                    style={temVarsNoModal ? { opacity: 0.5, cursor: 'not-allowed' } : {}} />
                  {temVarsNoModal && <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>Calculado pela grade</p>}
                </div>
                <div className="form-group">
                  <label className="form-label">
                    Estoque mínimo (alerta){form.tipoVenda === 'fracionado' ? ` (${form.unidadeMedida})` : ''}
                  </label>
                  <input type="number" min={0} step={form.tipoVenda === 'fracionado' ? 0.001 : 1}
                    value={temVarsNoModal ? estoqueMinVariacoes : (form.estoqueMinimo === 0 ? '' : form.estoqueMinimo)}
                    disabled={temVarsNoModal}
                    onChange={e => setForm(f => ({ ...f, estoqueMinimo: e.target.value === '' ? 0 : +e.target.value }))}
                    style={temVarsNoModal ? { opacity: 0.5, cursor: 'not-allowed' } : {}} />
                  {temVarsNoModal && <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>Calculado pela grade</p>}
                </div>
                </>)}

                <div className="form-group" style={{ gridColumn: '1/-1' }}>
                  <label className="form-label">Descrição</label>
                  <textarea rows={2} value={form.descricao}
                    onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))}
                    placeholder="Detalhes do produto (opcional)" />
                </div>
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select value={form.ativo ? 'true' : 'false'}
                    onChange={e => setForm(f => ({ ...f, ativo: e.target.value === 'true' }))}>
                    <option value="true">Ativo</option>
                    <option value="false">Inativo</option>
                  </select>
                </div>

                {/* Variações */}
                {!catSemGrade && !ehKit && (
                  <div className="variacoes-secao" style={{ gridColumn: '1/-1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                      <label className="form-label" style={{ margin: 0 }}>
                        Variações ({[catUsaTamanho && 'Tamanho', catUsaCor && 'Cor'].filter(Boolean).join(' / ')})
                      </label>
                      <button className="btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }}
                        onClick={() => setVariacoes(prev => [...prev, { tamanho: '', cor: '', codigoBarras: '', estoque: 0, estoqueMinimo: 1 }])}>
                        + Adicionar
                      </button>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer', marginBottom: 10 }}>
                      <input type="checkbox" checked={usarCodigoPorVariacao} style={{ width: 16, height: 16, margin: 0 }}
                        onChange={e => setUsarCodigoPorVariacao(e.target.checked)} />
                      <span>Cada variação tem código de barras próprio</span>
                    </label>
                    {variacoes.length === 0 ? (
                      <p style={{ fontSize: 12, color: 'var(--text-3)', textAlign: 'center', padding: '12px 0' }}>
                        Nenhuma variação cadastrada. Clique em "+ Adicionar".
                      </p>
                    ) : (
                      <div className="variacoes-scroll-wrap" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div className="variacao-header-row" style={{ display: 'grid', gridTemplateColumns: `${[catUsaTamanho && '110px', catUsaCor && '110px', usarCodigoPorVariacao && '220px'].filter(Boolean).join(' ')} 60px 55px 28px`, gap: 6 }}>                        
                          {[catUsaTamanho && 'Tamanho', catUsaCor && 'Cor', usarCodigoPorVariacao && 'Cód. barras', 'Estoque', 'Mín.', ''].filter(h => h !== false).map((h, i) => (
                            <div key={i} style={{ fontSize: 11, color: 'var(--text-3)', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '.05em' }}>{h}</div>
                          ))}
                        </div>
                        {variacoes.map((v, i) => (
                          <div key={i} className="variacao-row" style={{ display: 'grid', gridTemplateColumns: `${[catUsaTamanho && '110px', catUsaCor && '110px', usarCodigoPorVariacao && '220px'].filter(Boolean).join(' ')} 60px 55px 28px`, gap: 6, alignItems: 'center' }}>                            {catUsaTamanho && (
                              <select value={v.tamanho ?? ''} onChange={e => setVariacoes(prev => prev.map((x, j) => j === i ? { ...x, tamanho: e.target.value } : x))}>
                                <option value="">—</option>
                                {tamanhosDisponiveis.map(op => (
                                  <option key={op} value={op}>{op}</option>
                                ))}
                              </select>
                            )}
                            {catUsaCor && (
                              <input value={v.cor ?? ''} placeholder="Cor"
                                onChange={e => setVariacoes(prev => prev.map((x, j) => j === i ? { ...x, cor: e.target.value } : x))} />
                            )}
                            {usarCodigoPorVariacao && (
                              <input value={v.codigoBarras ?? ''} placeholder="Cód. barras"
                                onChange={e => setVariacoes(prev => prev.map((x, j) => j === i ? { ...x, codigoBarras: e.target.value } : x))} />
                            )}
                            <input type="number" min={0} placeholder="Estoque" value={v.estoque === 0 ? '' : v.estoque}
                              onChange={e => setVariacoes(prev => prev.map((x, j) => j === i ? { ...x, estoque: e.target.value === '' ? 0 : +e.target.value } : x))} />
                            <input type="number" min={0} placeholder="Mín." value={v.estoqueMinimo === 0 ? '' : v.estoqueMinimo}
                              onChange={e => setVariacoes(prev => prev.map((x, j) => j === i ? { ...x, estoqueMinimo: +e.target.value } : x))} />
                            <button className="btn-ghost" style={{ color: 'var(--red)', padding: '4px' }}
                              onClick={() => setVariacoes(prev => prev.filter((_, j) => j !== i))}>✕</button>
                          </div>
                        ))}
                      </div>
                    )}
                    {variacoes.length > 0 && (
                      <div style={{ marginTop: 10 }}>
                        <button type="button" className="btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', fontSize: 13 }}
                          disabled={gerandoCodigo} onClick={gerarCodigosVariacoes}>
                          <Barcode size={15} /> Gerar códigos de barras das variações
                        </button>
                        <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                          Preenche só as variações sem código, com códigos internos da loja.
                        </p>
                      </div>
                    )}
                    {usarCodigoPorVariacao && (
                      <p className="variacoes-dica-scroll">→ arraste para o lado para ver mais</p>
                    )}
                  </div>
                )}

                {form.precoCusto > 0 && form.precoVenda > 0 && (
                  <div className="margem-preview">
                    Margem: <strong style={{ color: 'var(--green)' }}>
                      {((form.precoVenda - form.precoCusto) / form.precoCusto * 100).toFixed(1)}%
                    </strong>
                    &nbsp;· Lucro: <strong style={{ color: 'var(--green)' }}>
                      {fmt(form.precoVenda - form.precoCusto)}
                    </strong>
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModal(null)}>Cancelar</button>
              <button className="btn-primary" onClick={salvar}>
                {modal === 'novo' ? 'Cadastrar' : 'Salvar alterações'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal nova categoria */}
      {modalCat && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalCat(false)}>
          <div className="modal" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>{editCatId ? 'Editar categoria' : 'Nova categoria'}</h2>
              <button className="btn-ghost" onClick={() => setModalCat(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="form-group">
                  <label className="form-label">Nome da categoria *</label>
                  <input value={catForm.nome} autoFocus
                    onChange={e => setCatForm(f => ({ ...f, nome: e.target.value }))}
                    placeholder="Ex: Camiseta, Anel, Tênis..." />
                </div>

                <div className="form-group">
                  <label className="form-label">Tipo de grade</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {[
                      { v: 'tamanho_cor', t: 'Tamanho + Cor', d: 'Ex: Camiseta M Preta' },
                      { v: 'so_tamanho', t: 'Só Tamanho', d: 'Ex: Calça 40' },
                      { v: 'so_cor', t: 'Só Cor', d: 'Ex: Bolsa Vermelha' },
                      { v: 'sem_grade', t: 'Sem grade', d: 'Produto único, sem variação' },
                    ].map(op => (
                      <button type="button" key={op.v}
                        onClick={() => setCatForm(f => ({ ...f, modo: op.v }))}
                        style={{
                          textAlign: 'left', padding: '10px 12px', borderRadius: 8, cursor: 'pointer',
                          border: `1px solid ${catForm.modo === op.v ? 'var(--accent, #c38228)' : 'var(--border)'}`,
                          background: catForm.modo === op.v ? 'rgba(195,130,40,0.08)' : 'transparent',
                        }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-1)' }}>{op.t}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{op.d}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {(catForm.modo === 'tamanho_cor' || catForm.modo === 'so_tamanho') && (
                  <div className="form-group">
                    <label className="form-label">Tipo de tamanho</label>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {[
                        { v: 'letra', t: 'Letra (PP-XG)' },
                        { v: 'numero', t: 'Número (33-46)' },
                        { v: 'personalizado', t: 'Personalizado' },
                      ].map(op => (
                        <button type="button" key={op.v}
                          onClick={() => setCatForm(f => ({ ...f, tipoTamanho: op.v }))}
                          style={{
                            padding: '8px 14px', borderRadius: 8, cursor: 'pointer', fontSize: 13,
                            border: `1px solid ${catForm.tipoTamanho === op.v ? 'var(--accent, #c38228)' : 'var(--border)'}`,
                            background: catForm.tipoTamanho === op.v ? 'rgba(195,130,40,0.08)' : 'transparent',
                            color: 'var(--text-1)',
                          }}>
                          {op.t}
                        </button>
                      ))}
                    </div>
                    {catForm.tipoTamanho === 'personalizado' && (
                      <input style={{ marginTop: 8 }} value={catForm.tamanhosPersonalizados}
                        onChange={e => setCatForm(f => ({ ...f, tamanhosPersonalizados: e.target.value }))}
                        placeholder="Separe por vírgula: Único, Bebê, Infantil" />
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalCat(false)}>Cancelar</button>
              <button className="btn-primary" onClick={salvarCategoria} disabled={savingCat}>
                {savingCat ? 'Salvando...' : editCatId ? 'Salvar categoria' : 'Criar categoria'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal gerenciar categorias */}
      {modalGerenciar && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalGerenciar(false)}>
          <div className="modal" style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Gerenciar categorias</h2>
              <button className="btn-ghost" onClick={() => setModalGerenciar(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <button className="btn-secondary" style={{ width: '100%', marginBottom: 14 }}
                onClick={() => { setEditCatId(null); setCatForm({ nome: '', modo: 'tamanho_cor', tipoTamanho: 'letra', tamanhosPersonalizados: '' }); setModalGerenciar(false); setModalCat(true); }}>
                <Plus size={14} style={{ verticalAlign: -2 }} /> Nova categoria
              </button>
              {cats.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-3)', textAlign: 'center', padding: '12px 0' }}>
                  Nenhuma categoria cadastrada.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {cats.map(c => {
                    const grade = (!c.usaTamanho && !c.usaCor) ? 'Sem grade'
                      : c.usaCor ? `Tamanho (${c.tipoTamanho}) + Cor`
                      : `Só tamanho (${c.tipoTamanho})`;
                    return (
                      <div key={c.id} style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 8,
                      }}>
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-1)' }}>{c.nome}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{grade}</div>
                        </div>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button className="btn-ghost" title="Editar" onClick={() => abrirEditarCategoria(c)}><Edit2 size={14} /></button>
                          <button className="btn-ghost" title="Excluir" style={{ color: 'var(--red)' }} onClick={() => pedirExcluirCategoria(c)}><Trash2 size={14} /></button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalGerenciar(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal gerenciar marcas */}
      {modalMarcas && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModalMarcas(false)}>
          <div className="modal" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600 }}>Gerenciar marcas</h2>
              <button className="btn-ghost" onClick={() => setModalMarcas(false)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                <input placeholder="Nova marca (ex: NeuPar, Bosch...)" value={novaMarcaNome}
                  onChange={e => setNovaMarcaNome(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') criarMarca(); }}
                  style={{ flex: 1 }} />
                <button className="btn-primary" onClick={criarMarca}><Plus size={14} /></button>
              </div>

              {marcas.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-3)', textAlign: 'center', padding: '12px 0' }}>
                  Nenhuma marca cadastrada.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {marcas.map(m => (
                    <div key={m.id} style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '8px 12px', border: '1px solid var(--border)', borderRadius: 8, gap: 8,
                    }}>
                      {editandoMarcaId === m.id ? (
                        <>
                          <input value={editMarcaNome} autoFocus
                            onChange={e => setEditMarcaNome(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') salvarEdicaoMarca(m.id); }}
                            style={{ flex: 1 }} />
                          <button className="btn-primary" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => salvarEdicaoMarca(m.id)}>Salvar</button>
                          <button className="btn-ghost" onClick={() => setEditandoMarcaId(null)}><X size={14} /></button>
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize: 14, fontWeight: 500 }}>{m.nome}</span>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button className="btn-ghost" title="Editar" onClick={() => iniciarEdicaoMarca(m)}><Edit2 size={14} /></button>
                            <button className="btn-ghost" title="Excluir" style={{ color: 'var(--red)' }} onClick={() => setConfirmExcluirMarca(m)}><Trash2 size={14} /></button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModalMarcas(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmar exclusão de marca */}
      {confirmExcluirMarca && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setConfirmExcluirMarca(null)}>
          <div className="modal" style={{ maxWidth: 380 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Excluir marca</h2>
              <button className="btn-ghost" onClick={() => setConfirmExcluirMarca(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Tem certeza que deseja excluir a marca <strong style={{ color: 'var(--text-1)' }}>{confirmExcluirMarca.nome}</strong>?
              </p>
              <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 8 }}>
                Só é possível excluir marcas que não tenham produtos vinculados.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setConfirmExcluirMarca(null)}>Cancelar</button>
              <button className="btn-danger" onClick={excluirMarca}>Excluir</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal confirmar exclusão de categoria */}
      {catParaExcluir && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setCatParaExcluir(null)}>
          <div className="modal" style={{ maxWidth: 400 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Excluir categoria</h2>
              <button className="btn-ghost" onClick={() => setCatParaExcluir(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Tem certeza que deseja excluir a categoria <strong style={{ color: 'var(--text-1)' }}>{catParaExcluir.nome}</strong>?
              </p>
              <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 8 }}>
                Só é possível excluir categorias que não tenham produtos cadastrados.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setCatParaExcluir(null)}>Cancelar</button>
              <button className="btn-danger" onClick={confirmarExcluirCategoria}>Excluir</button>
            </div>
          </div>
        </div>
      )}

      {vendasDoProduto && (
        <VendasDoProdutoModal
          produtoId={vendasDoProduto.id}
          produtoNome={vendasDoProduto.nome}
          onFechar={() => setVendasDoProduto(null)}
          onResolvido={() => recarregar(true)}
          onExcluirProduto={() => deleteProduto(vendasDoProduto.id)}
        />
      )}

      {/* Confirm delete */}
      {confirmDel && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setDel(null)}>
          <div className="modal" style={{ maxWidth: 380 }}>
            <div className="modal-header">
              <h2 style={{ fontSize: 16, fontWeight: 600, color: 'var(--red)' }}>Excluir produto</h2>
              <button className="btn-ghost" onClick={() => setDel(null)}><X size={16} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-2)', lineHeight: 1.7 }}>
                Tem certeza que deseja excluir <strong style={{ color: 'var(--text-1)' }}>
                  {produtos.find(p => p.id === confirmDel)?.nome}
                </strong>?
              </p>
              <p style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 8 }}>
                Isso vai remover também o <strong>estoque</strong> e as <strong>movimentações</strong> do produto. Se ele tiver vendas, você escolhe o que fazer com cada uma (excluir a venda ou cancelar só o item) antes de excluir.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setDel(null)}>Cancelar</button>
              <button className="btn-danger" onClick={executarDelete}>Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}