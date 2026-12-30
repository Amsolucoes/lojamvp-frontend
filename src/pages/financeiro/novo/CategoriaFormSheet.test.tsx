// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CategoriaFormSheet } from './CategoriaFormSheet';

const post = vi.fn();
const put = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { post: (...a: unknown[]) => post(...a), put: (...a: unknown[]) => put(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erro(m) }) }));

const aoFechar = vi.fn();
const aoSalvar = vi.fn();
const montar = (categoria: { id: string; nome: string; tipo: string; icone?: string | null } | null = null, tipo?: string) =>
  render(<CategoriaFormSheet categoria={categoria} tipoInicial={tipo} onFechar={aoFechar} onSalva={aoSalvar} />);
const salvar = async (nome: string) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: nome })); await Promise.resolve(); await Promise.resolve(); }); };

beforeEach(() => { [post, put, sucesso, erro, aoFechar, aoSalvar].forEach(f => f.mockReset()); post.mockResolvedValue({}); put.mockResolvedValue({}); });
afterEach(cleanup);

describe('CategoriaFormSheet', () => {
  it('abre como despesa, com o subtítulo do tipo e 16 ícones', () => {
    montar();
    expect(screen.getByText('Nova categoria')).toBeTruthy();
    expect(screen.getByText('Aparece na lista de categorias de despesas.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Despesa' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('group', { name: 'Ícone' }).querySelectorAll('button')).toHaveLength(16);
  });

  it('trocar o tipo muda o subtítulo; cria com tipo, nome e ícone escolhidos', async () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Ambas' }));
    expect(screen.getByText(/receitas e de despesas \(ex\.: empréstimo, reembolso\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Receita' }));
    expect(screen.getByText('Aparece na lista de categorias de receitas.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: ' Pets ' } });
    fireEvent.click(screen.getByLabelText('Ícone 🐶'));
    expect(screen.getByLabelText('Ícone 🐶').getAttribute('aria-pressed')).toBe('true');
    await salvar('Criar categoria');
    expect(post).toHaveBeenCalledWith('/api/financeiro/categorias', { nome: 'Pets', tipo: 'receber', icone: '🐶' });
    expect(sucesso).toHaveBeenCalledWith('Categoria criada!');
    expect(aoSalvar).toHaveBeenCalled();
  });

  it('pede o nome e some o aviso ao digitar', async () => {
    montar();
    await salvar('Criar categoria');
    expect(screen.getByRole('alert').textContent).toBe('Dê um nome à categoria.');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'X' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('"Mais ícones" mostra todos; categoria com ícone fora dos principais já abre com todos', () => {
    montar();
    fireEvent.click(screen.getByText('Mais ícones ▾'));
    expect(screen.getByRole('group', { name: 'Ícone' }).querySelectorAll('button').length).toBeGreaterThan(16);
    fireEvent.click(screen.getByText('Menos ícones ▴'));
    expect(screen.getByRole('group', { name: 'Ícone' }).querySelectorAll('button')).toHaveLength(16);
    cleanup();
    montar({ id: 'k', nome: 'Gasolina', tipo: 'pagar', icone: '⛽' });
    expect(screen.getByText('Menos ícones ▴')).toBeTruthy();
  });

  it('edita uma categoria (com ícone padrão quando não tinha) e mostra o erro do servidor', async () => {
    montar({ id: 'k', nome: 'Casa', tipo: 'ambos', icone: null });
    expect(screen.getByText('Editar categoria')).toBeTruthy();
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Casa');
    await salvar('Salvar');
    expect(put).toHaveBeenCalledWith('/api/financeiro/categorias/k', { nome: 'Casa', tipo: 'ambos', icone: '🏷️' });
    expect(sucesso).toHaveBeenCalledWith('Categoria atualizada.');
    cleanup();
    post.mockRejectedValue(new Error('Nome repetido'));
    montar();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'X' } });
    await salvar('Criar categoria');
    expect(erro).toHaveBeenCalledWith('Nome repetido');
  });

  it('cancelar fecha sem salvar', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(aoFechar).toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });
});
