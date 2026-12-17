// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MiniaturaProduto } from './MiniaturaProduto';

afterEach(cleanup);

describe('MiniaturaProduto', () => {
  it('com foto mostra a miniatura com carregamento preguiçoso', () => {
    render(<MiniaturaProduto miniUrl="https://r2/mini.webp" nome="Camisa" />);
    const img = screen.getByAltText('Camisa') as HTMLImageElement;
    expect(img.src).toBe('https://r2/mini.webp');
    expect(img.getAttribute('loading')).toBe('lazy');
  });

  it('sem foto mostra o ícone neutro, ocupando o mesmo espaço', () => {
    const { container } = render(<MiniaturaProduto nome="Camisa" tamanho={48} />);
    const vazia = container.querySelector('.foto-mini-vazia') as HTMLElement;
    expect(vazia).not.toBeNull();
    expect(vazia.style.width).toBe('48px');
  });

  it('se a imagem não carregar, volta para o ícone', () => {
    const { container } = render(<MiniaturaProduto miniUrl="https://r2/quebrada.webp" nome="Camisa" />);
    fireEvent.error(screen.getByAltText('Camisa'));
    expect(container.querySelector('.foto-mini-vazia')).not.toBeNull();
  });

  it('ampliável: clicar abre a foto maior e fechar volta', () => {
    render(<MiniaturaProduto miniUrl="https://r2/mini.webp" fotoUrl="https://r2/media.webp" nome="Camisa" ampliavel />);
    fireEvent.click(screen.getByLabelText('Ver foto de Camisa'));
    const grande = screen.getAllByAltText('Camisa').find(i => (i as HTMLImageElement).src.includes('media.webp'));
    expect(grande).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Fechar foto'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('não ampliável: não vira botão', () => {
    render(<MiniaturaProduto miniUrl="https://r2/mini.webp" nome="Camisa" />);
    expect(screen.queryByLabelText('Ver foto de Camisa')).toBeNull();
  });
});
