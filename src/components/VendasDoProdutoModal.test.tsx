// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../services/api', () => ({ api }));

import { ToastProvider } from '../context/ToastContext';
import { VendasDoProdutoModal } from './VendasDoProdutoModal';

const linha = (n: number) => ({
  vendaId: `venda-${n}`, criadaEm: '2026-11-10T12:00:00Z', nomeCliente: `Cliente ${n}`, formaPagamento: 'pix', totalFinal: 100,
  itemId: `item-${n}`, nomeProduto: 'Bolsa', quantidade: 1, precoUnitario: 50, subtotal: 50,
  itensAtivos: n === 3 ? 1 : 2, podeCancelarItem: n !== 3, motivoNaoCancelaItem: n === 3 ? 'Este é o único item da venda. Exclua a venda inteira.' : null,
});

let total = 3;
function montar(extra: Partial<{ onExcluirProduto: () => Promise<void>; onResolvido: () => void }> = {}) {
  const onExcluirProduto = extra.onExcluirProduto ?? vi.fn().mockResolvedValue(undefined);
  const onResolvido = extra.onResolvido ?? vi.fn();
  const onFechar = vi.fn();
  render(<ToastProvider><VendasDoProdutoModal produtoId="prod" produtoNome="Bolsa" onFechar={onFechar} onResolvido={onResolvido} onExcluirProduto={onExcluirProduto} /></ToastProvider>);
  return { onExcluirProduto, onResolvido, onFechar };
}

beforeEach(() => {
  total = 3;
  api.get.mockReset();
  api.post.mockReset();
  api.get.mockImplementation(async () => ({ itens: total === 0 ? [] : [1, 2, 3].slice(0, total).map(linha), total, pagina: 1, tamanho: 10 }));
});
afterEach(cleanup);

describe('VendasDoProdutoModal', () => {
  it('lista as vendas, bloqueia "Cancelar item" quando é o único item e deixa o produto sem poder ser excluído', async () => {
    montar();

    await screen.findByText(/Cliente 1/);
    expect(screen.getAllByText('Excluir venda')).toHaveLength(3);
    const cancelar = screen.getAllByText('Cancelar item') as HTMLButtonElement[];
    expect(cancelar.map(b => b.disabled)).toEqual([false, false, true]);
    expect(cancelar[2].title).toBe('Este é o único item da venda. Exclua a venda inteira.');
    expect((screen.getByText('Excluir o produto') as HTMLButtonElement).disabled).toBe(true);
  });

  it('seleciona todas e exclui em lote depois de confirmar', async () => {
    const { onResolvido } = montar();
    await screen.findByText(/Cliente 1/);

    fireEvent.click(screen.getByLabelText('Selecionar todas desta página'));
    expect(screen.getByText('3 venda(s) selecionada(s)')).toBeTruthy();

    api.post.mockResolvedValue({ resultados: ['venda-1', 'venda-2', 'venda-3'].map(vendaId => ({ vendaId, sucesso: true, mensagem: 'Venda excluída.' })) });
    total = 0;
    fireEvent.click(screen.getByText('Excluir vendas selecionadas'));
    expect(screen.getByText(/Excluir estas 3 vendas\?/)).toBeTruthy();   // pede confirmação antes
    expect(api.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Sim, excluir'));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/vendas/lote/excluir', { vendaIds: ['venda-1', 'venda-2', 'venda-3'] }));
    await waitFor(() => expect(onResolvido).toHaveBeenCalled());
    await screen.findByText(/Nenhuma venda segura mais este produto/);
    expect((screen.getByText('Excluir o produto') as HTMLButtonElement).disabled).toBe(false);
  });

  it('cancelar o item de uma venda manda o produto junto e mostra o que não deu certo', async () => {
    montar();
    await screen.findByText(/Cliente 1/);

    api.post.mockResolvedValue({ resultados: [{ vendaId: 'venda-1', sucesso: false, mensagem: 'Não é possível cancelar o item: a comissão desta venda já foi paga.' }] });
    fireEvent.click(screen.getAllByText('Cancelar item')[0]);
    fireEvent.click(screen.getByText('Sim, cancelar o item'));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/vendas/lote/cancelar-item', { vendaIds: ['venda-1'], produtoId: 'prod' }));
    await screen.findByText(/a comissão desta venda já foi paga/);
  });

  it('com todas as vendas resolvidas conclui a exclusão do produto e fecha', async () => {
    total = 0;
    const { onExcluirProduto, onFechar } = montar();

    await screen.findByText(/Nenhuma venda segura mais este produto/);
    fireEvent.click(screen.getByText('Excluir o produto'));

    await waitFor(() => expect(onExcluirProduto).toHaveBeenCalled());
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
  });
});
