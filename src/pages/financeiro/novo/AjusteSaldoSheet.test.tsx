// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AjusteSaldoSheet } from './AjusteSaldoSheet';

const post = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { post: (...a: unknown[]) => post(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erro(m) }) }));

const CONTA = { id: 'a', nome: 'Nubank', saldoAtual: 1000, ativa: true, banco: 'nubank', limite: 0 };
const aoFechar = vi.fn();
const aoAjustar = vi.fn();
const montar = () => render(<AjusteSaldoSheet conta={CONTA} onFechar={aoFechar} onAjustado={aoAjustar} />);
const tecla = (t: string) => fireEvent.click(screen.getByLabelText(t));
const salvar = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar ajuste' })); await Promise.resolve(); await Promise.resolve(); }); };

beforeEach(() => { [post, sucesso, erro, aoFechar, aoAjustar].forEach(f => f.mockReset()); post.mockResolvedValue({}); });
afterEach(cleanup);

describe('AjusteSaldoSheet', () => {
  it('mostra o saldo atual e como fica depois de uma saída', () => {
    montar();
    expect(screen.getByText(/Saldo atual/).textContent).toMatch(/1\.000,00/);
    fireEvent.click(screen.getByRole('tab', { name: 'Saída' }));
    fireEvent.click(screen.getByLabelText('Valor'));
    tecla('2'); tecla('5'); tecla('Confirmar');
    expect(screen.getByText(/vai ficar em/).textContent).toMatch(/975,00/);
  });
  it('lança uma entrada com observação', async () => {
    montar();
    fireEvent.click(screen.getByLabelText('Valor'));
    tecla('5'); tecla('0'); tecla('Confirmar');
    fireEvent.change(screen.getByLabelText('Observação (opcional)'), { target: { value: 'sobra do caixa' } });
    await salvar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/contas/a/ajuste', { tipo: 'entrada', valor: 50, novoSaldo: 1000, observacao: 'sobra do caixa' });
    expect(sucesso).toHaveBeenCalledWith('Saldo ajustado!');
    expect(aoAjustar).toHaveBeenCalled();
  });
  it('definir o saldo certo (aceita negativo)', async () => {
    montar();
    fireEvent.click(screen.getByRole('tab', { name: 'Definir saldo' }));
    fireEvent.change(screen.getByLabelText('Novo saldo'), { target: { value: '25000' } });
    expect(screen.getByText(/vai ficar em/).textContent).toMatch(/250,00/);
    await salvar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/contas/a/ajuste', { tipo: 'ajuste', valor: null, novoSaldo: 250, observacao: null });
  });
  it('avisa quando falta o valor ou o saldo é igual ao atual', async () => {
    montar();
    await salvar();
    expect(screen.getByRole('alert').textContent).toBe('Informe o valor.');
    fireEvent.click(screen.getByRole('tab', { name: 'Definir saldo' }));
    expect(screen.queryByRole('alert')).toBeNull();
    await salvar();
    expect(screen.getByRole('alert').textContent).toMatch(/igual/);
    expect(post).not.toHaveBeenCalled();
  });
  it('mostra o erro do servidor; fechar não envia', async () => {
    post.mockRejectedValue(new Error('Conta inativa'));
    montar();
    fireEvent.click(screen.getByLabelText('Valor'));
    tecla('1'); tecla('Confirmar');
    await salvar();
    expect(erro).toHaveBeenCalledWith('Conta inativa');
    expect(aoAjustar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(aoFechar).toHaveBeenCalled();
  });
});
