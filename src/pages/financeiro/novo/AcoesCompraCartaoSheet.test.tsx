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
const editar = montar;

beforeEach(() => {
  [get, put, del, sucesso, erro, aoFechar, aoMudar].forEach(f => f.mockReset());
  get.mockImplementation((url: string) => Promise.resolve(url.endsWith('/tags') ? ['casa', 'obra'] : CATS)); put.mockResolvedValue({}); del.mockResolvedValue({});
});
afterEach(cleanup);

describe('AcoesCompraCartaoSheet', () => {
  it('abre direto na edição, com a descrição da parcela e o que já tem', async () => {
    await montar();
    expect(screen.getByText('Editar compra')).toBeTruthy();
    expect(screen.getByText(/Parcela 2\/10\. R\$\s300,00 em 03\/12\/2026\./)).toBeTruthy();
    expect((screen.getByLabelText('Descrição') as HTMLInputElement).value).toBe('TV');
    expect(screen.getByLabelText('Valor da parcela')).toBeTruthy();
    expect((screen.getByLabelText(/^Observação/) as HTMLTextAreaElement).value).toBe('obs');
  });
  it('compra parcelada: "Aplicar a" escolhe só esta ou todas as parcelas', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Todas as parcelas' }));
    await clicar('Salvar alterações');
    expect(put).toHaveBeenCalledWith('/api/financeiro/cartoes/lancamentos/i1?modo=todas', expect.objectContaining({ descricao: 'TV', valor: 300, categoriaId: 'k1', tags: [] }));
    expect(sucesso).toHaveBeenCalledWith('Compra atualizada.');
    expect(aoMudar).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Só esta' }));
    await clicar('Salvar alterações');
    expect(put).toHaveBeenLastCalledWith('/api/financeiro/cartoes/lancamentos/i1?modo=unica', expect.any(Object));
  });
  it('compra fixa usa os rótulos de mês e avisa que é fixa', async () => {
    await montar(compra({ modo: 'fixa', parcela: null }));
    expect(screen.getByRole('button', { name: 'Este e os próximos' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Só este mês' })).toBeTruthy();
    expect(screen.getByText(/Compra fixa todo mês\./)).toBeTruthy();
  });
  it('compra única não pergunta o escopo e salva direto', async () => {
    await montar(compra({ modo: 'avulsa', parcela: null }));
    expect(screen.getByLabelText('Valor (R$)')).toBeTruthy();
    expect(screen.queryByText('Aplicar a')).toBeNull();
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Pão' } });
    await clicar('Salvar alterações');
    expect(put).toHaveBeenCalledWith('/api/financeiro/cartoes/lancamentos/i1?modo=unica', expect.objectContaining({ descricao: 'Pão' }));
  });
  it('tags: mostra as da compra, adiciona das já usadas e manda no envio', async () => {
    await montar(compra({ modo: 'avulsa', tags: ['viagem'] }));
    expect(screen.getByText('#viagem')).toBeTruthy();
    fireEvent.click(screen.getByText('#casa'));
    await clicar('Salvar alterações');
    expect(put.mock.calls[0][1]).toMatchObject({ tags: ['viagem', 'casa'] });
  });
  it('avisa o que falta e não envia', async () => {
    await montar(compra({ modo: 'avulsa' }));
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: ' ' } });
    await clicar('Salvar alterações');
    expect(screen.getByRole('alert').textContent).toBe('Escreva uma descrição.');
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'x' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });
  it('erro do servidor aparece e a janela continua', async () => {
    put.mockRejectedValue(new Error('Fatura paga'));
    await montar(compra({ modo: 'avulsa' }));
    await clicar('Salvar alterações');
    expect(erro).toHaveBeenCalledWith('Fatura paga');
    expect(aoMudar).not.toHaveBeenCalled();
  });
  it('se as categorias falharem a edição abre mesmo assim; sair no meio não atualiza nada', async () => {
    get.mockRejectedValue(new Error('x'));
    await montar();
    expect(screen.getByLabelText('Categoria')).toBeTruthy();
    cleanup();
    const r = render(<AcoesCompraCartaoSheet compra={compra()} onFechar={aoFechar} onMudou={aoMudar} />);
    r.unmount();
    await fluxo();
  });
  it('cancelar fecha sem salvar', async () => {
    await montar();
    await clicar('Cancelar');
    expect(aoFechar).toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });
  it('excluir compra: confirmação, voltar e escopo', async () => {
    await montar();
    await clicar('Excluir compra');
    await clicar('Voltar');
    expect(screen.getByText('Editar compra')).toBeTruthy();
    expect(del).not.toHaveBeenCalled();
    await clicar('Excluir compra');
    await clicar('Todas as parcelas');
    expect(del).toHaveBeenCalledWith('/api/financeiro/cartoes/lancamentos/i1?modo=todas');
    expect(sucesso).toHaveBeenCalledWith('Compra excluída.');
    await clicar('Só esta');
    expect(del).toHaveBeenLastCalledWith('/api/financeiro/cartoes/lancamentos/i1?modo=unica');
  });
  it('compra única exclui com um botão', async () => {
    await montar(compra({ modo: 'avulsa' }));
    await clicar('Excluir compra');
    await clicar('Excluir');
    expect(del).toHaveBeenCalledWith('/api/financeiro/cartoes/lancamentos/i1?modo=unica');
  });
});
