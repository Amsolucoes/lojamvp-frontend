// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CompraCartaoSheet } from './CompraCartaoSheet';

const get = vi.fn();
const post = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erro(m) }) }));

const CATS = [{ id: 'k1', nome: 'Casa', tipo: 'pagar', icone: '🏠' }, { id: 'k2', nome: 'Vendas', tipo: 'receber', icone: null }, { id: 'k3', nome: 'Empréstimo', tipo: 'ambos', icone: null }];
const aoFechar = vi.fn();
const aoCriar = vi.fn();
const fluxo = async () => { await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); }); };
const montar = async () => { render(<CompraCartaoSheet cartaoId="c1" cartaoNome="Nubank" onFechar={aoFechar} onCriada={aoCriar} />); await fluxo(); };
const tecla = (t: string) => fireEvent.click(screen.getByLabelText(t));
const valor = (...ts: string[]) => { fireEvent.click(screen.getByLabelText(/^Valor/)); ts.forEach(tecla); tecla('Confirmar'); };
const lancar = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Lançar' })); await Promise.resolve(); await Promise.resolve(); }); };
const base = () => { fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Mercado' } }); fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } }); };

beforeEach(() => {
  [get, post, sucesso, erro, aoFechar, aoCriar].forEach(f => f.mockReset());
  get.mockResolvedValue(CATS); post.mockResolvedValue({});
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 29, 10));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('CompraCartaoSheet', () => {
  it('só mostra categorias de despesa e as "ambas"', async () => {
    await montar();
    expect(screen.getByText('🏠 Casa')).toBeTruthy();
    expect(screen.getByText('Empréstimo')).toBeTruthy();
    expect(screen.queryByText('Vendas')).toBeNull();
  });
  it('lança uma compra única', async () => {
    await montar();
    valor('4', '5'); base();
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/lancamentos', { descricao: 'Mercado', categoriaId: 'k1', observacao: null, valor: 45, dataCompra: '2026-12-29' });
    expect(sucesso).toHaveBeenCalledWith('Compra lançada!');
    expect(aoCriar).toHaveBeenCalled();
  });
  it('parcelada pede o valor de cada parcela e quantas são', async () => {
    await montar();
    fireEvent.click(screen.getByRole('tab', { name: 'Parcelada' }));
    expect(screen.getByLabelText('Valor de cada parcela')).toBeTruthy();
    valor('9', '0'); base();
    fireEvent.change(screen.getByLabelText('Quantas parcelas'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Observação (opcional)'), { target: { value: 'TV' } });
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/lancamentos/parcelado', expect.objectContaining({ valorParcela: 90, totalParcelas: 6, observacao: 'TV' }));
  });
  it('fixa usa o dia da data escolhida', async () => {
    await montar();
    fireEvent.click(screen.getByRole('tab', { name: 'Fixa' }));
    expect(screen.getByLabelText(/Dia da compra/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Dia da compra/), { target: { value: '2026-12-05' } });
    valor('3', '0'); base();
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/fixos', expect.objectContaining({ valor: 30, diaCompra: 5 }));
  });
  it('avisa o que falta e não envia', async () => {
    await montar();
    await lancar();
    expect(screen.getByRole('alert').textContent).toBe('Informe o valor.');
    valor('1');
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'x' } });
    expect(screen.queryByRole('alert')).toBeNull();
    await lancar();
    expect(screen.getByRole('alert').textContent).toBe('Escolha a categoria.');
    expect(post).not.toHaveBeenCalled();
  });
  it('mostra o erro do servidor e mantém a janela', async () => {
    post.mockRejectedValue(new Error('Limite estourado'));
    await montar();
    valor('1'); base();
    await lancar();
    expect(erro).toHaveBeenCalledWith('Limite estourado');
    expect(aoCriar).not.toHaveBeenCalled();
  });
  it('funciona mesmo se a lista de categorias falhar; fechar não envia', async () => {
    get.mockRejectedValue(new Error('x'));
    await montar();
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(aoFechar).toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });
  it('ao sair da tela não atualiza mais nada', async () => {
    const r = render(<CompraCartaoSheet cartaoId="c1" cartaoNome="N" onFechar={aoFechar} onCriada={aoCriar} />);
    r.unmount();
    await fluxo();
    expect(get).toHaveBeenCalled();
  });
});
