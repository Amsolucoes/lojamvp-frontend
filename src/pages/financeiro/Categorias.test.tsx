// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Categorias } from './Categorias';

const sucesso = vi.fn();
const erro = vi.fn();
const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() };
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ sucesso, erro }) }));
vi.mock('../../services/api', () => ({ api: { get: (...a: unknown[]) => api.get(...a), post: (...a: unknown[]) => api.post(...a), put: (...a: unknown[]) => api.put(...a), delete: (...a: unknown[]) => api.delete(...a) } }));

const categorias = [
  { id: 'c1', nome: 'Antiga sem ícone', tipo: 'pagar', icone: null },
  { id: 'c2', nome: 'Casa', tipo: 'ambos', icone: '🏠' },
];

beforeEach(() => {
  Object.values(api).forEach(f => f.mockReset());
  sucesso.mockReset(); erro.mockReset();
  api.get.mockResolvedValue(categorias);
  api.post.mockResolvedValue({}); api.put.mockResolvedValue({});
});
afterEach(cleanup);

async function abrir() {
  render(<Categorias />);
  await screen.findByText('Casa');
}

describe('Categorias (financeiro)', () => {
  it('categoria antiga sem ícone aparece com o ícone padrão, e a que tem ícone mantém o dela', async () => {
    await abrir();
    const antiga = screen.getByText('Antiga sem ícone').closest('.conta-card-info') as HTMLElement;
    expect(antiga.textContent).toContain('🏷️');
    expect((screen.getByText('Casa').closest('.conta-card-info') as HTMLElement).textContent).toContain('🏠');
  });

  it('nova categoria já começa com o ícone padrão no select e é salva com ele (nunca sem ícone)', async () => {
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: /Nova categoria/ }));
    const selects = screen.getAllByRole('combobox');
    expect((selects[1] as HTMLSelectElement).value).toBe('🏷️');
    fireEvent.change(screen.getByPlaceholderText('Ex: Marketing'), { target: { value: ' Marketing ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar categoria' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/financeiro/categorias', { nome: 'Marketing', tipo: 'ambos', icone: '🏷️' }));
    expect(sucesso).toHaveBeenCalledWith('Categoria criada!');
  });

  it('o ícone escolhido vai no corpo', async () => {
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: /Nova categoria/ }));
    fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: '🛒' } });
    fireEvent.change(screen.getByPlaceholderText('Ex: Marketing'), { target: { value: 'Mercado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar categoria' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/financeiro/categorias', { nome: 'Mercado', tipo: 'ambos', icone: '🛒' }));
  });

  it('editar uma categoria sem ícone abre com o padrão e salva com ele', async () => {
    await abrir();
    const cartao = screen.getByText('Antiga sem ícone').closest('.conta-card') as HTMLElement;
    fireEvent.click(cartao.querySelector('button') as HTMLButtonElement);   // primeiro botão: Editar
    expect((screen.getAllByRole('combobox')[1] as HTMLSelectElement).value).toBe('🏷️');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/financeiro/categorias/c1', { nome: 'Antiga sem ícone', tipo: 'pagar', icone: '🏷️' }));
  });

  it('sem nome não salva e avisa', async () => {
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: /Nova categoria/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar categoria' }));
    expect(erro).toHaveBeenCalledWith('Digite o nome da categoria.');
    expect(api.post).not.toHaveBeenCalled();
  });
});
