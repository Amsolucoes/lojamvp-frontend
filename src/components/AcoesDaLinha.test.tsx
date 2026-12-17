// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AcoesDaLinha } from './AcoesDaLinha';

afterEach(cleanup);

describe('AcoesDaLinha', () => {
  it('mostra Editar e Excluir sempre, com o nome do item para leitor de tela', () => {
    render(<AcoesDaLinha nome="Camisa Polo" onEditar={() => {}} onExcluir={() => {}} />);
    expect(screen.getByRole('button', { name: 'Editar Camisa Polo' }).textContent).toContain('Editar');
    expect(screen.getByRole('button', { name: 'Excluir Camisa Polo' }).textContent).toContain('Excluir');
  });

  it('chama a ação certa em cada botão', () => {
    const onEditar = vi.fn(); const onExcluir = vi.fn();
    render(<AcoesDaLinha nome="Tênis" onEditar={onEditar} onExcluir={onExcluir} />);
    fireEvent.click(screen.getByLabelText('Editar Tênis'));
    expect(onEditar).toHaveBeenCalledTimes(1); expect(onExcluir).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Excluir Tênis'));
    expect(onExcluir).toHaveBeenCalledTimes(1);
  });

  it('a variante do cartão usa a classe própria (botões largos)', () => {
    const { container } = render(<AcoesDaLinha nome="X" variante="cartao" onEditar={() => {}} onExcluir={() => {}} />);
    expect(container.querySelector('.acoes-cartao')).not.toBeNull();
  });
});
