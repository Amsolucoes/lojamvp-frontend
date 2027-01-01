// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const identificar = vi.fn(), loja = vi.fn();
vi.mock('../observabilidade/sentry', () => ({ identificarUsuario: (id: string | null) => identificar(id), definirLoja: (id: string | null) => loja(id) }));
vi.mock('../services/api', () => ({ api: { get: vi.fn(() => Promise.resolve({})), post: vi.fn() } }));

import { api } from '../services/api';
import { AuthProvider, useAuth } from './AuthContext';

const NOME = 'http://schemas.xmlsoap.org/ws/2005/12/identity/claims/nameidentifier';
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '');
const token = (id: string) => `${b64({ alg: 'x' })}.${b64({ [NOME]: id })}.s`;

let auth!: ReturnType<typeof useAuth>;
function Espiao() { auth = useAuth(); return <span>{auth.usuario?.nome ?? 'anonimo'}</span>; }

beforeEach(() => { localStorage.clear(); identificar.mockClear(); loja.mockClear(); });
afterEach(cleanup);

describe('AuthProvider + Sentry', () => {
  it('ao abrir com sessão salva, identifica o usuário só pelo id do token', () => {
    localStorage.setItem('loja:sessao', JSON.stringify({ nome: 'Maria', email: 'm@x.com', role: 'admin', token: token('u-1') }));
    render(<AuthProvider><Espiao /></AuthProvider>);
    expect(screen.getByText('Maria')).toBeTruthy();
    expect(identificar).toHaveBeenCalledWith('u-1');
  });

  it('sem sessão salva não identifica ninguém', () => {
    render(<AuthProvider><Espiao /></AuthProvider>);
    expect(identificar).not.toHaveBeenCalled();
  });

  it('login identifica o usuário; logout limpa usuário e loja', async () => {
    vi.mocked(api.post).mockResolvedValue({ token: token('u-2'), nome: 'João', email: 'j@x.com', role: 'operador' });
    render(<AuthProvider><Espiao /></AuthProvider>);

    await act(async () => { await auth.login('j@x.com', '123'); });
    expect(identificar).toHaveBeenCalledWith('u-2');

    act(() => auth.logout());
    expect(identificar).toHaveBeenLastCalledWith(null);
    expect(loja).toHaveBeenCalledWith(null);
    expect(screen.getByText('anonimo')).toBeTruthy();
  });

  it('setSessao (cadastro/suporte) também identifica', () => {
    render(<AuthProvider><Espiao /></AuthProvider>);
    act(() => auth.setSessao({ nome: 'Ana', email: 'a@x.com', role: 'admin', token: token('u-3') }));
    expect(identificar).toHaveBeenCalledWith('u-3');
  });
});

describe('AuthProvider · e-mail não confirmado', () => {
  it('login recusado com o código email_nao_confirmado avisa a tela', async () => {
    vi.mocked(api.post).mockRejectedValue(Object.assign(new Error('Confirme seu e-mail para entrar.'), { codigo: 'email_nao_confirmado', status: 403 }));
    render(<AuthProvider><Espiao /></AuthProvider>);
    let r!: Awaited<ReturnType<typeof auth.login>>;
    await act(async () => { r = await auth.login('n@x.com', '123456'); });
    expect(r).toMatchObject({ ok: false, emailNaoConfirmado: true, erro: 'Confirme seu e-mail para entrar.' });
    expect(screen.getByText('anonimo')).toBeTruthy();
  });
  it('outro erro de login não é "não confirmado"', async () => {
    vi.mocked(api.post).mockRejectedValue(new Error('E-mail ou senha inválidos.'));
    render(<AuthProvider><Espiao /></AuthProvider>);
    let r!: Awaited<ReturnType<typeof auth.login>>;
    await act(async () => { r = await auth.login('n@x.com', 'x'); });
    expect(r.emailNaoConfirmado).toBe(false);
  });
});
