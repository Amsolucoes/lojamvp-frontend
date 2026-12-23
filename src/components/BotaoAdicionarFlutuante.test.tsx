// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BotaoAdicionarFlutuante } from './BotaoAdicionarFlutuante';

afterEach(cleanup);

function montar(onClick = () => {}) {
  const { container } = render(
    <div className="fm-content"><BotaoAdicionarFlutuante onClick={onClick} cor="red" rotulo="Nova conta a pagar" /></div>,
  );
  const rolagem = container.querySelector('.fm-content') as HTMLElement;
  const lugar = container.querySelector('.fm-fab-lugar') as HTMLElement;
  return { rolagem, lugar };
}

const retangulo = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

describe('BotaoAdicionarFlutuante', () => {
  it('no topo fica no lugar original (não flutua)', () => {
    montar();
    expect(screen.getByLabelText('Nova conta a pagar').className).not.toContain('fm-fab-flutuante');
  });

  it('ao rolar até o lugar original sair da tela, flutua; ao voltar ao topo, retorna', () => {
    const { rolagem, lugar } = montar();
    vi.spyOn(rolagem, 'getBoundingClientRect').mockReturnValue(retangulo(100, 800));
    const lugarRect = vi.spyOn(lugar, 'getBoundingClientRect');

    lugarRect.mockReturnValue(retangulo(40, 84)); // acima do topo da área de rolagem
    act(() => { fireEvent.scroll(rolagem); });
    expect(screen.getByLabelText('Nova conta a pagar').className).toContain('fm-fab-flutuante');

    lugarRect.mockReturnValue(retangulo(120, 164)); // voltou a ficar visível
    act(() => { fireEvent.scroll(rolagem); });
    expect(screen.getByLabelText('Nova conta a pagar').className).not.toContain('fm-fab-flutuante');
  });

  it('clicar chama a ação, também flutuando', () => {
    const onClick = vi.fn();
    montar(onClick);
    fireEvent.click(screen.getByLabelText('Nova conta a pagar'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('fora da área de rolagem do financeiro não quebra', () => {
    render(<BotaoAdicionarFlutuante onClick={() => {}} cor="green" rotulo="Nova conta a receber" />);
    expect(screen.getByLabelText('Nova conta a receber')).toBeTruthy();
  });
});
