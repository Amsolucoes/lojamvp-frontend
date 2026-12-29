// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NumeroAnimado } from './NumeroAnimado';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const limpo = (t: string | null | undefined) => (t ?? '').replace(/\s/g, ' ');

describe('NumeroAnimado', () => {
  it('mostra o valor em reais e uma cópia para leitores de tela', () => {
    const { container } = render(<NumeroAnimado valor={1234.5} />);
    expect(limpo(container.querySelector('[aria-hidden=true]')?.textContent)).toBe('R$ 1.234,50');
    expect(limpo(container.querySelector('.sr-only')?.textContent)).toBe('R$ 1.234,50');
    expect(container.querySelector('.num-contando')).toBeNull();
  });

  it('aceita outro formato e classe extra', () => {
    const { container } = render(<NumeroAnimado valor={3} formato={n => `${n.toFixed(0)} itens`} className="destaque" />);
    expect(container.querySelector('.destaque')).toBeTruthy();
    expect(container.querySelector('.sr-only')?.textContent).toBe('3 itens');
  });

  it('marca como "contando" enquanto o número se move', () => {
    const fila: Array<(t: number) => void> = [];
    vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => { fila.push(cb); return fila.length; });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    const { container, rerender } = render(<NumeroAnimado valor={100} />);
    rerender(<NumeroAnimado valor={500} />);
    expect(fila.length).toBe(1);
    fila[0](performance.now() + 5);   // primeiro quadro: ainda no meio do caminho
    expect(container.querySelector('.num-contando')).toBeTruthy();
  });
});
