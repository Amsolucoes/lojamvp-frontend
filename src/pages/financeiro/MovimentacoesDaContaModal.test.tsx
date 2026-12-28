// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MovimentacoesDaContaModal } from './MovimentacoesDaContaModal';
import type { MovimentacaoConta } from '../../utils/movimentacoesConta';

const get = vi.fn();
vi.mock('../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));

beforeEach(() => { get.mockReset(); });
afterEach(cleanup);

const mov = (id: string, over: Partial<MovimentacaoConta> = {}): MovimentacaoConta => ({ id, data: '2026-12-20T12:00:00Z', tipo: 'entrada', valor: 10, descricao: null, transferencia: false, ...over });
const conta = { id: 'c1', nome: 'Santander' };
const txt = (el: Element | null) => (el?.textContent ?? '').replace(/\s/g, ' ');

describe('MovimentacoesDaContaModal', () => {
  it('lista as movimentações com tipo, descrição, data e valor com sinal', async () => {
    get.mockResolvedValue({ total: 3, itens: [
      mov('a', { tipo: 'saida', valor: -200, transferencia: true, descricao: 'Transferência para Nubank' }),
      mov('b', { tipo: 'entrada', valor: 50 }),
      mov('c', { tipo: 'ajuste', valor: -3.5, descricao: 'conferência' }),
    ] });
    render(<MovimentacoesDaContaModal conta={conta} aoFechar={vi.fn()} />);
    await screen.findByText('Transferência para Nubank');
    expect(get).toHaveBeenCalledWith('/api/financeiro/contas/c1/movimentacoes?pagina=1&porPagina=30');
    expect(screen.getByText('Entrada')).toBeTruthy();
    expect(screen.getByText('Ajuste de saldo · conferência')).toBeTruthy();
    const valores = Array.from(document.querySelectorAll('.movimentacao-valor')).map(e => txt(e));
    expect(valores[0]).toContain('200,00');
    expect(valores[0]).not.toContain('+');
    expect(valores[1]).toContain('+');
    expect((document.querySelectorAll('.movimentacao-valor')[0] as HTMLElement).style.color).toBe('var(--red)');
    expect((document.querySelectorAll('.movimentacao-valor')[1] as HTMLElement).style.color).toBe('var(--green)');
    expect(screen.getAllByText('20/12/2026').length).toBeGreaterThan(0);
  });

  it('título leva o nome da conta', async () => {
    get.mockResolvedValue({ total: 0, itens: [] });
    render(<MovimentacoesDaContaModal conta={conta} aoFechar={vi.fn()} />);
    await screen.findByText('Nenhuma movimentação registrada nesta conta.');
    expect(screen.getByText('Movimentações — Santander')).toBeTruthy();
  });

  it('"Ver mais" busca a próxima página e junta sem repetir', async () => {
    get.mockResolvedValueOnce({ total: 3, itens: [mov('a', { descricao: 'um' }), mov('b', { descricao: 'dois' })] });
    render(<MovimentacoesDaContaModal conta={conta} aoFechar={vi.fn()} />);
    await screen.findByText(/dois/);
    get.mockResolvedValueOnce({ total: 3, itens: [mov('b', { descricao: 'dois' }), mov('c', { descricao: 'tres' })] });
    fireEvent.click(screen.getByText('Ver mais (1)'));
    await screen.findByText(/tres/);
    expect(get).toHaveBeenLastCalledWith('/api/financeiro/contas/c1/movimentacoes?pagina=2&porPagina=30');
    expect(document.querySelectorAll('.movimentacao-item')).toHaveLength(3);
    expect(screen.queryByText(/Ver mais/)).toBeNull();
  });

  it('se falhar mostra o aviso', async () => {
    get.mockRejectedValue(new Error('x'));
    render(<MovimentacoesDaContaModal conta={conta} aoFechar={vi.fn()} />);
    await screen.findByText('Não consegui carregar as movimentações.');
  });

  it('fecha pelo X, pelo botão e clicando fora', async () => {
    get.mockResolvedValue({ total: 0, itens: [] });
    const aoFechar = vi.fn();
    const { container } = render(<MovimentacoesDaContaModal conta={conta} aoFechar={aoFechar} />);
    await waitFor(() => expect(get).toHaveBeenCalled());
    fireEvent.click(screen.getByLabelText('Fechar'));
    fireEvent.click(screen.getByText('Fechar', { selector: 'button.btn-secondary' }));
    fireEvent.click(container.querySelector('.modal-overlay')!);
    expect(aoFechar).toHaveBeenCalledTimes(3);
  });
});
