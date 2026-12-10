// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aplicarAlturaCss, useAlturaCss } from './useAlturaCss';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function Barra({ tela }: { tela: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useAlturaCss(ref, '--fm-barra-h', tela);
  return <div data-testid="pai"><div ref={ref} data-testid="barra" /></div>;
}

describe('aplicarAlturaCss', () => {
  it('grava a altura do elemento na variável CSS do pai', () => {
    const pai = document.createElement('div');
    const filho = document.createElement('div');
    pai.appendChild(filho);
    Object.defineProperty(filho, 'offsetHeight', { value: 132 });
    aplicarAlturaCss(filho, '--fm-barra-h');
    expect(pai.style.getPropertyValue('--fm-barra-h')).toBe('132px');
  });

  it('sem elemento ou sem pai não faz nada', () => {
    expect(() => aplicarAlturaCss(null, '--x')).not.toThrow();
    expect(() => aplicarAlturaCss(document.createElement('div'), '--x')).not.toThrow();
  });
});

describe('useAlturaCss', () => {
  it('aplica a altura ao montar e observa mudanças de tamanho (e para de observar ao sair)', () => {
    const observar = vi.fn();
    const desligar = vi.fn();
    let aoMudar: () => void = () => {};
    vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { aoMudar = cb; } observe = observar; disconnect = desligar; });
    const proto = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    let altura = 90;
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => altura });

    const { getByTestId, unmount } = render(<Barra tela="pagar" />);
    expect(getByTestId('pai').style.getPropertyValue('--fm-barra-h')).toBe('90px');
    expect(observar).toHaveBeenCalledTimes(1);

    altura = 140;
    aoMudar();
    expect(getByTestId('pai').style.getPropertyValue('--fm-barra-h')).toBe('140px');

    unmount();
    expect(desligar).toHaveBeenCalled();
    if (proto) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', proto);
  });

  it('sem ResizeObserver só aplica a altura uma vez', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const { getByTestId } = render(<Barra tela="receber" />);
    expect(getByTestId('pai').style.getPropertyValue('--fm-barra-h')).toBe('0px');
  });
});
