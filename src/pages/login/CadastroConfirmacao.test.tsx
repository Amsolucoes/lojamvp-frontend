// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn(), post = vi.fn();
vi.mock('../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) } }));
const setSessao = vi.fn();
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ setSessao }) }));
import { Cadastro } from './Cadastro';

const preencher = () => {
  const por = (ph: string | RegExp, v: string) => fireEvent.change(screen.getByPlaceholderText(ph), { target: { value: v } });
  por('Ex: Boutique da Maria', 'Minha Loja');
  por('Seu nome completo', 'Ana Souza');
  por('seu@email.com', 'ana@x.com');
  por('Mínimo 6 caracteres', '123456');
};
const enviar = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: /Criar minha loja/ })); await Promise.resolve(); await Promise.resolve(); });
beforeEach(async () => {
  get.mockReset(); post.mockReset(); setSessao.mockReset();
  get.mockResolvedValue([]);
  render(<MemoryRouter><Cadastro /></MemoryRouter>);
  await act(async () => { await Promise.resolve(); });
});
afterEach(cleanup);

describe('Cadastro · confirmação de e-mail', () => {
  it('servidor com confirmação: não loga e mostra "Confirme seu e-mail"', async () => {
    post.mockResolvedValue({ emailConfirmacaoEnviado: true, email: 'ana@x.com' });
    preencher(); await enviar();
    expect(post).toHaveBeenCalledWith('/api/auth/signup', expect.objectContaining({ email: 'ana@x.com', nomeLoja: 'Minha Loja' }));
    expect(setSessao).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeTruthy();
    expect(screen.getByText(/a\*\*\*@x\.com/)).toBeTruthy();
  });
  it('conta criada mas o envio do e-mail falhou: avisa e oferece reenviar', async () => {
    post.mockResolvedValue({ emailConfirmacaoEnviado: false, email: 'ana@x.com' });
    preencher(); await enviar();
    expect(screen.getByRole('alert').textContent).toMatch(/Reenviar e-mail/);
    expect(screen.getByText(/não conseguimos enviar/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reenviar e-mail' })).toBeTruthy();
  });
  it('servidor antigo (devolve token): continua logando direto', async () => {
    post.mockResolvedValue({ token: 'jwt', nome: 'Ana', email: 'ana@x.com', role: 'admin' });
    preencher(); await enviar();
    expect(setSessao).toHaveBeenCalledWith({ nome: 'Ana', email: 'ana@x.com', role: 'admin', token: 'jwt' });
    expect(screen.queryByRole('heading', { name: 'Confirme seu e-mail' })).toBeNull();
  });
  it('erro do servidor (e-mail já cadastrado) continua aparecendo no formulário', async () => {
    post.mockRejectedValue(new Error('Este e-mail já está cadastrado.'));
    preencher(); await enviar();
    expect(screen.getByText('Este e-mail já está cadastrado.')).toBeTruthy();
  });
});
