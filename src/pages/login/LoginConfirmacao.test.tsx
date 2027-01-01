// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const login = vi.fn();
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ login }) }));
vi.mock('../../services/api', () => ({ api: { post: vi.fn(() => Promise.resolve({})) } }));
import { Login } from './Login';

const entrar = async (email = 'ana@x.com', senha = '123456') => {
  fireEvent.change(screen.getByPlaceholderText('seu@email.com'), { target: { value: email } });
  fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: senha } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Entrar/ })); await Promise.resolve(); await Promise.resolve(); });
};
beforeEach(() => { login.mockReset(); render(<MemoryRouter><Login /></MemoryRouter>); });
afterEach(cleanup);

describe('Login · e-mail não confirmado', () => {
  it('mostra a tela "Confirme seu e-mail" em vez do erro comum', async () => {
    login.mockResolvedValue({ ok: false, erro: 'Confirme seu e-mail para entrar.', emailNaoConfirmado: true });
    await entrar();
    expect(screen.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeTruthy();
    expect(screen.getByText(/a\*\*\*@x\.com/)).toBeTruthy();
    expect(screen.queryByPlaceholderText('seu@email.com')).toBeNull();
  });
  it('"Voltar ao login" volta ao formulário', async () => {
    login.mockResolvedValue({ ok: false, emailNaoConfirmado: true });
    await entrar();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao login' }));
    expect(screen.getByPlaceholderText('seu@email.com')).toBeTruthy();
  });
  it('senha errada continua mostrando só o erro', async () => {
    login.mockResolvedValue({ ok: false, erro: 'E-mail ou senha inválidos.', emailNaoConfirmado: false });
    await entrar();
    expect(screen.getByText('E-mail ou senha inválidos.')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Confirme seu e-mail' })).toBeNull();
  });
});
