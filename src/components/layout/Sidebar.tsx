import { NavLink, Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Package, Users, ShoppingCart, BarChart2, Boxes, 
  TrendingUp, LogOut, Menu, X, Scissors, Calendar, CreditCard, Wallet, Users2, Filter, Settings, 
  FileText, HelpCircle, Home, BarChart3, Target, ChevronDown, ChevronsLeft, ChevronsRight, Image, CalendarHeart, UserCog, Percent, Tag, Wrench, ClipboardCheck, Truck, Landmark } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { Fragment, useEffect, useState } from 'react';
import { api } from '../../services/api';
import { carregarTemaSalvo } from '../../utils/tema';
import { useMobileShellOverride } from '../../utils/mobileShellOverride';
import './Sidebar.css';

// Grupos do menu: cada módulo tem título e cor própria
const GRUPOS = [
  { id: 'geral',      titulo: '',           cor: 'indigo' },
  { id: 'cadastros',  titulo: 'Cadastros',  cor: 'azul'   },
  { id: 'vendas',     titulo: 'Vendas',     cor: 'verde'  },
  { id: 'servicos',   titulo: 'Serviços',   cor: 'roxo'   },
  { id: 'equipe',     titulo: 'Equipe',     cor: 'ambar'  },
  { id: 'financeiro', titulo: 'Financeiro', cor: 'teal'   },
  { id: 'chacara',    titulo: 'Chácara',    cor: 'rosa'   },
  { id: 'sistema',    titulo: 'Sistema',    cor: 'cinza'  },
];

function iniciais(nome: string) {
  return nome.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase();
}

export function Sidebar() {
  const { pathname } = useLocation();
  // Submenu do Financeiro: só aparece quando se está nele (ou se o usuário expandir na seta).
  const [finAberto, setFinAberto] = useState(pathname.startsWith('/financeiro'));
  useEffect(() => { setFinAberto(pathname.startsWith('/financeiro')); }, [pathname]);
  // Menu recolhido (só ícones) no desktop — a escolha fica salva no navegador
  const [recolhida, setRecolhida] = useState(() => { try { return localStorage.getItem('loja:menu-recolhido') === '1'; } catch { return false; } });
  useEffect(() => {
    document.documentElement.classList.toggle('menu-recolhido', recolhida);
    try { localStorage.setItem('loja:menu-recolhido', recolhida ? '1' : '0'); } catch { /* sem armazenamento */ }
  }, [recolhida]);
  // Grupos do menu recolhidos pelo usuário (lembrado no navegador)
  const [gruposFechados, setGruposFechados] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('loja:menu-grupos-fechados') ?? '[]'); } catch { return []; }
  });
  function alternarGrupo(id: string) {
    setGruposFechados(atual => {
      const novo = atual.includes(id) ? atual.filter(g => g !== id) : [...atual, id];
      try { localStorage.setItem('loja:menu-grupos-fechados', JSON.stringify(novo)); } catch { /* sem armazenamento */ }
      return novo;
    });
  }
  const { produtos } = useApp();
  const { usuario, logout } = useAuth();

  const alertas = produtos.filter(p => {
    if (!p.ativo) return false;
    const vars = (p as any).variacoes?.filter((v: any) => v.ativo);
    if (vars?.length > 0) return vars.some((v: any) => v.estoque > 0 && v.estoque <= v.estoqueMinimo);
    return p.estoque > 0 && p.estoque <= p.estoqueMinimo;
  }).length;
  
  const [nomeLoja, setNomeLoja]     = useState('Minha Loja');
  const [corPrimaria, setCorPrimaria] = useState('#e8945a');
  const [temaPessoal, setTemaPessoal] = useState(carregarTemaSalvo());

  useEffect(() => {
    function ouvirMudancaDeTema() { setTemaPessoal(carregarTemaSalvo()); }
    window.addEventListener('temaAlterado', ouvirMudancaDeTema);
    return () => window.removeEventListener('temaAlterado', ouvirMudancaDeTema);
  }, []);

  const [logoUrl, setLogoUrl]       = useState('');
  const [tipoPlano, setTipoPlano]   = useState('loja');
  const [modulos, setModulos]       = useState<string[]>([]);
  const [aberto, setAberto]         = useState(false);
  const shellOverride = useMobileShellOverride();

  useEffect(() => {
    api.get<any>('/api/cliente/config').then(res => {
      if (res?.nome)       setNomeLoja(res.nome);
      if (res?.corPrimaria) setCorPrimaria(res.corPrimaria);
      if (res?.logoUrl)    setLogoUrl(res.logoUrl);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    function carregarSituacao() {
      api.get<any>('/api/loja/situacao').then(res => {
        if (res?.tipoPlano) setTipoPlano(res.tipoPlano);
        if (Array.isArray(res?.modulosAtivos)) setModulos(res.modulosAtivos);
      }).catch(() => {});
    }
    carregarSituacao();
    window.addEventListener('modulosAlterados', carregarSituacao);
    return () => window.removeEventListener('modulosAlterados', carregarSituacao);
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    if (temaPessoal === 'escuro') {
      // Tema padrão — usa a cor de marca da loja
      html.style.setProperty('--accent',        corPrimaria);
      html.style.setProperty('--accent-2',      corPrimaria + 'cc');
      html.style.setProperty('--accent-bg',     corPrimaria + '1a');
      html.style.setProperty('--accent-border', corPrimaria + '40');
    } else {
      // Tema claro escolhido pelo usuário — deixa a classe CSS do tema vencer
      html.style.removeProperty('--accent');
      html.style.removeProperty('--accent-2');
      html.style.removeProperty('--accent-bg');
      html.style.removeProperty('--accent-border');
    }
  }, [corPrimaria, temaPessoal]);

  const logoEl = logoUrl
    ? <img src={logoUrl} alt="Logo" style={{ height: 44, maxWidth: 140, width: 'auto', borderRadius: 'var(--radius-sm)', objectFit: 'contain' }} />
    : <img src="/logo-aldevsoftware-padrao.png" alt="AlDevSoftware" style={{ width: 44, height: 44, borderRadius: 'var(--radius-sm)', objectFit: 'contain' }} />;

  const temServicos = modulos.includes('servicos');
  const soServicos = tipoPlano === 'servicos';
  const soFinanceiro = tipoPlano === 'financeiro';
  const temFinanceiro = modulos.includes('financeiro') || soFinanceiro;
  const temTurmas = modulos.includes('turmas');
  const temCorretora = modulos.includes('corretora');
  const temProdutos = tipoPlano === 'loja' || tipoPlano === 'loja_modulos';
  const temNf = modulos.includes('nf') && temProdutos;
  const temFuncionarios = modulos.includes('funcionarios') && tipoPlano !== 'chacara';
  const temChacaraReservas = modulos.includes('chacara_reservas');
  const temEtiquetas = modulos.includes('etiquetas') && temProdutos;
  const temCupomNaoFiscal = modulos.includes('cupom_nao_fiscal');
  const temOrdemServico = modulos.includes('ordem_servico');

  const NAV = [
    { g: 'geral', to: '/', icon: LayoutDashboard, label: 'Dashboard' },
    ...(temProdutos || temServicos || temTurmas || temCorretora ? [{ g: 'cadastros', to: '/clientes', icon: Users, label: temTurmas && !temProdutos && !temServicos ? 'Alunos' : 'Clientes' }] : []),
    ...(temProdutos ? [{ g: 'cadastros', to: '/produtos', icon: Package, label: 'Produtos' }] : []),
    ...(temProdutos ? [{ g: 'cadastros', to: '/fornecedores', icon: Truck, label: 'Fornecedores' }] : []),
    ...(temProdutos || temServicos ? [{ g: 'vendas', to: '/caixa', icon: ShoppingCart, label: 'Caixa' }] : []),
    ...(temProdutos ? [{ g: 'vendas', to: '/estoque', icon: Boxes, label: 'Estoque' }] : []),
    ...(temEtiquetas ? [{ g: 'vendas', to: '/etiquetas', icon: Tag, label: 'Etiquetas' }] : []),
    ...(temNf ? [{ g: 'vendas', to: '/nf', label: 'Entrada de NF', icon: FileText }] : []),
    ...(temCorretora ? [{ g: 'vendas', to: '/funil', icon: Filter, label: 'Funil de Vendas' }] : []),
    ...(temProdutos || temServicos ? [{ g: 'vendas', to: '/relatorios', icon: BarChart2, label: 'Relatórios' }] : []),
    ...(temServicos ? [{ g: 'servicos', to: '/servicos', icon: Scissors, label: 'Serviços' }] : []),
    ...(temServicos ? [{ g: 'servicos', to: '/agenda', icon: Calendar, label: 'Agenda' }] : []),
    ...(temServicos || temTurmas ? [{ g: 'servicos', to: '/planos', icon: CreditCard, label: 'Planos' }] : []),
    ...(temTurmas ? [{ g: 'servicos', to: '/turmas', icon: Users2, label: 'Turmas' }] : []),
    ...(temOrdemServico ? [{ g: 'servicos', to: '/ordem-servico', label: 'Ordem de Serviço', icon: Wrench }] : []),
    ...(temOrdemServico ? [{ g: 'servicos', to: '/patrimonio', label: 'Patrimônio', icon: ClipboardCheck }] : []),
    ...(temFuncionarios ? [{ g: 'equipe', to: '/funcionarios', label: 'Funcionários', icon: UserCog }] : []),
    ...(temFuncionarios ? [{ g: 'equipe', to: '/comissoes', label: 'Comissões', icon: Percent }] : []),
    ...(temFinanceiro ? [{ g: 'financeiro', to: '/financeiro', icon: Wallet, label: 'Financeiro' }] : []),
    ...(temProdutos || temServicos ? [{ g: 'financeiro', to: '/fluxo', icon: TrendingUp, label: 'Fluxo de Caixa' }] : []),
    ...(temChacaraReservas ? [{ g: 'chacara', to: '/chacara/reservas', icon: Calendar, label: 'Reservas' }] : []),
    ...(temChacaraReservas ? [{ g: 'chacara', to: '/chacara/preco', icon: Home, label: 'Preço das Reservas' }] : []),
    ...(temChacaraReservas ? [{ g: 'chacara', to: '/chacara/info', icon: Image, label: 'Fotos e Descrição' }] : []),
    ...(temChacaraReservas ? [{ g: 'chacara', to: '/chacara/datas-especiais', icon: CalendarHeart, label: 'Datas Especiais' }] : []),
    { g: 'sistema', to: '/ajuda', icon: HelpCircle, label: 'Central de Ajuda' },
    { g: 'sistema', to: '/configuracoes', icon: Settings, label: 'Configurações' },
  ];

  const SUB_FINANCEIRO = temFinanceiro ? [
    { to: '/financeiro/contas', icon: Wallet, label: 'Contas' },
    { to: '/financeiro/cartoes', icon: CreditCard, label: 'Cartões' },
    { to: '/financeiro/categorias', icon: Tag, label: 'Categorias' },
    { to: '/financeiro/balanco', icon: BarChart3, label: 'Balanço mensal' },
    { to: '/financeiro/planejamento', icon: Target, label: 'Planejamento' },
    { to: '/financeiro/conciliacao', icon: Landmark, label: 'Conciliação bancária' },
  ] : [];

  // Ao navegar para uma página, abre o grupo dela (para o item ativo nunca ficar escondido)
  useEffect(() => {
    const ativo = NAV.filter(n => n.to === '/' ? pathname === '/' : pathname === n.to || pathname.startsWith(n.to + '/'))
      .sort((a, b) => b.to.length - a.to.length)[0];
    if (ativo) setGruposFechados(atual => atual.includes(ativo.g) ? atual.filter(g => g !== ativo.g) : atual);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <>
      {/* Topbar mobile */}
      {!shellOverride && (
      <div className="mobile-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {logoEl}
          <div className="sidebar-logo-name">{nomeLoja}</div>
        </div>
        <button className="btn-ghost" onClick={() => setAberto(v => !v)} style={{ padding: 8 }}>
          {aberto ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      )}

      {/* Overlay do drawer mobile */}
      {!shellOverride && aberto && (
        <div className="sidebar-overlay" onClick={() => setAberto(false)} />
      )}

      {/* Sidebar */}
      <aside className={`sidebar${aberto ? ' sidebar-open' : ''}${recolhida ? ' sidebar-recolhida' : ''}`}>
        <div className="sidebar-logo">
          {logoEl}
          <div>
            <div className="sidebar-logo-name">{nomeLoja}</div>
            <div className="sidebar-logo-sub">Gestão</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {GRUPOS.map(grupo => {
            const itens = NAV.filter(n => n.g === grupo.id);
            if (itens.length === 0) return null;
            return (
              <div key={grupo.id} className={`sidebar-grupo${grupo.titulo && gruposFechados.includes(grupo.id) ? ' fechado' : ''}`}>
                {grupo.titulo && (
                  <button type="button" className={`sidebar-secao sidebar-secao-btn ico-${grupo.cor}`}
                    aria-expanded={!gruposFechados.includes(grupo.id)} onClick={() => alternarGrupo(grupo.id)}>
                    <span>{grupo.titulo}</span>
                    <ChevronDown size={12} className="sidebar-secao-seta" />
                  </button>
                )}
                <div className="sidebar-grupo-itens">
                {itens.map(({ to, icon: Icon, label }) => (
                  <Fragment key={to}>
                  <NavLink to={to} end={to === '/' || to === '/financeiro'}
                    className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
                    title={label}
                    onClick={() => setAberto(false)}>
                    <i className={`sidebar-ico ico-${grupo.cor}`}><Icon size={15} /></i>
                    <span>{label}</span>
                    {label === 'Estoque' && alertas > 0 && (
                      <span className="sidebar-badge">{alertas}</span>
                    )}
                    {to === '/financeiro' && (
                      <button type="button" className="sidebar-expand" title={finAberto ? 'Recolher' : 'Expandir'}
                        onClick={e => { e.preventDefault(); e.stopPropagation(); setFinAberto(v => !v); }}>
                        <ChevronDown size={14} style={{ transform: finAberto ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
                      </button>
                    )}
                  </NavLink>
                  {to === '/financeiro' && finAberto && SUB_FINANCEIRO.map(sub => (
                    sub.to.includes('?') ? (
                      <Link key={sub.to} to={sub.to} className="sidebar-link sidebar-sublink" onClick={() => setAberto(false)}>
                        <i className={`sidebar-ico sidebar-ico-sm ico-${grupo.cor}`}><sub.icon size={12} /></i>
                        <span>{sub.label}</span>
                      </Link>
                    ) : (
                      <NavLink key={sub.to} to={sub.to}
                        className={({ isActive }) => `sidebar-link sidebar-sublink${isActive ? ' active' : ''}`}
                        title={sub.label}
                        onClick={() => setAberto(false)}>
                        <i className={`sidebar-ico sidebar-ico-sm ico-${grupo.cor}`}><sub.icon size={12} /></i>
                        <span>{sub.label}</span>
                      </NavLink>
                    )
                  ))}
                  </Fragment>
                ))}
                </div>
              </div>
            );
          })}
        </nav>

        <button type="button" className="sidebar-toggle" onClick={() => setRecolhida(v => !v)}
          title={recolhida ? 'Expandir menu' : 'Recolher menu'} aria-label={recolhida ? 'Expandir menu' : 'Recolher menu'}>
          {recolhida ? <ChevronsRight size={16} /> : <><ChevronsLeft size={16} /><span>Recolher menu</span></>}
        </button>

        <div className="sidebar-user">
          <div className="sidebar-user-avatar">{iniciais(usuario?.nome ?? 'U')}</div>
          <div className="sidebar-user-info">
            <div className="sidebar-user-nome">{usuario?.nome}</div>
            <div className="sidebar-user-role">{usuario?.role === 'admin' ? 'Administrador' : 'Operador'}</div>
          </div>
          <button className="btn-ghost sidebar-logout" onClick={logout} title="Sair">
            <LogOut size={14} />
          </button>
        </div>
      </aside>
    </>
  );
}