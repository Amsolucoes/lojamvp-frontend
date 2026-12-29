// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AcoesCompraCartaoSheet } from './AcoesCompraCartaoSheet';
import type { LinhaFatura } from '../../../utils/cartoesNovo';

const get = vi.fn();
const put = vi.fn();
const del = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), put: (...a: unknown[]) => put(...a), delete: (...a: unknown[]) => del(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erro(m) }) }));

const compra = (o: Partial<LinhaFatura> = {}): LinhaFatura => ({
  id: 'i1', descricao: 'TV', valor: 300, data: '2026-12-03', parcela: '2/10', categoria: 'Casa', observacao: 'obs', juros: false, categoriaId: 'k1', modo: 'parcelada', financiamento: false, ...o,
});
const CATS = [{ id: 'k1', nome: 'Casa', tipo: 'pagar', icone: '🏠' }];
const aoFechar = vi.fn();
const aoMudar = vi.fn();
const fluxo = async () => { await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); }); };
const montar = async (c = compra()) => { render(<AcoesCompraCartaoSheet compra={c} onFechar={aoFechar} onMudou={aoMudar} />); await fluxo(); };
const clicar = async (nome: string | RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: nome })); await Promise.resolve(); await Promise.resolve(); }); };
const editar = async (c = compra()) => { await montar(c); await clicar('Editar'); await fluxo(); };

beforeEach(() => {
  [get, put, del, sucesso, erro, aoFechar, aoMudar].forEach(f => f.mockReset());
  get.mockResolvedValue(CATS); put.mockResolvedValue({}); del.mockResolvedValue({});
});
afterEach(cleanup);

describe('AcoesCompraCartaoSheet', () => {
  it('mostra a compra', async () => {
    await montar();
    expect(screen.getByText('TV (2/10)')).toBeTruthy();
    expect(screen.getByText('Casa · 03/12/2026')).toBeTruthy();
    expect(screen.getByText('obs')).toBeTruthy();
  });
  it('compra sem categoria nem observação', async () => {
    await montar(compra({ categoria: null, observacao: null }));
    expect(screen.getByText('Sem categoria · 03/12/2026')).toBeTruthy();
  });
  it('compra parcelada pergunta se a mudança vale só para esta ou para todas', async () => {
    await editar();
    expect((screen.getByLabelText('Descrição') as HTMLInputElement).value).toBe('TV');
    expect(screen.getByLabelText('Valor da parcela')).toBeTruthy();
    await clicar('Todas as parcelas');
    expect(put).toHaveBeenCalledWith('/api/financeiro/cartoes/lancamentos/i1?modo=todas', expect.objectContaining({ descricao: 'TV', valor: 300, categoriaId: 'k1' }));
    expect(sucesso).toHaveBeenCalledWith('Compra atualizada.');
    expect(aoMudar).toHaveBeenCalled();
    await clicar('Só esta');
    expect(put).toHaveBeenLastCalledWith('/api/financeiro/cartoes/lancamentos/i1?modo=unica', expect.any(Object));
  });
  it('compra fixa usa os rótulos de mês', async () => {
    await editar(compra({ modo: 'fixa' }));
    expect(screen.getByRole('button', { name: 'Este e os próximos' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Só este mês' })).toBeTruthy();
  });
  it('compra única salva direto', async () => {
    await editar(compra({ modo: 'avulsa' }));
    expect(screen.getByLabelText('Valor')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Pão' } });
    await clicar('Salvar');
    expect(put).toHaveBeenCalledWith('/api/financeiro/cartoes/lancamentos/i1?modo=unica', expect.objectContaining({ descricao: 'Pão' }));
  });
  it('avisa o que falta; voltar sai da edição', async () => {
    await editar(compra({ modo: 'avulsa' }));
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: ' ' } });
    await clicar('Salvar');
    expect(screen.getByRole('alert').textContent).toBe('Escreva uma descrição.');
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'x' } });
    expect(screen.queryByRole('alert')).toBeNull();
    await clicar('Voltar');
    expect(screen.getByRole('button', { name: 'Editar' })).toBeTruthy();
    expect(put).not.toHaveBeenCalled();
  });
  it('erro do servidor aparece e a janela continua', async () => {
    put.mockRejectedValue(new Error('Fatura paga'));
    await editar(compra({ modo: 'avulsa' }));
    await clicar('Salvar');
    expect(erro).toHaveBeenCalledWith('Fatura paga');
    expect(aoMudar).not.toHaveBeenCalled();
  });
  it('se as categorias falharem a edição abre mesmo assim; sair no meio não atualiza nada', async () => {
    get.mockRejectedValue(new Error('x'));
    await editar();
    expect(screen.getByLabelText('Categoria')).toBeTruthy();
    cleanup();
    const r = render(<AcoesCompraCartaoSheet compra={compra()} onFechar={aoFechar} onMudou={aoMudar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    r.unmount();
    await fluxo();
  });
  it('excluir: confirmação e escopo', async () => {
    await montar();
    await clicar('Excluir');
    await clicar('Cancelar');
    expect(del).not.toHaveBeenCalled();
    await clicar('Excluir');
    await clicar('Todas as parcelas');
    expect(del).toHaveBeenCalledWith('/api/financeiro/cartoes/lancamentos/i1?modo=todas');
    expect(sucesso).toHaveBeenCalledWith('Compra excluída.');
    await clicar('Só esta');
    expect(del).toHaveBeenLastCalledWith('/api/financeiro/cartoes/lancamentos/i1?modo=unica');
  });
  it('compra única exclui com um botão', async () => {
    await montar(compra({ modo: 'avulsa' }));
    await clicar('Excluir');
    await clicar('Excluir');
    expect(del).toHaveBeenCalledWith('/api/financeiro/cartoes/lancamentos/i1?modo=unica');
  });
  it('fechar', async () => {
    await montar();
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(aoFechar).toHaveBeenCalled();
  });
});
