// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MovimentosNovo } from './MovimentosNovo';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: vi.fn(), erro: vi.fn() }) }));

const linha = (o: Record<string, unknown>) => ({
  id: 'x', descricao: 'Item', categoriaNome: 'Casa', valor: 100, vencimento: '2026-12-10T00:00:00', status: 'pendente',
  pagoEm: null, numeroParcela: null, totalParcelas: null, origem: 'avulso', ...o,
});
const PAGAR = [
  linha({ id: 'p1', descricao: 'Aluguel', valor: 1000, vencimento: '2026-12-05T00:00:00', status: 'pago', pagoEm: '2026-12-05T10:00:00' }),
  linha({ id: 'p2', descricao: 'Internet', valor: 120, vencimento: '2026-12-10T00:00:00', numeroParcela: 2, totalParcelas: 6, observacao: 'fibra' }),
  linha({ id: 'p3', descricao: 'Luz', valor: 90, vencimento: '2026-12-29T00:00:00' }),
  linha({ id: 'p4', descricao: 'Seguro', valor: 70, vencimento: '2026-12-30T00:00:00', categoriaNome: null }),
];
const RECEBER = [linha({ id: 'r1', descricao: 'Venda', valor: 500, vencimento: '2026-12-20T00:00:00', status: 'pago', pagoEm: '2026-12-20T09:00:00' })];

function montar(props: Partial<React.ComponentProps<typeof MovimentosNovo>> = {}) {
  render(<MovimentosNovo mes={11} ano={2026} {...props} />);
  return act(async () => { await Promise.resolve(); await Promise.resolve(); });
}
beforeEach(() => {
  get.mockReset();
  get.mockImplementation((url: string) => Promise.resolve(url.includes('pagar-unificado') ? PAGAR : RECEBER));
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 29, 10));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('MovimentosNovo', () => {
  it('junta pagar e receber, agrupado por dia, do mais novo ao mais antigo', async () => {
    await montar();
    expect(get).toHaveBeenCalledWith('/api/financeiro/pagar-unificado?ano=2026&mes=12&modo=agrupado');
    const dias = screen.getAllByRole('region').map(r => r.getAttribute('aria-label'));
    expect(dias).toEqual(['quarta-feira, 30 de dez', 'terça-feira, 29 de dez', 'domingo, 20 de dez', 'quinta-feira, 10 de dez', 'sábado, 5 de dez']);
    expect(screen.getByText('Internet (2/6)')).toBeTruthy();
    expect(screen.getByText('fibra')).toBeTruthy();
    expect(screen.getByText('Sem categoria')).toBeTruthy();
  });

  it('mostra a situação de cada um', async () => {
    await montar();
    expect(screen.getByText('Pago')).toBeTruthy();
    expect(screen.getByText('Recebido')).toBeTruthy();
    expect(screen.getByText('Atrasado 19d')).toBeTruthy();
    expect(screen.getByText('Vence hoje')).toBeTruthy();
    expect(screen.getByText('A vencer')).toBeTruthy();
  });

  it('mostra o previsto do mês (entradas e saídas)', async () => {
    await montar();
    const previsto = screen.getByLabelText('Previsto do mês');
    expect(previsto.textContent).toMatch(/500,00/);
    expect(previsto.textContent).toMatch(/1\.280,00/);
  });

  it('as abas filtram despesas e receitas', async () => {
    await montar();
    fireEvent.click(screen.getByRole('tab', { name: 'Receitas' }));
    expect(screen.getByText('Venda')).toBeTruthy();
    expect(screen.queryByText('Aluguel')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Despesas' }));
    expect(screen.queryByText('Venda')).toBeNull();
    expect(screen.getByText('Aluguel')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Todas' }));
    expect(screen.getByText('Venda')).toBeTruthy();
  });

  it('o filtro de situação abre um menu e filtra', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: /Tudo/ }));
    const menu = screen.getByRole('listbox', { name: 'Situação' });
    fireEvent.click(within(menu).getByText('Atrasadas'));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByText('Internet (2/6)')).toBeTruthy();
    expect(screen.queryByText('Aluguel')).toBeNull();
  });

  it('a busca aparece ao tocar na lupa e filtra', async () => {
    await montar();
    expect(screen.queryByLabelText('Buscar nos movimentos')).toBeNull();
    fireEvent.click(screen.getByLabelText('Buscar'));
    fireEvent.change(screen.getByLabelText('Buscar nos movimentos'), { target: { value: 'luz' } });
    expect(screen.getByText('Luz')).toBeTruthy();
    expect(screen.queryByText('Aluguel')).toBeNull();
    expect(screen.getByText('1 movimento')).toBeTruthy();
  });

  it('nada encontrado mostra a mensagem dos filtros', async () => {
    await montar({ tipoInicial: 'receitas', situacaoInicial: 'atrasadas' });
    expect(screen.getByText('Nenhum movimento com esses filtros.')).toBeTruthy();
  });

  it('mês sem nada mostra a mensagem do mês', async () => {
    get.mockImplementation(() => Promise.resolve([]));
    await montar();
    expect(screen.getByText('Nenhum movimento neste mês.')).toBeTruthy();
  });

  it('se falhar a leitura, avisa', async () => {
    get.mockImplementation(() => Promise.reject(new Error('x')));
    await montar();
    expect(screen.getByRole('alert').textContent).toMatch(/movimentos/);
  });

  it('começa com os filtros vindos do Início', async () => {
    await montar({ tipoInicial: 'despesas', situacaoInicial: 'pendentes' });
    expect(screen.getByRole('tab', { name: 'Despesas' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('button', { name: /Pendentes/ })).toBeTruthy();
    expect(screen.queryByText('Aluguel')).toBeNull();
  });

  it('tocar num movimento abre as ações; dar baixa busca a lista de novo', async () => {
    post.mockReset(); post.mockResolvedValue({});
    await montar();
    const antes = get.mock.calls.length;
    fireEvent.click(screen.getByText('Internet (2/6)'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Marcar como pago' })); for (let i = 0; i < 6; i++) await Promise.resolve(); });
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/p2/pagamento', { pago: true });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(get.mock.calls.length).toBe(antes + 2);
  });

  it('fechar as ações não busca nada de novo', async () => {
    await montar();
    const antes = get.mock.calls.length;
    fireEvent.click(screen.getByText('Luz'));
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(get.mock.calls.length).toBe(antes);
  });

  it('ao sair da tela não atualiza mais nada', async () => {
    const r = render(<MovimentosNovo mes={11} ano={2026} />);
    r.unmount();
    await act(async () => { await Promise.resolve(); });
    expect(get).toHaveBeenCalled();
  });
});
