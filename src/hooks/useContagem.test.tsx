// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useContagem } from './useContagem';

let agora = 0;
let fila: Array<(t: number) => void> = [];
function passar(ms: number) {
  agora += ms;
  const f = fila; fila = [];
  act(() => { f.forEach(cb => cb(agora)); });
}

function Teste({ valor, duracao }: { valor: number; duracao?: number }) {
  const v = useContagem(valor, duracao);
  return <span data-testid="v">{v.toFixed(2)}</span>;
}
const lido = (c: HTMLElement) => c.querySelector('[data-testid=v]')!.textContent;

beforeEach(() => {
  agora = 0; fila = [];
  vi.spyOn(performance, 'now').mockImplementation(() => agora);
  vi.stubGlobal('requestAnimationFrame', (cb: (t: number) => void) => { fila.push(cb); return fila.length; });
  vi.stubGlobal('cancelAnimationFrame', () => { fila = []; });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('useContagem', () => {
  it('mostra o valor direto na primeira vez, sem animar', () => {
    const { container } = render(<Teste valor={100} />);
    expect(lido(container)).toBe('100.00');
    expect(fila.length).toBe(0);
  });

  it('ao mudar, conta até o novo valor e termina exatamente nele', () => {
    const { container, rerender } = render(<Teste valor={100} duracao={700} />);
    rerender(<Teste valor={200} duracao={700} />);
    passar(10);
    const meio = parseFloat(lido(container)!);
    expect(meio).toBeGreaterThan(100);
    expect(meio).toBeLessThan(200);
    passar(800);
    expect(lido(container)).toBe('200.00');
  });

  it('funciona para baixo', () => {
    const { container, rerender } = render(<Teste valor={500} />);
    rerender(<Teste valor={300} />);
    passar(10);
    expect(parseFloat(lido(container)!)).toBeLessThan(500);
    passar(900);
    expect(lido(container)).toBe('300.00');
  });

  it('se o valor muda no meio da contagem, recomeça do ponto em que estava', () => {
    const { container, rerender } = render(<Teste valor={0} />);
    rerender(<Teste valor={100} />);
    passar(200);
    const parcial = parseFloat(lido(container)!);
    rerender(<Teste valor={0} />);
    passar(10);
    expect(parseFloat(lido(container)!)).toBeLessThanOrEqual(parcial);
    passar(900);
    expect(lido(container)).toBe('0.00');
  });

  it('com "reduzir movimento" ligado troca na hora', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { container, rerender } = render(<Teste valor={10} />);
    rerender(<Teste valor={99} />);
    expect(lido(container)).toBe('99.00');
  });

  it('cancela a animação ao desmontar', () => {
    const { rerender, unmount } = render(<Teste valor={1} />);
    rerender(<Teste valor={2} />);
    expect(fila.length).toBe(1);
    unmount();
    expect(fila.length).toBe(0);
  });
});
