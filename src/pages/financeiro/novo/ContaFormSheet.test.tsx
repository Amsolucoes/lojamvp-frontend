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
const salvar = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^(Salvar|Criar conta)$/ })); await Promise.resolve(); await Promise.resolve(); }); };

beforeEach(() => { [post, put, sucesso, erro, aoFechar, aoSalvar].forEach(f => f.mockReset()); post.mockResolvedValue({}); put.mockResolvedValue({}); });
afterEach(cleanup);

describe('ContaFormSheet', () => {
  it('cria uma conta com banco, saldo e cheque especial', async () => {
    montar();
    expect(screen.getByRole('dialog', { name: 'Nova conta' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nome da conta'), { target: { value: ' Caixa ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Caixa Econômica' }));
    fireEvent.change(screen.getByLabelText('Saldo inicial (R$)'), { target: { value: '15050' } });
    fireEvent.click(screen.getByLabelText('Cheque especial'));
    fireEvent.click(screen.getByLabelText('3')); fireEvent.click(screen.getByLabelText('00')); fireEvent.click(screen.getByLabelText('Confirmar'));
    await salvar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/contas', { nome: 'Caixa', saldoInicial: 150.5, banco: 'caixa', limite: 300 });
    expect(sucesso).toHaveBeenCalledWith('Conta criada!');
    expect(aoSalvar).toHaveBeenCalled();
  });

  it('o saldo pode ser negativo (sinal ao lado)', async () => {
    montar();
    fireEvent.change(screen.getByLabelText('Nome da conta'), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText('Saldo inicial (R$)'), { target: { value: '1000' } });
    fireEvent.click(screen.getByTitle('Valor positivo'));
    await salvar();
    expect(post.mock.calls[0][1]).toMatchObject({ saldoInicial: -10 });
  });

  it('edita uma conta existente e explica o saldo inicial', async () => {
    montar(CONTA);
    expect(screen.getByRole('dialog', { name: 'Editar conta' })).toBeTruthy();
    expect((screen.getByLabelText('Nome da conta') as HTMLInputElement).value).toBe('Nubank');
    expect(screen.getByText(/Ajustar saldo/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nome da conta'), { target: { value: 'Roxinha' } });
    await salvar();
    expect(put).toHaveBeenCalledWith('/api/financeiro/contas/a', { nome: 'Roxinha', saldoInicial: 100, banco: 'nubank', limite: 500 });
    expect(sucesso).toHaveBeenCalledWith('Conta atualizada.');
  });

  it('pede o nome e some o aviso ao digitar', async () => {
    montar();
    await salvar();
    expect(screen.getByRole('alert').textContent).toBe('Dê um nome à conta.');
    fireEvent.change(screen.getByLabelText('Nome da conta'), { target: { value: 'X' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('mostra o erro do servidor e mantém a janela; fechar não envia', async () => {
    post.mockRejectedValue(new Error('Nome repetido'));
    montar();
    fireEvent.change(screen.getByLabelText('Nome da conta'), { target: { value: 'X' } });
    await salvar();
    expect(erro).toHaveBeenCalledWith('Nome repetido');
    expect(aoSalvar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(aoFechar).toHaveBeenCalled();
  });

  it('mostra os 12 bancos principais e "Outro", sem nenhum marcado numa conta nova', () => {
    montar();
    const grupo = screen.getByRole('group', { name: 'Banco' });
    expect(grupo.querySelectorAll('button')).toHaveLength(13);
    expect(grupo.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0);
    expect(screen.getByText('B. Brasil')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeTruthy();
  });

  it('escolher o banco marca só ele e "Outro" manda "outro"', async () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Nubank' }));
    expect(screen.getByRole('button', { name: 'Nubank' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Outro' }));
    expect(screen.getByRole('button', { name: 'Nubank' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.change(screen.getByLabelText('Nome da conta'), { target: { value: 'Carteira' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Criar conta' })); await Promise.resolve(); await Promise.resolve(); });
    expect(post.mock.calls[0][1]).toMatchObject({ banco: 'outro' });
  });

  it('"Mais bancos" abre a lista completa com busca; banco fora dos principais já abre aberta', async () => {
    montar();
    expect(screen.queryByLabelText('Buscar banco')).toBeNull();
    fireEvent.click(screen.getByText('Mais bancos ▾'));
    fireEvent.change(screen.getByLabelText('Buscar banco'), { target: { value: 'xp' } });
    fireEvent.click(screen.getByRole('button', { name: 'XP' }));
    expect(screen.getByRole('button', { name: 'XP' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByLabelText('Buscar banco'), { target: { value: 'zzzz' } });
    expect(screen.getByText('Nenhum banco encontrado.')).toBeTruthy();
    fireEvent.click(screen.getByText('Menos bancos ▴'));
    expect(screen.queryByLabelText('Buscar banco')).toBeNull();
    cleanup();
    montar({ ...CONTA, banco: 'xp' });
    expect(screen.getByLabelText('Buscar banco')).toBeTruthy();
  });
});
