// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AvaliacaoDaEstadia } from './AvaliacaoDaEstadia';

afterEach(cleanup);
const avaliacao = { nota: 4, comentario: 'Lugar lindo, voltaremos!', criadoEm: '2026-12-26T15:00:00' };

function montar(over: Partial<Parameters<typeof AvaliacaoDaEstadia>[0]> = {}) {
  const props = { avaliacao: null, status: 'confirmada', dataFim: '2026-12-24T00:00:00', hoje: '2026-12-28', onCopiarLink: vi.fn(), ...over };
  const r = render(<AvaliacaoDaEstadia {...props} />);
  return { props, ...r };
}

describe('AvaliacaoDaEstadia', () => {
  it('mostra nota, estrelas, data e comentário quando o cliente avaliou', () => {
    montar({ avaliacao });
    expect(screen.getByText('Avaliação do cliente')).toBeTruthy();
    expect(screen.getByLabelText('Nota 4 de 5').textContent).toContain('★★★★☆');
    expect(screen.getByText('4/5')).toBeTruthy();
    expect(screen.getByText('Lugar lindo, voltaremos!', { exact: false })).toBeTruthy();
    expect(screen.queryByText('Copiar link de avaliação', { exact: false })).toBeNull();
  });

  it('avaliação sem comentário avisa que não há comentário', () => {
    montar({ avaliacao: { ...avaliacao, comentario: null } });
    expect(screen.getByText('Sem comentário.')).toBeTruthy();
  });

  it('mostra a avaliação mesmo se a reserva não estiver mais confirmada', () => {
    montar({ avaliacao, status: 'cancelada' });
    expect(screen.getByText('Avaliação do cliente')).toBeTruthy();
  });

  it('sem avaliação e estadia terminada: lembra e oferece copiar o link', () => {
    const { props } = montar();
    expect(screen.getByText('Cliente ainda não avaliou a estadia.')).toBeTruthy();
    fireEvent.click(screen.getByText('Copiar link de avaliação', { exact: false }));
    expect(props.onCopiarLink).toHaveBeenCalledTimes(1);
  });

  it('sem avaliação mas estadia ainda não terminou: não mostra nada', () => {
    const { container } = montar({ dataFim: '2027-01-05T00:00:00' });
    expect(container.firstChild).toBeNull();
  });

  it('sem avaliação em reserva não confirmada: não mostra nada', () => {
    const { container } = montar({ status: 'pendente_pagamento' });
    expect(container.firstChild).toBeNull();
  });

  it('avaliacao undefined (API antiga) também se comporta como sem avaliação', () => {
    montar({ avaliacao: undefined });
    expect(screen.getByText('Cliente ainda não avaliou a estadia.')).toBeTruthy();
  });
});
