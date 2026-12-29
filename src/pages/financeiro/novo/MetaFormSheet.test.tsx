// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MetaFormSheet } from './MetaFormSheet';

const post = vi.fn();
const put = vi.fn();
const del = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { post: (...a: unknown[]) => post(...a), put: (...a: unknown[]) => put(...a), delete: (...a: unknown[]) => del(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erro(m) }) }));

const META = { id: 'm1', nome: 'Viagem', icone: '✈️', valorAlvo: 5000, valorGuardado: 500, dataAlvo: '2027-06-01T00:00:00', porMes: 250 };
const aoFechar = vi.fn();
const aoSalvar = vi.fn();
const montar = (m: typeof META | null = null) => render(<MetaFormSheet meta={m} onFechar={aoFechar} onSalva={aoSalvar} />);
const tecla = (t: string) => fireEvent.click(screen.getByLabelText(t));
const clicar = async (nome: string | RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: nome })); await Promise.resolve(); await Promise.resolve(); }); };

beforeEach(() => { [post, put, del, sucesso, erro, aoFechar, aoSalvar].forEach(f => f.mockReset()); post.mockResolvedValue({}); put.mockResolvedValue({}); del.mockResolvedValue({}); });
afterEach(cleanup);

describe('MetaFormSheet', () => {
  it('cria uma meta com ícone, valor, quanto já tem e mês', async () => {
    montar();
    expect(screen.getByRole('dialog', { name: 'Nova meta' })).toBeTruthy();
    expect(screen.queryByText('Excluir meta')).toBeNull();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: ' Carro ' } });
    fireEvent.click(screen.getByLabelText('Ícone 🚗'));
    expect(screen.getByLabelText('Ícone 🚗').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByLabelText('Quanto quer juntar'));
    tecla('2'); tecla('0'); tecla('0'); tecla('00'); tecla('Confirmar');
    fireEvent.click(screen.getByLabelText('Já guardado (opcional)'));
    tecla('5'); tecla('0'); tecla('0'); tecla('Confirmar');
    fireEvent.change(screen.getByLabelText('Até quando (opcional)'), { target: { value: '2027-12' } });
    await clicar('Salvar');
    expect(post).toHaveBeenCalledWith('/api/financeiro/planejamento/metas', { nome: 'Carro', icone: '🚗', valorAlvo: 20000, valorGuardado: 500, dataAlvo: '2027-12-01' });
    expect(sucesso).toHaveBeenCalledWith('Meta criada!');
    expect(aoSalvar).toHaveBeenCalled();
  });

  it('edita uma meta existente', async () => {
    montar(META);
    expect(screen.getByRole('dialog', { name: 'Editar meta' })).toBeTruthy();
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Viagem');
    expect((screen.getByLabelText('Até quando (opcional)') as HTMLInputElement).value).toBe('2027-06');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Viagem longa' } });
    await clicar('Salvar');
    expect(put).toHaveBeenCalledWith('/api/financeiro/planejamento/metas/m1', { nome: 'Viagem longa', icone: '✈️', valorAlvo: 5000, valorGuardado: 500, dataAlvo: '2027-06-01' });
    expect(sucesso).toHaveBeenCalledWith('Meta atualizada.');
  });

  it('avisa o que falta e some o aviso ao digitar', async () => {
    montar();
    await clicar('Salvar');
    expect(screen.getByRole('alert').textContent).toBe('Dê um nome à meta.');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'X' } });
    expect(screen.queryByRole('alert')).toBeNull();
    await clicar('Salvar');
    expect(screen.getByRole('alert').textContent).toMatch(/juntar/);
    expect(post).not.toHaveBeenCalled();
  });

  it('exclui depois de confirmar; cancelar volta ao formulário', async () => {
    montar(META);
    await clicar('Excluir meta');
    expect(screen.getByText(/Não dá para desfazer/)).toBeTruthy();
    await clicar('Cancelar');
    expect(screen.getByLabelText('Nome')).toBeTruthy();
    expect(del).not.toHaveBeenCalled();
    await clicar('Excluir meta');
    await clicar('Excluir');
    expect(del).toHaveBeenCalledWith('/api/financeiro/planejamento/metas/m1');
    expect(sucesso).toHaveBeenCalledWith('Meta excluída.');
    expect(aoSalvar).toHaveBeenCalled();
  });

  it('mostra o erro do servidor ao salvar ou excluir e mantém a janela', async () => {
    post.mockRejectedValue(new Error('Meta repetida'));
    montar();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'X' } });
    fireEvent.click(screen.getByLabelText('Quanto quer juntar'));
    tecla('1'); tecla('Confirmar');
    await clicar('Salvar');
    expect(erro).toHaveBeenCalledWith('Meta repetida');
    cleanup();
    del.mockRejectedValue(new Error('Meta em uso'));
    montar(META);
    await clicar('Excluir meta');
    await clicar('Excluir');
    expect(erro).toHaveBeenCalledWith('Meta em uso');
    expect(aoSalvar).not.toHaveBeenCalled();
  });

  it('fechar não envia nada', () => {
    montar();
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(aoFechar).toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });
});
