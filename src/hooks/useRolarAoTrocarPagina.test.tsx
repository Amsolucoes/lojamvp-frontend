// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRolarAoTrocarPagina } from './useRolarAoTrocarPagina';

const rolar = vi.fn();

beforeEach(() => {
  rolar.mockReset();
  Element.prototype.scrollIntoView = rolar;
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => { cb(); return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function Lista({ pagina, comAncora = true }: { pagina: number; comAncora?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useRolarAoTrocarPagina(pagina, ref);
  return comAncora ? <div ref={ref} data-testid="ancora" /> : <div />;
}

describe('useRolarAoTrocarPagina', () => {
  it('não rola ao abrir a tela', () => {
    render(<Lista pagina={1} />);
    expect(rolar).not.toHaveBeenCalled();
  });

  it('rola para o início da lista quando a página muda, sem animação', () => {
    const { rerender } = render(<Lista pagina={1} />);
    rerender(<Lista pagina={2} />);
    expect(rolar).toHaveBeenCalledTimes(1);
    expect(rolar).toHaveBeenCalledWith({ block: 'start' });
    rerender(<Lista pagina={3} />);
    expect(rolar).toHaveBeenCalledTimes(2);
  });

  it('re-renderizar na mesma página não rola de novo', () => {
    const { rerender } = render(<Lista pagina={2} />);
    rerender(<Lista pagina={2} />);
    expect(rolar).not.toHaveBeenCalled();
  });

  it('sem âncora na tela não quebra', () => {
    const { rerender } = render(<Lista pagina={1} comAncora={false} />);
    expect(() => rerender(<Lista pagina={2} comAncora={false} />)).not.toThrow();
    expect(rolar).not.toHaveBeenCalled();
  });

  it('se a página muda de novo antes do quadro, cancela a rolagem pendente', () => {
    const cancelar = vi.fn();
    vi.stubGlobal('requestAnimationFrame', () => 7);
    vi.stubGlobal('cancelAnimationFrame', cancelar);
    const { rerender } = render(<Lista pagina={1} />);
    rerender(<Lista pagina={2} />);
    rerender(<Lista pagina={3} />);
    expect(cancelar).toHaveBeenCalledWith(7);
  });
});
