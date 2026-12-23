// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDestaqueTemporario } from './useDestaqueTemporario';

afterEach(() => { cleanup(); vi.useRealTimers(); });

function Lista({ duracaoMs }: { duracaoMs?: number }) {
  const { chaveDestacada, destacar } = useDestaqueTemporario(duracaoMs);
  return (
    <div>
      <button onClick={() => destacar('a')}>destacar a</button>
      <button onClick={() => destacar('b')}>destacar b</button>
      <span data-testid="a" data-destacado={chaveDestacada === 'a'} />
      <span data-testid="b" data-destacado={chaveDestacada === 'b'} />
    </div>
  );
}

describe('useDestaqueTemporario', () => {
  it('nada destacado antes de chamar destacar()', () => {
    render(<Lista />);
    expect(screen.getByTestId('a').dataset.destacado).toBe('false');
    expect(screen.getByTestId('b').dataset.destacado).toBe('false');
  });

  it('destaca a chave escolhida e some sozinho depois da duração', () => {
    vi.useFakeTimers();
    render(<Lista duracaoMs={1000} />);

    fireEvent.click(screen.getByText('destacar a'));
    expect(screen.getByTestId('a').dataset.destacado).toBe('true');

    act(() => { vi.advanceTimersByTime(999); });
    expect(screen.getByTestId('a').dataset.destacado).toBe('true');

    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.getByTestId('a').dataset.destacado).toBe('false');
  });

  it('destacar outra chave troca o destaque e reinicia o timer (não corta antes da hora)', () => {
    vi.useFakeTimers();
    render(<Lista duracaoMs={1000} />);

    fireEvent.click(screen.getByText('destacar a'));
    act(() => { vi.advanceTimersByTime(700); });
    fireEvent.click(screen.getByText('destacar b'));

    expect(screen.getByTestId('a').dataset.destacado).toBe('false');
    expect(screen.getByTestId('b').dataset.destacado).toBe('true');

    // Se o timer do "a" não tivesse sido cancelado, dispararia aqui e limparia o "b" cedo demais.
    act(() => { vi.advanceTimersByTime(300); });
    expect(screen.getByTestId('b').dataset.destacado).toBe('true');

    act(() => { vi.advanceTimersByTime(700); });
    expect(screen.getByTestId('b').dataset.destacado).toBe('false');
  });

  it('desmonta sem erro mesmo com o timer pendente', () => {
    vi.useFakeTimers();
    const { unmount } = render(<Lista duracaoMs={1000} />);
    fireEvent.click(screen.getByText('destacar a'));
    expect(() => unmount()).not.toThrow();
  });
});
