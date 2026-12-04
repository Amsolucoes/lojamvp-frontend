// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ItensDaVenda } from './ItensDaVenda';
import type { ItemVenda } from '../types';

afterEach(cleanup);

const ativo: ItemVenda = { id: 'a', produtoId: 'p1', nomeProduto: 'Bolsa', quantidade: 2, precoUnitario: 50, subtotal: 100 };
const cancelado: ItemVenda = { id: 'b', produtoId: 'p2', nomeProduto: 'Colar', quantidade: 1, precoUnitario: 40, subtotal: 40,
  cancelado: true, canceladoEm: '2026-12-03T15:00:00Z', canceladoPorNome: 'Maria' };

describe('ItensDaVenda', () => {
  it('item cancelado fica riscado em vermelho, com o selo Cancelado, o dia e quem cancelou', () => {
    const { container } = render(<ItensDaVenda itens={[ativo, cancelado]} formatarQtd={i => String(i.quantidade)} />);

    expect(screen.getByText('Cancelado')).toBeTruthy();
    expect(screen.getByText(/Cancelado em 0[23]\/12 por Maria/)).toBeTruthy();
    const linhas = container.querySelectorAll('.item-venda');
    expect(linhas[0].classList.contains('item-venda-cancelado')).toBe(false);
    expect(linhas[1].classList.contains('item-venda-cancelado')).toBe(true);
    expect(screen.queryAllByText('Cancelado')).toHaveLength(1);   // o item ativo não tem selo
  });

  it('só mostra o botão de cancelar nos itens ativos que podem ser cancelados', () => {
    const aoCancelar = vi.fn();
    render(<ItensDaVenda itens={[ativo, cancelado]} formatarQtd={i => String(i.quantidade)} onCancelar={aoCancelar} podeCancelar={() => true} />);

    const botoes = screen.getAllByTitle('Cancelar só este item (a venda continua)');
    expect(botoes).toHaveLength(1);   // o cancelado não tem
    fireEvent.click(botoes[0]);
    expect(aoCancelar).toHaveBeenCalledWith(ativo);
  });

  it('sem permissão de cancelar (ex.: único item) o botão some', () => {
    render(<ItensDaVenda itens={[ativo]} formatarQtd={i => String(i.quantidade)} onCancelar={vi.fn()} podeCancelar={() => false} />);
    expect(screen.queryAllByTitle('Cancelar só este item (a venda continua)')).toHaveLength(0);
  });
});
