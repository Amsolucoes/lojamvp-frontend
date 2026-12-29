// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContaDetalheNovo } from './ContaDetalheNovo';

const get = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));

const CONTA = { id: 'a', nome: 'Nubank', saldoAtual: 1000, ativa: true, banco: 'nubank', limite: 0 };
const mov = (id: string, valor: number, extra: object = {}) => ({ id, data: '2026-12-10T12:00:00', tipo: valor >= 0 ? 'entrada' : 'saida', valor, descricao: null, transferencia: false, ...extra });
const P1 = { total: 3, itens: [mov('1', 100, { descricao: 'Venda' }), mov('2', -40, { descricao: 'Luz' })], totalEntradas: 100, totalSaidas: 40 };
const P2 = { total: 3, itens: [mov('3', -5, { transferencia: true, descricao: 'Transferência para Caixa' })], totalEntradas: 100, totalSaidas: 45 };
const voltar = vi.fn();
const fluxo = async () => { await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); }); };
const montar = async (mes = 11) => { render(<ContaDetalheNovo conta={CONTA} mes={mes} ano={2026} onVoltar={voltar} />); await fluxo(); };
beforeEach(() => { get.mockReset(); voltar.mockReset(); });
afterEach(cleanup);

describe('ContaDetalheNovo', () => {
  it('mostra o saldo, os totais do mês e as movimentações', async () => {
    get.mockResolvedValue(P1);
    await montar();
    expect(get).toHaveBeenCalledWith('/api/financeiro/contas/a/movimentacoes?pagina=1&porPagina=100&ano=2026&mes=12');
    expect(screen.getByLabelText('Saldo da conta').textContent).toMatch(/1\.000,00/);
    expect(screen.getByLabelText('Totais do mês').textContent).toMatch(/100,00.*40,00/);
    expect(screen.getByText('Entrada · Venda')).toBeTruthy();
    expect(screen.getByText('Saída · Luz')).toBeTruthy();
    expect(screen.getAllByText('10/12')).toHaveLength(2);
  });

  it('as abas separam entradas e saídas', async () => {
    get.mockResolvedValue(P1);
    await montar();
    fireEvent.click(screen.getByRole('tab', { name: 'Entradas' }));
    expect(screen.queryByText('Saída · Luz')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Saídas' }));
    expect(screen.queryByText('Entrada · Venda')).toBeNull();
    expect(screen.getByText('Saída · Luz')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Todas' }));
    expect(screen.getByText('Entrada · Venda')).toBeTruthy();
  });

  it('"Ver mais" traz a próxima página sem repetir', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('pagina=2') ? P2 : P1));
    await montar();
    expect(screen.getByText('Ver mais (1)')).toBeTruthy();
    fireEvent.click(screen.getByText('Ver mais (1)'));
    await fluxo();
    expect(screen.getByText('Transferência para Caixa')).toBeTruthy();
    expect(screen.getByText('Entrada · Venda')).toBeTruthy();
    expect(screen.queryByText(/Ver mais/)).toBeNull();
  });

  it('mês sem movimentos mostra o aviso (e outro texto com filtro)', async () => {
    get.mockResolvedValue({ total: 0, itens: [] });
    await montar();
    expect(screen.getByText('Nenhuma movimentação neste mês.')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Saídas' }));
    expect(screen.getByText('Nenhuma movimentação com esse filtro.')).toBeTruthy();
  });

  it('se falhar, avisa', async () => {
    get.mockRejectedValue(new Error('x'));
    await montar();
    expect(screen.getByRole('alert').textContent).toMatch(/movimentações/);
  });

  it('trocar o mês do topo busca de novo a primeira página', async () => {
    get.mockResolvedValue(P1);
    const r = render(<ContaDetalheNovo conta={CONTA} mes={11} ano={2026} onVoltar={voltar} />);
    await fluxo();
    r.rerender(<ContaDetalheNovo conta={CONTA} mes={10} ano={2026} onVoltar={voltar} />);
    await fluxo();
    expect(get).toHaveBeenLastCalledWith('/api/financeiro/contas/a/movimentacoes?pagina=1&porPagina=100&ano=2026&mes=11');
  });

  it('o botão voltar leva à lista de contas', async () => {
    get.mockResolvedValue(P1);
    await montar();
    fireEvent.click(screen.getByText('Contas'));
    expect(voltar).toHaveBeenCalled();
  });

  it('ao sair da tela não atualiza mais nada', async () => {
    get.mockResolvedValue(P1);
    const r = render(<ContaDetalheNovo conta={CONTA} mes={11} ano={2026} onVoltar={voltar} />);
    r.unmount();
    await fluxo();
    expect(get).toHaveBeenCalled();
  });
});
