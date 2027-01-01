// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LinhaArrastavel } from './LinhaArrastavel';

afterEach(cleanup);

const montar = (onAcionar = vi.fn(), onToque = vi.fn()) => {
  render(<LinhaArrastavel acao={{ rotulo: 'Excluir', onAcionar }}><button type="button" onClick={onToque}>Conteúdo</button></LinhaArrastavel>);
  return { onAcionar, onToque, frente: screen.getByText('Conteúdo').parentElement as HTMLElement };
};
const arrastar = (el: HTMLElement, de: number, ate: number, y = 0) => {
  fireEvent.touchStart(el, { touches: [{ clientX: de, clientY: y }] });
  fireEvent.touchMove(el, { touches: [{ clientX: ate, clientY: y }] });
  fireEvent.touchEnd(el);
};
const aberta = (frente: HTMLElement) => frente.style.transform === 'translateX(-88px)';

describe('LinhaArrastavel', () => {
  it('sem ação mostra só o conteúdo, sem botão atrás', () => {
    render(<LinhaArrastavel acao={null}><button type="button">Só conteúdo</button></LinhaArrastavel>);
    expect(screen.getByText('Só conteúdo')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Excluir' })).toBeNull();
  });

  it('o botão começa escondido (fora do alcance de leitor de tela e do teclado)', () => {
    montar();
    const botao = screen.getByText('Excluir', { selector: 'button' });
    expect(botao.getAttribute('tabindex')).toBe('-1');
    expect(botao.closest('[aria-hidden="true"]')).toBeTruthy();
  });

  it('arrastar para a esquerda além da metade abre e mostra o botão', () => {
    const { frente } = montar();
    arrastar(frente, 300, 230);
    expect(aberta(frente)).toBe(true);
    const botao = screen.getByRole('button', { name: 'Excluir' });
    expect(botao.getAttribute('tabindex')).toBe('0');
  });

  it('arrastar pouco volta ao lugar', () => {
    const { frente } = montar();
    arrastar(frente, 300, 280);
    expect(aberta(frente)).toBe(false);
    expect(frente.style.transform).toBe('translateX(0px)');
  });

  it('rolar a lista para cima/baixo não abre', () => {
    const { frente } = montar();
    arrastar(frente, 300, 270, 120);
    expect(aberta(frente)).toBe(false);
  });

  it('o botão aciona a ação e fecha a linha', () => {
    const { frente, onAcionar } = montar();
    arrastar(frente, 300, 200);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(onAcionar).toHaveBeenCalledTimes(1);
    expect(aberta(frente)).toBe(false);
  });

  it('com a linha aberta, tocar no conteúdo só fecha (não abre os detalhes)', () => {
    const { frente, onToque } = montar();
    arrastar(frente, 300, 200);
    fireEvent.click(screen.getByText('Conteúdo'));   // o clique de soltar o mouse depois de arrastar: engolido
    expect(aberta(frente)).toBe(true);
    fireEvent.click(screen.getByText('Conteúdo'));   // toque de verdade: só fecha
    expect(onToque).not.toHaveBeenCalled();
    expect(aberta(frente)).toBe(false);
    fireEvent.click(screen.getByText('Conteúdo'));   // linha fechada: abre normalmente
    expect(onToque).toHaveBeenCalledTimes(1);
  });

  it('depois de arrastar, o toque que solta o dedo não conta como clique', () => {
    const { frente, onToque } = montar();
    arrastar(frente, 300, 280);   // arrasto pequeno que volta
    fireEvent.click(screen.getByText('Conteúdo'));
    expect(onToque).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Conteúdo'));
    expect(onToque).toHaveBeenCalledTimes(1);
  });

  it('um toque simples (sem arrastar) abre o conteúdo normalmente', () => {
    const { frente, onToque } = montar();
    fireEvent.touchStart(frente, { touches: [{ clientX: 100, clientY: 0 }] });
    fireEvent.touchEnd(frente);
    fireEvent.click(screen.getByText('Conteúdo'));
    expect(onToque).toHaveBeenCalledTimes(1);
  });

  it('também funciona com o mouse (computador em tela pequena)', () => {
    const { frente } = montar();
    fireEvent.mouseDown(frente, { clientX: 300, clientY: 0 });
    fireEvent.mouseMove(frente, { clientX: 200, clientY: 0 });
    fireEvent.mouseUp(frente);
    expect(aberta(frente)).toBe(true);
  });

  it('mouse: mover sem apertar o botão não faz nada', () => {
    const { frente } = montar();
    fireEvent.mouseMove(frente, { clientX: 100, clientY: 0 });
    expect(aberta(frente)).toBe(false);
  });

  it('tocar fora da linha aberta fecha', () => {
    const { frente } = montar();
    arrastar(frente, 300, 200);
    fireEvent.mouseDown(document.body);
    expect(aberta(frente)).toBe(false);
  });

  it('arrastar para a direita com a linha aberta fecha', () => {
    const { frente } = montar();
    arrastar(frente, 300, 200);
    arrastar(frente, 100, 190);
    expect(aberta(frente)).toBe(false);
  });
});
