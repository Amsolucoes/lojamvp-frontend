// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PaginacaoCompacta, rotuloDeLancamentos } from './PaginacaoCompacta';

afterEach(cleanup);

describe('rotuloDeLancamentos', () => {
  it('trata zero, um e vários', () => {
    expect(rotuloDeLancamentos(0)).toBe('Nenhum lançamento');
    expect(rotuloDeLancamentos(1)).toBe('1 lançamento');
    expect(rotuloDeLancamentos(70)).toBe('70 lançamentos');
  });
});

describe('PaginacaoCompacta', () => {
  it('com uma página só mostra o total, sem botões', () => {
    render(<PaginacaoCompacta total={5} pagina={1} totalPaginas={1} onPagina={vi.fn()} />);
    expect(screen.getByText('5 lançamentos')).toBeTruthy();
    expect(screen.queryByText('Próxima')).toBeNull();
  });

  it('na primeira página o Anterior fica desligado e o Próxima avança', () => {
    const aoMudar = vi.fn();
    render(<PaginacaoCompacta total={70} pagina={1} totalPaginas={4} onPagina={aoMudar} />);
    expect(screen.getByText('1 / 4')).toBeTruthy();
    expect((screen.getByText('Anterior') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText('Próxima'));
    expect(aoMudar).toHaveBeenCalledWith(2);
  });

  it('na última página o Próxima fica desligado e o Anterior volta', () => {
    const aoMudar = vi.fn();
    render(<PaginacaoCompacta total={70} pagina={4} totalPaginas={4} onPagina={aoMudar} />);
    expect((screen.getByText('Próxima') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText('Anterior'));
    expect(aoMudar).toHaveBeenCalledWith(3);
  });
});
