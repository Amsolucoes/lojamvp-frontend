// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FinanceiroNovoMobile } from './FinanceiroNovoMobile';

const get = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: vi.fn(), erro: vi.fn() }) }));
const irPara = vi.fn();
vi.mock('react-router-dom', async orig => ({ ...(await orig<typeof import('react-router-dom')>()), useNavigate: () => irPara }));

let rolagem: ReturnType<typeof vi.fn>;
beforeEach(() => {
  localStorage.clear(); document.documentElement.className = ''; irPara.mockReset();
  get.mockReset(); get.mockImplementation((url: string) => Promise.resolve(url.includes('resumo-mensal') ? { pagar: {}, receber: {} } : []));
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

  it('um atalho do Início abre os Movimentos já filtrados', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('resumo-mensal')
      ? { pagar: { totalPendente: 50, totalVencido: 0 }, receber: {} } : []));
    await montar();
    await act(async () => { fireEvent.click(screen.getByText('A pagar')); await Promise.resolve(); });
    expect(screen.getByRole('tab', { name: 'Despesas' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Pendentes')).toBeTruthy();
  });
});
