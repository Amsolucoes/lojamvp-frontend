// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KitItensEditor } from './KitItensEditor';

const candidatos = [
  { id: 'a', nome: 'Brinco', precoVenda: 30, estoque: 10 },
  { id: 'b', nome: 'Colar', precoVenda: 60, estoque: 3 },
];

function montar(itens = [{ produtoId: 'a', quantidade: 2 }, { produtoId: 'b', quantidade: 1 }], estoqueVirtual = 3) {
  const onChange = vi.fn();
  render(<KitItensEditor itens={itens} onChange={onChange} candidatos={candidatos} nomeDe={id => (id === 'velho' ? 'Anel antigo' : undefined)} estoqueVirtual={estoqueVirtual} />);
  return onChange;
}

afterEach(cleanup);

describe('KitItensEditor', () => {
  it('mostra uma linha por item com produto, quantidade e o estoque virtual', () => {
    montar();

    expect((screen.getByLabelText('Produto do item 1') as HTMLSelectElement).value).toBe('a');
    expect((screen.getByLabelText('Quantidade do item 1') as HTMLInputElement).value).toBe('2');
    expect((screen.getByLabelText('Produto do item 2') as HTMLSelectElement).value).toBe('b');
    expect(screen.getAllByText(/Brinco — .*30,00.* \(10 em estoque\)/)).toHaveLength(2);
    expect(screen.getByText('3 kit(s)')).toBeTruthy();
  });

  it('adiciona uma linha vazia', () => {
    const onChange = montar();

    fireEvent.click(screen.getByText('Adicionar item'));

    expect(onChange).toHaveBeenCalledWith([{ produtoId: 'a', quantidade: 2 }, { produtoId: 'b', quantidade: 1 }, { produtoId: '', quantidade: 1 }]);
  });

  it('remove a linha escolhida', () => {
    const onChange = montar();

    fireEvent.click(screen.getByLabelText('Remover item 1'));

    expect(onChange).toHaveBeenCalledWith([{ produtoId: 'b', quantidade: 1 }]);
  });

  it('troca o produto e a quantidade da linha', () => {
    const onChange = montar();

    fireEvent.change(screen.getByLabelText('Produto do item 2'), { target: { value: 'a' } });
    expect(onChange).toHaveBeenLastCalledWith([{ produtoId: 'a', quantidade: 2 }, { produtoId: 'a', quantidade: 1 }]);

    fireEvent.change(screen.getByLabelText('Quantidade do item 1'), { target: { value: '4' } });
    expect(onChange).toHaveBeenLastCalledWith([{ produtoId: 'a', quantidade: 4 }, { produtoId: 'b', quantidade: 1 }]);
  });

  it('mantém na lista um item que já não é candidato (inativado) com o nome dele, ou "Produto" se não achar', () => {
    montar([{ produtoId: 'velho', quantidade: 1 }, { produtoId: 'sumiu', quantidade: 1 }]);

    expect(screen.getByText('Anel antigo')).toBeTruthy();
    expect(screen.getByText('Produto')).toBeTruthy();
    expect((screen.getByLabelText('Produto do item 1') as HTMLSelectElement).value).toBe('velho');
  });

  it('linha ainda sem produto não cria opção extra: só "Escolha" e os candidatos', () => {
    montar([{ produtoId: '', quantidade: 1 }]);

    const opcoes = Array.from((screen.getByLabelText('Produto do item 1') as HTMLSelectElement).options).map(o => o.value);
    expect(opcoes).toEqual(['', 'a', 'b']);
  });

  it('sem itens mostra só o botão de adicionar', () => {
    montar([], 0);

    expect(screen.queryByLabelText('Produto do item 1')).toBeNull();
    expect(screen.getByText('0 kit(s)')).toBeTruthy();
  });
});
