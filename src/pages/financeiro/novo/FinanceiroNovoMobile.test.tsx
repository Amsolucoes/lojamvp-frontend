// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinanceiroNovoMobile } from './FinanceiroNovoMobile';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: vi.fn(), erro: vi.fn() }) }));
vi.mock('../../../context/AppContext', () => ({ useApp: () => ({ nomeLoja: 'Minha Loja' }) }));
const irPara = vi.fn();
vi.mock('react-router-dom', async orig => ({ ...(await orig<typeof import('react-router-dom')>()), useNavigate: () => irPara }));

let rolagem: ReturnType<typeof vi.fn>;
beforeEach(() => {
  localStorage.clear(); document.documentElement.className = ''; irPara.mockReset();
  get.mockReset(); get.mockImplementation((url: string) => Promise.resolve(url.includes('resumo-mensal') ? { pagar: {}, receber: {} } : url.includes('planejamento') ? { categorias: [], categoriasReceita: [], metas: [] } : []));
  rolagem = vi.fn();
  Element.prototype.scrollTo = rolagem as unknown as typeof Element.prototype.scrollTo;
  vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 29, 10, 0, 0));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const montar = async () => {
  const r = render(<MemoryRouter><FinanceiroNovoMobile /></MemoryRouter>);
  await act(async () => { await Promise.resolve(); });
  return r;
};

describe('FinanceiroNovoMobile', () => {
  it('abre no mês de hoje, na aba Início, com o topo e o menu novos', async () => {
    await montar();
    expect(screen.getByText('Dezembro 2026')).toBeTruthy();
    expect(screen.getByLabelText('Resumo do mês')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Início|Movimentos|Planejar|Cartões|Contas/ })).toHaveLength(5);
  });

  it('trocar de aba leva a rolagem ao topo', async () => {
    await montar();
    fireEvent.click(within(screen.getByRole('navigation')).getByText('Movimentos'));
    expect(rolagem).toHaveBeenCalledWith({ top: 0 });
  });

  it('a aba Planejar mostra o planejamento do mês', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('planejamento')
      ? { categorias: [], categoriasReceita: [], metas: [] } : url.includes('resumo-mensal') ? { pagar: {}, receber: {} } : []));
    await montar();
    await act(async () => { fireEvent.click(within(screen.getByRole('navigation')).getByText('Planejar')); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByLabelText('Despesas planejadas')).toBeTruthy();
  });

  it('trocar de mês sobe a tela até o topo (suave)', async () => {
    await montar();
    fireEvent.click(screen.getByLabelText('Próximo mês'));
    expect(screen.getByText('Janeiro 2027')).toBeTruthy();
    expect(rolagem).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
  });

  it('com "reduzir movimento" a subida é direta', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    montar();
    fireEvent.click(screen.getByLabelText('Mês anterior'));
    expect(rolagem).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
  });

  it('o botão do tema alterna claro e escuro', async () => {
    await montar();
    fireEvent.click(screen.getByLabelText('Mudar para o tema claro'));
    expect(document.documentElement.classList.contains('theme-light-blue')).toBe(true);
    expect(screen.getByLabelText('Mudar para o tema escuro')).toBeTruthy();
  });

  it('a engrenagem abre as configurações', async () => {
    await montar();
    fireEvent.click(screen.getByLabelText('Configurações e avisos'));
    expect(irPara).toHaveBeenCalledWith('/configuracoes');
  });

  it('a aba Cartões mostra os cartões', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.endsWith('/cartoes')
      ? [{ id: 'c', nome: 'Meu cartão', limite: 100, diaFechamento: 1, diaVencimento: 9, contaBancariaId: 'a', ativo: true }] : []));
    await montar();
    await act(async () => { fireEvent.click(screen.getByText('Cartões')); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByText('Meu cartão')).toBeTruthy();
  });

  it('a aba Contas mostra as contas', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.endsWith('/contas')
      ? [{ id: 'a', nome: 'Minha conta', saldoAtual: 10, ativa: true, limite: 0 }] : []));
    await montar();
    await act(async () => { fireEvent.click(within(screen.getByRole('navigation')).getByText('Contas')); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByText('Minha conta')).toBeTruthy();
  });

  it('o botão + só aparece no Início e nos Movimentos', async () => {
    await montar();
    expect(screen.getByLabelText('Novo lançamento')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('navigation')).getByText('Movimentos'));
    expect(screen.getByLabelText('Novo lançamento')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('navigation')).getByText('Planejar'));
    expect(screen.queryByLabelText('Novo lançamento')).toBeNull();
  });

  it('lançar pelo + fecha a janela e as telas buscam de novo', async () => {
    post.mockReset(); post.mockResolvedValue({});
    get.mockImplementation((url: string) => Promise.resolve(
      url.includes('resumo-mensal') ? { pagar: {}, receber: {} }
        : url.endsWith('/contas') ? [{ id: 'c1', nome: 'Nubank', saldoAtual: 0, ativa: true }]
        : url.endsWith('/categorias') ? [{ id: 'k1', nome: 'Casa', tipo: 'pagar', icone: null }] : []));
    await montar();
    fireEvent.click(screen.getByLabelText('Novo lançamento'));
    await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); });
    fireEvent.click(screen.getByLabelText(/^Valor/));
    fireEvent.click(screen.getByLabelText('5')); fireEvent.click(screen.getByLabelText('Confirmar'));
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Luz' } });
    fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } });
    const antes = get.mock.calls.filter(c => String(c[0]).includes('resumo-mensal')).length;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); for (let i = 0; i < 6; i++) await Promise.resolve(); });
    expect(post).toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Novo lançamento' })).toBeNull();
    expect(get.mock.calls.filter(c => String(c[0]).includes('resumo-mensal')).length).toBe(antes + 1);
  });

  it('o fundo fica avermelhado em Despesas, esverdeado em Receitas e normal nas outras telas', async () => {
    const { container } = await montar().then(() => ({ container: document.body }));
    const shell = () => container.querySelector('.fn-shell') as HTMLElement;
    expect(shell().className).toBe('fn-shell');
    fireEvent.click(within(screen.getByRole('navigation')).getByText('Movimentos'));
    expect(shell().className).toBe('fn-shell');
    fireEvent.click(screen.getByRole('tab', { name: 'Despesas' }));
    expect(shell().className).toContain('fn-tela-despesas');
    fireEvent.click(screen.getByRole('tab', { name: 'Receitas' }));
    expect(shell().className).toContain('fn-tela-receitas');
    fireEvent.click(within(screen.getByRole('navigation')).getByText('Cartões'));
    expect(shell().className).toBe('fn-shell');
  });

  it('o + abre como receita quando os Movimentos estão filtrados nas receitas, e fechar volta à tela', async () => {
    await montar();
    fireEvent.click(within(screen.getByRole('navigation')).getByText('Movimentos'));
    fireEvent.click(screen.getByRole('tab', { name: 'Receitas' }));
    fireEvent.click(screen.getByLabelText('Novo lançamento'));
    expect(screen.getByRole('tab', { name: 'Receita' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('um atalho do Início abre os Movimentos já filtrados', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('resumo-mensal')
      ? { pagar: { totalPendente: 50, totalVencido: 0 }, receber: {} } : []));
    await montar();
    await act(async () => { fireEvent.click(screen.getByText('A pagar')); await Promise.resolve(); });
    expect(screen.getByRole('tab', { name: 'Despesas' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Pendentes')).toBeTruthy();
  });

  it('os atalhos de contas e cartões do Início trocam de aba e "Pagar várias contas" abre a seleção', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('resumo-mensal') ? { pagar: {}, receber: {} }
      : url.endsWith('/contas') ? [{ id: 'c1', nome: 'Nubank', saldoAtual: 1, ativa: true }] : url.includes('cartoes-resumo') ? [{ id: 'k', usado: 5 }] : []));
    await montar();
    await act(async () => { fireEvent.click(screen.getByText('Ver todas ›')); await Promise.resolve(); });
    expect(screen.getByText('Nova conta')).toBeTruthy();
    await act(async () => { fireEvent.click(within(screen.getByRole('navigation')).getByText('Início')); await Promise.resolve(); await Promise.resolve(); });
    await act(async () => { fireEvent.click(screen.getByText('Pagar várias contas')); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByText('Toque nas contas')).toBeTruthy();
  });
});
