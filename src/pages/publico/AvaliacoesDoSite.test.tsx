// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AvaliacoesDoSite } from './AvaliacoesDoSite';

const get = vi.fn();
vi.mock('../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));

beforeEach(() => { get.mockReset(); }); // chaves: o vitest chamaria a função devolvida como "limpeza"
afterEach(cleanup);

const item = (i: number, comentario: string | null = `Comentário ${i}`) => ({ nome: `Hóspede ${i} S.`, nota: 5, comentario, data: '2026-12-15T12:00:00' });

describe('AvaliacoesDoSite', () => {
  it('mostra média, total e só os 3 primeiros comentários, com botão para ver o resto', async () => {
    get.mockResolvedValue({ media: 4.8, total: 12, itens: [item(1), item(2), item(3), item(4), item(5)] });
    render(<AvaliacoesDoSite slug="minha-chacara" />);
    await screen.findByText('O que dizem nossos hóspedes');
    expect(get).toHaveBeenCalledWith('/api/publico/minha-chacara/chacara/avaliacoes');
    expect(screen.getByText('4,8')).toBeTruthy();
    expect(screen.getByText('12 avaliações')).toBeTruthy();
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getByText('Ver mais avaliações (2)')).toBeTruthy();
    fireEvent.click(screen.getByText('Ver mais avaliações (2)'));
    expect(screen.getAllByRole('article')).toHaveLength(5);
    expect(screen.queryByText(/Ver mais avaliações/)).toBeNull();
  });

  it('com poucos comentários não mostra o botão e exibe nome e mês', async () => {
    get.mockResolvedValue({ media: 5, total: 1, itens: [item(1)] });
    render(<AvaliacoesDoSite slug="x" />);
    await screen.findByText('1 avaliação');
    expect(screen.getByText('Hóspede 1 S.')).toBeTruthy();
    expect(screen.getByText('“Comentário 1”')).toBeTruthy();
    expect(screen.getByText(/dez\/2026/)).toBeTruthy();
    expect(screen.queryByText(/Ver mais avaliações/)).toBeNull();
  });

  it('avaliação sem texto aparece só com estrelas', async () => {
    get.mockResolvedValue({ media: 4, total: 1, itens: [item(1, null)] });
    render(<AvaliacoesDoSite slug="x" />);
    await screen.findByLabelText('Nota 5 de 5');
    expect(document.querySelector('.chac-aval-texto')).toBeNull();
  });

  it('só notas, sem média nem comentários: mostra o total sem a média', async () => {
    get.mockResolvedValue({ media: null, total: 2, itens: [] });
    render(<AvaliacoesDoSite slug="x" />);
    await screen.findByText('2 avaliações');
    expect(document.querySelector('.chac-aval-media')).toBeNull();
  });

  it('sem avaliações a seção não aparece', async () => {
    get.mockResolvedValue({ media: null, total: 0, itens: [] });
    const { container } = render(<AvaliacoesDoSite slug="x" />);
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(container.firstChild).toBeNull();
  });

  it('se a consulta falhar a seção não aparece', async () => {
    get.mockRejectedValue(new Error('falhou'));
    const { container } = render(<AvaliacoesDoSite slug="x" />);
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(container.firstChild).toBeNull();
  });
});
