import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { api } from '../services/api';
import { Produto, Cliente, Fornecedor, Venda, MovimentoEstoque } from '../types';

interface AppCtx {
  produtos:    Produto[];
  clientes:    Cliente[];
  fornecedores: Fornecedor[];
  vendas:     Venda[];
  movimentos: MovimentoEstoque[];
  loading:    boolean;
  erro:       string | null;
  trocas:     any[];
  fase:       string;
  nomeLoja:   string;
  fotosProdutoDisponivel: boolean;                 // a API tem armazenamento de fotos configurado
  exibirFotoNoCaixa: boolean;                      // opção da loja: mostrar a foto na busca e no carrinho do caixa
  setExibirFotoNoCaixa: (v: boolean) => void;
  

  // Módulos ativos da loja (ex: ['produtos', 'servicos'])
  modulosAtivos: string[];
  tipoPlano:     string;
  temProdutos:   boolean;
  temServicos:   boolean;
  soServicos:    boolean;
  soFinanceiro: boolean;
  temFinanceiro: boolean;
  temTurmas: boolean;
  temCorretora: boolean;
  temNf: boolean;
  temChacaraReservas: boolean;
  temEtiquetas: boolean;
  temCupomNaoFiscal: boolean;
  temFuncionarios: boolean;
  temOrdemServico: boolean;

  addProduto:    (p: Omit<Produto, 'id' | 'criadoEm'>) => Promise<void>;
  updateProduto: (id: string, p: Partial<Produto>)       => Promise<void>;
  deleteProduto: (id: string)                            => Promise<void>;

  addCliente:    (c: Omit<Cliente, 'id' | 'criadoEm'>) => Promise<void>;
  updateCliente: (id: string, c: Partial<Cliente>)       => Promise<void>;
  deleteCliente: (id: string)                            => Promise<void>;

  addFornecedor:    (f: Omit<Fornecedor, 'id' | 'criadoEm' | 'qtdProdutos'>) => Promise<void>;
  updateFornecedor: (id: string, f: Partial<Fornecedor>)                     => Promise<void>;
  deleteFornecedor: (id: string)                                             => Promise<void>;

  registrarVenda: (v: Omit<Venda, 'id' | 'criadaEm'>) => Promise<Venda>;

  ajustarEstoque: (
    produtoId: string,
    quantidade: number,
    tipo: 'entrada' | 'saida' | 'ajuste',
    obs?: string
  ) => Promise<void>;

  recarregar: (silencioso?: boolean) => Promise<void>;
}

const Ctx = createContext<AppCtx | null>(null);

export function mapProduto(p: any): Produto {
  return {
    id: p.id, nome: p.nome, descricao: p.descricao,
    categoria: p.categoria, precoCusto: p.precoCusto,
    precoVenda: p.precoVenda, estoque: p.estoque,
    estoqueMinimo: p.estoqueMinimo, codigoBarras: p.codigoBarras,
    ativo: p.ativo, criadoEm: p.criadoEm,
    tipoVenda: p.tipoVenda, unidadeMedida: p.unidadeMedida,
    variacoes: p.variacoes ?? [],
    marcaId: p.marcaId,
    nomeMarca: p.nomeMarca,
    fornecedorId: p.fornecedorId,
    nomeFornecedor: p.nomeFornecedor,
    fotoUrl: p.fotoUrl ?? null,
    fotoMiniaturaUrl: p.fotoMiniaturaUrl ?? null,
  } as any;
}

function mapFornecedor(f: any): Fornecedor {
  return {
    id: f.id, nome: f.nome, cnpjCpf: f.cnpjCpf,
    telefone: f.telefone, email: f.email, endereco: f.endereco,
    observacoes: f.observacoes, ativo: f.ativo, criadoEm: f.criadoEm,
    qtdProdutos: f.qtdProdutos ?? 0,
    cep: f.cep, rua: f.rua, numero: f.numero, bairro: f.bairro, cidade: f.cidade, uf: f.uf,
  };
}

function mapCliente(c: any): Cliente {
  return {
    id: c.id, nome: c.nome, telefone: c.telefone,
    cpf: c.cpf, email: c.email, endereco: c.endereco,
    observacoes: c.observacoes, criadoEm: c.criadoEm,
    dataNascimento: c.dataNascimento,
    creditoLoja: c.creditoLoja,
    saldoCarteira: c.saldoCarteira ?? 0,
    limiteCarteira: c.limiteCarteira ?? null,
  };
}

function mapVenda(v: any): Venda {
  return {
    id: v.id, clienteId: v.clienteId, nomeCliente: v.nomeCliente,
    total: v.total, desconto: v.desconto, totalFinal: v.totalFinal,
    formaPagamento: v.formaPagamento,
    formasPagamento: v.formasPagamento,
    parcelas: v.parcelas,
    troco: v.troco, criadaEm: v.criadaEm,
    origemNome: v.origemNome,
    nomeFuncionario: v.nomeFuncionario,
    valorCarteira: v.valorCarteira ?? null,
    itens: (v.itens ?? []).map((i: any) => ({
      id: i.id,
      produtoId: i.produtoId ?? null,
      servicoId: i.servicoId ?? null,
      nomeProduto: i.nomeProduto,
      quantidade: i.quantidade, precoUnitario: i.precoUnitario,
      subtotal: i.subtotal,
      bonificacao: i.bonificacao === true,
      cancelado: i.cancelado === true,
      canceladoEm: i.canceladoEm ?? null,
      canceladoPorNome: i.canceladoPorNome ?? null,
      codigoBarras: i.codigoBarras ?? null,
    })),
  };
}

function mapMovimento(m: any): MovimentoEstoque {
  return {
    id: m.id, produtoId: m.produtoId, nomeProduto: m.nomeProduto,
    tipo: m.tipo, quantidade: m.quantidade,
    observacao: m.observacao, criadoEm: m.criadoEm,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [produtos,   setProdutos]   = useState<Produto[]>([]);
  const [clientes,   setClientes]   = useState<Cliente[]>([]);
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [vendas,     setVendas]     = useState<Venda[]>([]);
  const [movimentos, setMovimentos] = useState<MovimentoEstoque[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [erro,       setErro]       = useState<string | null>(null);
  const [trocas,     setTrocas]     = useState<any[]>([]);
  const [modulosAtivos, setModulosAtivos] = useState<string[]>([]);
  const [tipoPlano, setTipoPlano] = useState<string>('loja');
  const [fase, setFase] = useState<string>('ativo');
  const [nomeLoja, setNomeLoja] = useState<string>('');
  const [fotosProdutoDisponivel, setFotosProdutoDisponivel] = useState(false);
  const [exibirFotoNoCaixa, setExibirFotoNoCaixa] = useState(true);

  // Mesma lógica usada na Sidebar
  const temServicos = modulosAtivos.includes('servicos');
  const soServicos  = tipoPlano === 'servicos';
  const soFinanceiro = tipoPlano === 'financeiro';
  const temFinanceiro = modulosAtivos.includes('financeiro') || soFinanceiro;
  const temTurmas = modulosAtivos.includes('turmas');
  const temCorretora = modulosAtivos.includes('corretora');
  const temProdutos = tipoPlano === 'loja' || tipoPlano === 'loja_modulos';
  const temNf = modulosAtivos.includes('nf') && temProdutos;
  const temChacaraReservas = modulosAtivos.includes('chacara_reservas');
  const temEtiquetas = modulosAtivos.includes('etiquetas') && temProdutos;
  const temCupomNaoFiscal = modulosAtivos.includes('cupom_nao_fiscal');
  const temFuncionarios = modulosAtivos.includes('funcionarios') && tipoPlano !== 'chacara';
  const temOrdemServico = modulosAtivos.includes('ordem_servico');

  async function recarregar(silencioso = false) {
    if (!silencioso) setLoading(true);
    setErro(null);

    // Limpa localStorage para garantir que usa só a API
    localStorage.removeItem('loja:produtos');
    localStorage.removeItem('loja:clientes');
    localStorage.removeItem('loja:vendas');
    localStorage.removeItem('loja:movimentos');

    try {
      const [prods, clis, forns, vends, movs, trcs] = await Promise.all([
        api.get<any[]>('/api/produtos'),
        api.get<any[]>('/api/clientes'),
        api.get<any[]>('/api/fornecedores'),
        api.get<any[]>('/api/vendas'),
        api.get<any[]>('/api/estoque/movimentos'),
        api.get<any[]>('/api/trocas'),
      ]);
      setProdutos(prods.map(mapProduto));
      setClientes(clis.map(mapCliente));
      setFornecedores(forns.map(mapFornecedor));
      setVendas(vends.map(mapVenda));
      setMovimentos(movs.map(mapMovimento));
      setTrocas(trcs);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      if (!silencioso) setLoading(false);
    }

    // Módulos ativos / plano — busca separada pra não travar o resto se falhar
    try {
      const situacao = await api.get<any>('/api/loja/situacao');
      setModulosAtivos(situacao.modulosAtivos ?? []);
      setTipoPlano(situacao.tipoPlano ?? 'loja');
      setFase(situacao.fase ?? 'ativo');
      setNomeLoja(situacao.nomeLoja ?? '');
      setFotosProdutoDisponivel(situacao.fotosProdutoDisponivel === true);
      setExibirFotoNoCaixa(situacao.exibirFotoNoCaixa !== false);
    } catch {
      setModulosAtivos([]);
      setTipoPlano('loja');
      setFase('ativo');
      setNomeLoja('');
      setFotosProdutoDisponivel(false);
    }
  }

  useEffect(() => { recarregar(); }, []);

  async function addProduto(p: Omit<Produto, 'id' | 'criadoEm'>) {
    const novo = await api.post<any>('/api/produtos', p);
    setProdutos(prev => [...prev, mapProduto(novo)]);
  }

  async function updateProduto(id: string, p: Partial<Produto>) {
    const atual = produtos.find(x => x.id === id)!;
    const atualizado = await api.put<any>(`/api/produtos/${id}`, { ...atual, ...p });
    setProdutos(prev => prev.map(x => x.id === id ? mapProduto(atualizado) : x));
  }

  async function deleteProduto(id: string) {
    await api.delete(`/api/produtos/${id}`);
    setProdutos(prev => prev.filter(x => x.id !== id));
  }

  async function addCliente(c: Omit<Cliente, 'id' | 'criadoEm'>) {
    const novo = await api.post<any>('/api/clientes', c);
    setClientes(prev => [...prev, mapCliente(novo)]);
  }

  async function updateCliente(id: string, c: Partial<Cliente>) {
    const atual = clientes.find(x => x.id === id)!;
    const atualizado = await api.put<any>(`/api/clientes/${id}`, { ...atual, ...c });
    setClientes(prev => prev.map(x => x.id === id ? mapCliente(atualizado) : x));
  }

  async function deleteCliente(id: string) {
    await api.delete(`/api/clientes/${id}`);
    setClientes(prev => prev.filter(x => x.id !== id));
  }

  async function addFornecedor(f: Omit<Fornecedor, 'id' | 'criadoEm' | 'qtdProdutos'>) {
    const novo = await api.post<any>('/api/fornecedores', f);
    setFornecedores(prev => [...prev, mapFornecedor(novo)]);
  }

  async function updateFornecedor(id: string, f: Partial<Fornecedor>) {
    const atual = fornecedores.find(x => x.id === id)!;
    const atualizado = await api.put<any>(`/api/fornecedores/${id}`, { ...atual, ...f });
    setFornecedores(prev => prev.map(x => x.id === id ? mapFornecedor(atualizado) : x));
  }

  async function deleteFornecedor(id: string) {
    // Fornecedor em uso é desativado em vez de excluído — recarrega a lista
    // pra refletir o resultado real, em vez de assumir que foi removido.
    await api.delete(`/api/fornecedores/${id}`);
    const lista = await api.get<any[]>('/api/fornecedores');
    setFornecedores(lista.map(mapFornecedor));
  }

  async function registrarVenda(v: Omit<Venda, 'id' | 'criadaEm'>) {
    const payload = {
      itens: v.itens.map(i => ({
        produtoId: (i as any).servicoId ? null : (i.produtoId ?? null),
        servicoId: (i as any).servicoId ?? null,
        agendamentoId: (i as any).agendamentoId ?? null,
        assinaturaId: (i as any).assinaturaId ?? null,
        quantidade: i.quantidade,
        precoUnitario: i.precoUnitario,
        variacaoId: (i as any).variacaoId ?? null,
        ...(i.bonificacao ? { bonificacao: true } : {}),   // brinde: o servidor zera o preço e registra no cliente (só admin)
      })),
      clienteId:       v.clienteId ?? null,
      desconto:        v.desconto,
      formaPagamento:  v.formaPagamento,
      formasPagamento: (v as any).formasPagamento ?? null,
      creditoUsado:    (v as any).creditoUsado ?? null,
      troco:           v.troco ?? null,
      dataVenda:       (v as any).dataVenda ?? null,
      origemVendaId:   (v as any).origemVendaId ?? null,
      funcionarioId:   (v as any).funcionarioId ?? null,
    };

    const nova = await api.post<any>('/api/vendas', payload);
    const vendaMapeada = mapVenda(nova);
    setVendas(prev => [vendaMapeada, ...prev]);

    // Atualiza estoque local (só itens de produto baixam estoque)
    nova.itens.forEach((item: any) => {
      if (!item.produtoId) return;
      setProdutos(prev => prev.map(p =>
        p.id === item.produtoId
          ? { ...p, estoque: Math.max(0, p.estoque - item.quantidade) }
          : p
      ));
    });

    const novosMovs = nova.itens
      .filter((item: any) => !!item.produtoId)
      .map((item: any) => mapMovimento({
        id: crypto.randomUUID(),
        produtoId: item.produtoId,
        nomeProduto: item.nomeProduto,
        tipo: 'saida',
        quantidade: item.quantidade,
        observacao: `Venda #${nova.id.slice(-8)}`,
        criadoEm: nova.criadaEm,
      }));
    setMovimentos(prev => [...novosMovs, ...prev]);

    return vendaMapeada;
  }

  async function ajustarEstoque(
    produtoId: string,
    quantidade: number,
    tipo: 'entrada' | 'saida' | 'ajuste',
    obs?: string
  ) {
    const res = await api.post<any>('/api/estoque/ajuste', {
      produtoId, quantidade, tipo, observacao: obs ?? null,
    });

    setProdutos(prev => prev.map(p =>
      p.id === produtoId ? { ...p, estoque: res.estoqueAgora } : p
    ));

    setMovimentos(prev => [{
      id: crypto.randomUUID(),
      produtoId,
      nomeProduto: produtos.find(p => p.id === produtoId)?.nome ?? '',
      tipo, quantidade, observacao: obs,
      criadoEm: new Date().toISOString(),
    }, ...prev]);
  }

  return (
    <Ctx.Provider value={{
      produtos, clientes, fornecedores, vendas, movimentos, loading, erro, trocas,
      modulosAtivos, tipoPlano, temProdutos, temServicos, soServicos,
      soFinanceiro, temFinanceiro, temTurmas,
      fase, nomeLoja, fotosProdutoDisponivel, exibirFotoNoCaixa, setExibirFotoNoCaixa, temCorretora, temNf, temChacaraReservas, temCupomNaoFiscal, temEtiquetas, temFuncionarios, temOrdemServico,
      addProduto, updateProduto, deleteProduto,
      addCliente, updateCliente, deleteCliente,
      addFornecedor, updateFornecedor, deleteFornecedor,
      registrarVenda, ajustarEstoque,
      recarregar,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp deve ser usado dentro de AppProvider');
  return ctx;
}