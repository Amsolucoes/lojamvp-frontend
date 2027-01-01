import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { aplicarTema, carregarTemaSalvo } from './utils/tema';
import { AppProvider } from './context/AppContext';
import { Layout } from './components/layout/Layout';
import { Login } from './pages/login/Login';
import { Dashboard } from './pages/Dashboard';
import { Produtos } from './pages/produtos/Produtos';
import { Precificacao } from './pages/produtos/Precificacao';
import { Clientes } from './pages/clientes/Clientes';
import { Fornecedores } from './pages/fornecedores/Fornecedores';
import { Caixa } from './pages/caixa/Caixa';
import { Estoque } from './pages/estoque/Estoque';
import { Relatorios } from './pages/relatorios/Relatorios';
import { FluxoCaixa } from './pages/fluxo/FluxoCaixa';
import { Servicos } from './pages/servicos/Servicos';
import { Agenda } from './pages/agenda/Agenda';
import { Cadastro } from './pages/login/Cadastro';
import { ConfirmarEmail } from './pages/login/ConfirmarEmail';
import { Suporte } from './pages/login/Suporte';
import { AgendamentoPublico } from './pages/publico/AgendamentoPublico';
import { SiteChacara } from './pages/publico/SiteChacara';
import { AvaliarChacara } from './pages/publico/AvaliarChacara';
import { Planos } from './pages/planos/Planos';
import { Financeiro } from './pages/financeiro/Financeiro';
import { BalancoMensal } from './pages/financeiro/BalancoMensal';
import { Contas } from './pages/financeiro/Contas';
import { Cartoes } from './pages/financeiro/Cartoes';
import { Categorias } from './pages/financeiro/Categorias';
import { Planejamento } from './pages/financeiro/Planejamento';
import { ConciliacaoBancaria } from './pages/financeiro/ConciliacaoBancaria';
import { Configuracoes } from './pages/configuracoes/Configuracoes';
import { Turmas } from './pages/turmas/Turmas';
import { Funil } from './pages/funil/Funil';
import { Apolices } from './pages/apolices/Apolices';
import { ImportarNf } from './pages/nf/ImportarNf';
import { Funcionarios } from './pages/funcionarios/Funcionarios';
import { Comissoes } from './pages/comissoes/Comissoes';
import { CentralAjuda } from './pages/ajuda/CentralAjuda';
import { ConfiguracaoPrecoChacara } from './pages/chacara/ConfiguracaoPrecoChacara';
import { GerenciarChacara } from './pages/chacara/GerenciarChacara';
import { PeriodosEspeciaisChacara } from './pages/chacara/PeriodosEspeciaisChacara';
import { ListaReservasChacara } from './pages/chacara/ListaReservasChacara';
import { Etiquetas } from './pages/etiquetas/Etiquetas';
import { OrdemServico } from './pages/ordemservico/OrdemServico';
import { Patrimonio } from './pages/patrimonio/Patrimonio';
import { ToastProvider } from './context/ToastContext';

function Rotas() {
  const { usuario } = useAuth();

  // Rotas públicas (funcionam com ou sem login)
  // Se a URL é de agendamento público, renderiza direto
  const path = window.location.pathname;
  // Link do e-mail de confirmação: abre mesmo com outra sessão aberta neste navegador
  if (path === '/confirmar-email') return <Routes><Route path="/confirmar-email" element={<ConfirmarEmail />} /></Routes>;

  if (path.startsWith('/agendar/')) {
    return (
      <Routes>
        <Route path="/agendar/:slug" element={<AgendamentoPublico />} />
        <Route path="/chacara-site/:slug" element={<SiteChacara />} />
        <Route path="/chacara-site/:slug/avaliar/:reservaId" element={<AvaliarChacara />} />
      </Routes>
    );
  }

  if (!usuario) {
    return (
      <Routes>
        <Route path="/agendar/:slug" element={<AgendamentoPublico />} />
        <Route path="/chacara-site/:slug" element={<SiteChacara />} />
        <Route path="/chacara-site/:slug/avaliar/:reservaId" element={<AvaliarChacara />} />
        <Route path="/suporte" element={<Suporte />} />
        <Route path="/cadastro" element={<Cadastro />} />
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }

  return (
    <AppProvider>
      <Routes>
        <Route path="/agendar/:slug" element={<AgendamentoPublico />} />
        <Route path="/chacara-site/:slug" element={<SiteChacara />} />
        <Route path="/chacara-site/:slug/avaliar/:reservaId" element={<AvaliarChacara />} />
        <Route path="/suporte" element={<Suporte />} />
        <Route element={<Layout />}>
          <Route index             element={<Dashboard />} />
          <Route path="produtos"   element={<Produtos />} />
          <Route path="produtos/precificacao" element={<Precificacao />} />
          <Route path="clientes"   element={<Clientes />} />
          <Route path="fornecedores" element={<Fornecedores />} />
          <Route path="caixa"      element={<Caixa />} />
          <Route path="estoque"    element={<Estoque />} />
          <Route path="relatorios" element={<Relatorios />} />
          <Route path="fluxo"      element={<FluxoCaixa />} />
          <Route path="servicos"   element={<Servicos />} />
          <Route path="agenda"     element={<Agenda />} />
          <Route path="planos"     element={<Planos />} />
          <Route path="financeiro" element={<Financeiro />} />
          <Route path="financeiro/balanco" element={<BalancoMensal />} />
          <Route path="financeiro/contas" element={<Contas />} />
          <Route path="financeiro/cartoes" element={<Cartoes />} />
          <Route path="financeiro/categorias" element={<Categorias />} />
          <Route path="financeiro/planejamento" element={<Planejamento />} />
          <Route path="financeiro/conciliacao" element={<ConciliacaoBancaria />} />
          <Route path="configuracoes" element={<Configuracoes />} />
          <Route path="turmas"     element={<Turmas />} />
          <Route path="funil"      element={<Funil />} />
          <Route path="apolices"   element={<Apolices />} />
          <Route path="nf"         element={<ImportarNf />} />
          <Route path="funcionarios" element={<Funcionarios />} />
          <Route path="comissoes"  element={<Comissoes />} />
          <Route path="ajuda"      element={<CentralAjuda />} />
          <Route path="chacara/preco" element={<ConfiguracaoPrecoChacara />} />
          <Route path="chacara/info" element={<GerenciarChacara />} />
          <Route path="chacara/datas-especiais" element={<PeriodosEspeciaisChacara />} />
          <Route path="chacara/reservas" element={<ListaReservasChacara />} />
          <Route path="etiquetas"  element={<Etiquetas />} />
          <Route path="ordem-servico" element={<OrdemServico />} />
          <Route path="patrimonio" element={<Patrimonio />} />
          <Route path="*"          element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AppProvider>
  );
}

export default function App() {
  useEffect(() => {
    aplicarTema(carregarTemaSalvo());
  }, []);
  return (
     <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Rotas />
        </BrowserRouter>
      </AuthProvider>
     </ToastProvider>
  );
}
