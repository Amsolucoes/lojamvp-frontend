// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const recarregar = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock('../../services/api', () => ({ api }));
vi.mock('../../context/AppContext', () => ({ useApp: () => ({ recarregar }) }));

import { ToastProvider } from '../../context/ToastContext';
import { VendasExcluidas } from './VendasExcluidas';

const item = (o: object) => ({ id: 'i1', produtoId: 'p1', nomeProduto: 'Bolsa', codigoBarras: '789', quantidade: 1, precoUnitario: 50, subtotal: 50,
  ehServico: false, cancelado: false, canceladoEm: null, canceladoPorNome: null, produtoExiste: true, podeRestaurar: false, motivoNaoRestaura: null, ...o });
const venda = (o: object) => ({ id: 'aaaaaaaa-1111', situacao: 'excluida', criadaEm: '2026-11-10T12:00:00Z', nomeCliente: 'Ana', total: 50, desconto: 0, totalFinal: 50,
  formaPagamento: 'pix', formasPagamento: '[{"forma":"pix","valor":50}]', excluidaEm: '2026-12-01T12:00:00Z', excluidaPorNome: 'Dona Maria',
  podeRestaurar: true, motivoNaoRestaura: null, itens: [item({})], ...o });

function Destino() { const l = useLocation(); return <div>produtos: {JSON.stringify((l.state as any)?.novoProduto)}</div>; }
function montar() {
  render(<ToastProvider><MemoryRouter initialEntries={['/fluxo']}><Routes>
    <Route path="/fluxo" element={<VendasExcluidas />} /><Route path="/produtos" element={<Destino />} />
  </Routes></MemoryRouter></ToastProvider>);
}

let resposta: { itens: unknown[]; total: number; pagina: number; tamanho: number };
beforeEach(() => {
  api.get.mockReset(); api.post.mockReset(); recarregar.mockClear();
  resposta = { itens: [venda({})], total: 1, pagina: 1, tamanho: 10 };
  api.get.mockImplementation(async () => resposta);
});
afterEach(cleanup);

describe('VendasExcluidas', () => {
  it('mostra quem excluiu, quando, o que era a venda e restaura', async () => {
    montar();

    await screen.findByText(/excluída em 01\/12\/2026.* por Dona Maria/);
    expect(screen.getByText('Venda excluída')).toBeTruthy();
    expect(screen.getByText(/Bolsa ×1/)).toBeTruthy();
    api.post.mockResolvedValue({ mensagem: 'Venda restaurada. O estoque e o caixa foram refeitos como estavam.' });
    fireEvent.click(screen.getByText('Restaurar venda'));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/vendas/aaaaaaaa-1111/restaurar', {}));
    await waitFor(() => expect(recarregar).toHaveBeenCalledWith(true));
  });

  it('Restaurar fica desabilitado com o motivo quando o produto não existe, e dá atalho para recriar o produto com os dados guardados', async () => {
    resposta = { itens: [venda({ podeRestaurar: false, motivoNaoRestaura: 'O produto "Camisa" não existe mais. Recrie o produto para restaurar.',
      itens: [item({ nomeProduto: 'Camisa (M / Azul)', produtoId: null, produtoExiste: false, precoUnitario: 59.9, subtotal: 59.9 })] })], total: 1, pagina: 1, tamanho: 10 };
    montar();

    await screen.findByText(/não existe mais/);
    expect((screen.getByText('Restaurar venda').closest('button') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText('Recriar produto "Camisa"'));

    await screen.findByText(/produtos: .*"nome":"Camisa".*"codigoBarras":"789".*"precoVenda":59.9/);
  });

  it('item cancelado: mostra o selo, quem e quando, e restaura só o item', async () => {
    resposta = { itens: [venda({ situacao: 'item_cancelado', excluidaEm: null, excluidaPorNome: null, podeRestaurar: false,
      itens: [item({ id: 'a', nomeProduto: 'Colar', cancelado: true, canceladoEm: '2026-12-03T15:00:00Z', canceladoPorNome: 'Maria', podeRestaurar: true }), item({ id: 'b' })] })], total: 1, pagina: 1, tamanho: 10 };
    montar();

    await screen.findByText('Item cancelado');
    expect(screen.getByText(/Cancelado em 0[23]\/12 por Maria/)).toBeTruthy();
    api.post.mockResolvedValue({ mensagem: 'Item restaurado.' });
    fireEvent.click(screen.getByText('Restaurar item'));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/vendas/aaaaaaaa-1111/itens/a/restaurar', {}));
  });

  it('filtra por período e pesquisa e mostra a lista vazia', async () => {
    resposta = { itens: [], total: 0, pagina: 1, tamanho: 10 };
    montar();
    await screen.findByText(/Nenhuma venda excluída ou com item cancelado\./);

    fireEvent.change(screen.getByPlaceholderText(/Ex\.: camisa/), { target: { value: 'camisa' } });
    fireEvent.click(screen.getByText('Filtrar'));

    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith(expect.stringContaining('busca=camisa')));
    await screen.findByText(/para este filtro/);
  });
});
