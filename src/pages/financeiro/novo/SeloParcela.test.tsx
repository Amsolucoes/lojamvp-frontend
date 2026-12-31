// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SeloParcela } from './SeloParcela';

afterEach(cleanup);

describe('SeloParcela', () => {
  it('mostra "2/5" e descreve por extenso para quem usa leitor de tela', () => {
    render(<SeloParcela parcela="2/5" />);
    const selo = screen.getByLabelText('Parcela 2 de 5');
    expect(selo.textContent).toBe('2/5');
    expect(selo.getAttribute('title')).toBe('Parcela 2 de 5');
  });
  it('sem parcela não mostra nada', () => {
    const { container } = render(<SeloParcela parcela={null} />);
    expect(container.innerHTML).toBe('');
  });
  it('texto fora do formato n/t aparece como veio', () => {
    render(<SeloParcela parcela="x" />);
    expect(screen.getByLabelText('Parcela x').textContent).toBe('x');
  });
});
