// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContaFormSheet } from './ContaFormSheet';

const post = vi.fn();
const put = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { post: (...a: unknown[]) => post(...a), put: (...a: unknown[]) => put(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erro(m) }) }));

const CONTA = { id: 'a', nome: 'Nubank', saldoAtual: 120, ativa: true, banco: 'nubank', limite: 500, saldoInicial: 100 };
const aoFechar = vi.fn();
const aoSalvar = vi.fn();
const montar = (c: typeof CONTA | null = null) => render(<ContaFormSheet conta={c} onFechar={aoFechar} onSalva={aoSalvar} />);
const salvar = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); }); };

beforeEach(() => { [post, put, sucesso, erro, aoFechar, aoSalvar].forEach(f => f.mockReset()); post.mockResolvedValue({}); put.mockResolvedValue({}); });
afterEach(cleanup);

describe('ContaFormSheet', () => {
  it('cria uma conta com banco, saldo e cheque especial', async () => {
    montar();
    expect(screen.getByRole('dialog', { name: 'Nova conta' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: ' Caixa ' } });
    fireEvent.click(screen.getByText('Caixa Econômica'));
    fireEvent.change(screen.getByLabelText('Saldo de hoje'), { target: { value: '15050' } });
    fireEvent.click(screen.getByLabelText('Cheque especial (opcional)'));
    fireEvent.click(screen.getByLabelText('3')); fireEvent.click(screen.getByLabelText('00')); fireEvent.click(screen.getByLabelText('Confirmar'));
    await salvar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/contas', { nome: 'Caixa', saldoInicial: 150.5, banco: 'caixa', limite: 300 });
    expect(sucesso).toHaveBeenCalledWith('Conta criada!');
    expect(aoSalvar).toHaveBeenCalled();
  });

  it('o saldo pode ser negativo (sinal ao lado)', async () => {
    montar();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText('Saldo de hoje'), { target: { value: '1000' } });
    fireEvent.click(screen.getByTitle('Valor positivo'));
    await salvar();
    expect(post.mock.calls[0][1]).toMatchObject({ saldoInicial: -10 });
  });

  it('edita uma conta existente e explica o saldo inicial', async () => {
    montar(CONTA);
    expect(screen.getByRole('dialog', { name: 'Editar conta' })).toBeTruthy();
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Nubank');
    expect(screen.getByText(/Ajustar saldo/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Roxinha' } });
    await salvar();
    expect(put).toHaveBeenCalledWith('/api/financeiro/contas/a', { nome: 'Roxinha', saldoInicial: 100, banco: 'nubank', limite: 500 });
    expect(sucesso).toHaveBeenCalledWith('Conta atualizada.');
  });

  it('pede o nome e some o aviso ao digitar', async () => {
    montar();
    await salvar();
    expect(screen.getByRole('alert').textContent).toBe('Dê um nome à conta.');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'X' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('mostra o erro do servidor e mantém a janela; fechar não envia', async () => {
    post.mockRejectedValue(new Error('Nome repetido'));
    montar();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'X' } });
    await salvar();
    expect(erro).toHaveBeenCalledWith('Nome repetido');
    expect(aoSalvar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(aoFechar).toHaveBeenCalled();
  });
});
