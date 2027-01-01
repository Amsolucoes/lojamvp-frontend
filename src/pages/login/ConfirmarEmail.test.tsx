// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
vi.mock('../../services/api', () => ({ api: { post: (...a: unknown[]) => post(...a) } }));
const setSessao = vi.fn();
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ setSessao }) }));
import { ConfirmarEmail } from './ConfirmarEmail';

const fluxo = () => act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); });
const montar = async (url = '/confirmar-email?token=tok123') => {
  render(<MemoryRouter initialEntries={[url]}><Routes><Route path="/confirmar-email" element={<ConfirmarEmail />} /><Route path="/" element={<p>Tela inicial</p>} /><Route path="/login" element={<p>Tela de login</p>} /></Routes></MemoryRouter>);
  await fluxo();
};

beforeEach(() => { post.mockReset(); setSessao.mockReset(); });
afterEach(cleanup);

describe('ConfirmarEmail', () => {
  it('confirma com o token do link e, se o servidor já devolve o login, entra direto', async () => {
    post.mockResolvedValue({ token: 'jwt', nome: 'Ana', email: 'a@x.com', role: 'admin' });
    await montar();
    expect(post).toHaveBeenCalledWith('/api/auth/confirmar-email', { token: 'tok123' });
    expect(setSessao).toHaveBeenCalledWith({ nome: 'Ana', email: 'a@x.com', role: 'admin', token: 'jwt' });
    expect(screen.getByText('Tela inicial')).toBeTruthy();
  });

  it('enquanto confirma mostra "Confirmando…"', async () => {
    post.mockReturnValue(new Promise(() => {}));
    await montar();
    expect(screen.getByText('Confirmando seu e-mail…')).toBeTruthy();
  });

  it('se o servidor só diz ok (sem login), mostra sucesso e leva ao login', async () => {
    post.mockResolvedValue({ ok: true });
    await montar();
    expect(screen.getByRole('heading', { name: 'E-mail confirmado!' })).toBeTruthy();
    expect(setSessao).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(screen.getByText('Tela de login')).toBeTruthy();
  });

  it('link inválido ou expirado mostra o motivo e deixa pedir outro link', async () => {
    post.mockRejectedValue(new Error('Link inválido ou expirado. Peça um novo.'));
    await montar();
    expect(screen.getByRole('alert').textContent).toMatch(/inválido ou expirado/);
    expect(screen.getByLabelText('Seu e-mail')).toBeTruthy();
  });

  it('pedir outro link: valida o e-mail e chama o reenvio', async () => {
    post.mockRejectedValueOnce(new Error('Link inválido ou expirado. Peça um novo.'));
    await montar();
    post.mockResolvedValue({ mensagem: 'Se o e-mail existir e ainda não estiver confirmado, enviamos um novo link.' });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar novo link' }));
    expect(screen.getByRole('alert').textContent).toMatch(/e-mail válido/);
    fireEvent.change(screen.getByLabelText('Seu e-mail'), { target: { value: 'ana@x.com' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Enviar novo link' })); await Promise.resolve(); await Promise.resolve(); });
    expect(post).toHaveBeenLastCalledWith('/api/auth/reenviar-confirmacao', { email: 'ana@x.com' });
    expect(screen.getByRole('status').textContent).toMatch(/enviamos um novo link/);
  });

  it('erro ao pedir outro link aparece', async () => {
    post.mockRejectedValueOnce(new Error('Link inválido ou expirado. Peça um novo.'));
    await montar();
    post.mockRejectedValue(new Error('Muitas tentativas.'));
    fireEvent.change(screen.getByLabelText('Seu e-mail'), { target: { value: 'ana@x.com' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Enviar novo link' })); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByRole('alert').textContent).toMatch(/Muitas tentativas/);
  });

  it('sem token no endereço não chama o servidor', async () => {
    await montar('/confirmar-email');
    expect(post).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/Link inválido/);
  });

  it('o token é de uso único: só confirma uma vez mesmo se a tela renderizar de novo', async () => {
    post.mockResolvedValue({ ok: true });
    const { rerender } = render(<MemoryRouter initialEntries={['/confirmar-email?token=t']}><Routes><Route path="/confirmar-email" element={<ConfirmarEmail />} /></Routes></MemoryRouter>);
    await fluxo();
    rerender(<MemoryRouter initialEntries={['/confirmar-email?token=t']}><Routes><Route path="/confirmar-email" element={<ConfirmarEmail />} /></Routes></MemoryRouter>);
    await fluxo();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('"Ir para o login" nos erros', async () => {
    post.mockRejectedValue(new Error('Link inválido ou expirado. Peça um novo.'));
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Ir para o login' }));
    expect(screen.getByText('Tela de login')).toBeTruthy();
  });
});
