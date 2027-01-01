// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
vi.mock('../../services/api', () => ({ api: { post: (...a: unknown[]) => post(...a) } }));
import { ConfirmeSeuEmail } from './ConfirmeSeuEmail';

const voltar = vi.fn();
const montar = (email = 'joao.silva@gmail.com', falhouEnvio = false) => render(<ConfirmeSeuEmail email={email} onVoltar={voltar} falhouEnvio={falhouEnvio} />);
const reenviar = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Reenviar e-mail/ })); await Promise.resolve(); await Promise.resolve(); }); };

beforeEach(() => { post.mockReset(); voltar.mockReset(); vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('ConfirmeSeuEmail', () => {
  it('explica o que fazer e mostra o e-mail mascarado', () => {
    montar();
    expect(screen.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeTruthy();
    expect(screen.getByText(/j\*\*\*@gmail\.com/)).toBeTruthy();
    expect(screen.getByText(/24 horas/)).toBeTruthy();
    expect(screen.queryByText(/joao\.silva/)).toBeNull();
  });

  it('se o envio do cadastro falhou, não diz que enviou: pede para reenviar', () => {
    montar('joao.silva@gmail.com', true);
    expect(screen.getByText(/não conseguimos enviar/)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/Reenviar e-mail/);
    expect(screen.queryByText(/Enviamos um link para/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Reenviar e-mail' })).toBeTruthy();
  });

  it('"Reenviar e-mail" pede um novo link e mostra a resposta do servidor', async () => {
    post.mockResolvedValue({ mensagem: 'Se o e-mail existir e ainda não estiver confirmado, enviamos um novo link.' });
    montar();
    await reenviar();
    expect(post).toHaveBeenCalledWith('/api/auth/reenviar-confirmacao', { email: 'joao.silva@gmail.com' });
    expect(screen.getByRole('status').textContent).toMatch(/enviamos um novo link/);
  });

  it('sem mensagem do servidor usa um texto padrão', async () => {
    post.mockResolvedValue(undefined);
    montar();
    await reenviar();
    expect(screen.getByRole('status').textContent).toMatch(/Enviamos/);
  });

  it('depois de enviar o botão espera 60 segundos e mostra a contagem', async () => {
    post.mockResolvedValue({});
    montar();
    await reenviar();
    const botao = screen.getByRole('button', { name: /Reenviar e-mail/ }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    expect(botao.textContent).toMatch(/60/);
    await act(async () => { vi.advanceTimersByTime(10_000); });
    expect(botao.textContent).toMatch(/50/);
    await act(async () => { vi.advanceTimersByTime(50_000); });
    expect(botao.disabled).toBe(false);
    expect(botao.textContent).toBe('Reenviar e-mail');
  });

  it('erro ao reenviar aparece como alerta e libera o botão', async () => {
    post.mockRejectedValue(new Error('Muitas tentativas. Tente mais tarde.'));
    montar();
    await reenviar();
    expect(screen.getByRole('alert').textContent).toMatch(/Muitas tentativas/);
    expect((screen.getByRole('button', { name: /Reenviar e-mail/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('"Voltar ao login" chama onVoltar', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao login' }));
    expect(voltar).toHaveBeenCalled();
  });

  it('não deixa clicar duas vezes enquanto envia', async () => {
    let fim!: (v: unknown) => void;
    post.mockReturnValue(new Promise(r => { fim = r; }));
    montar();
    const b = screen.getByRole('button', { name: /Reenviar e-mail/ });
    fireEvent.click(b); fireEvent.click(b);
    expect(post).toHaveBeenCalledTimes(1);
    await act(async () => { fim({}); await Promise.resolve(); });
  });
});
