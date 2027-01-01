// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CartaoFormSheet } from './CartaoFormSheet';

const get = vi.fn();
const post = vi.fn();
const put = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), put: (...a: unknown[]) => put(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erro(m) }) }));

const CONTAS = [{ id: 'a', nome: 'Nubank conta', ativa: true }, { id: 'b', nome: 'Velha', ativa: false }];
const CARTAO = { id: 'c1', nome: 'Nubank', limite: 5000, diaFechamento: 5, diaVencimento: 12, contaBancariaId: 'a', ativo: true, bandeira: 'visa', taxaJurosMensal: 12.5 };
const aoFechar = vi.fn();
const aoSalvar = vi.fn();
const fluxo = async () => { await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); }); };
const montar = async (c: typeof CARTAO | null = null) => { render(<CartaoFormSheet cartao={c} onFechar={aoFechar} onSalvo={aoSalvar} />); await fluxo(); };
const salvar = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); }); };

beforeEach(() => { [get, post, put, sucesso, erro, aoFechar, aoSalvar].forEach(f => f.mockReset()); get.mockResolvedValue(CONTAS); post.mockResolvedValue({}); put.mockResolvedValue({}); });
afterEach(cleanup);

describe('CartaoFormSheet · cor do cartão', () => {
  it('começa em "Automática" e mostra a prévia com a cor da marca pelo nome', async () => {
    await montar({ ...CARTAO, nome: 'Stilo A' });
    expect(screen.getByRole('button', { name: 'Automática' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByLabelText('Prévia do cartão').getAttribute('style')).toContain('#111111');
  });
  it('escolher uma cor da paleta muda a prévia e é enviada ao salvar', async () => {
    await montar(CARTAO);
    fireEvent.click(screen.getByRole('button', { name: 'Laranja' }));
    expect(screen.getByRole('button', { name: 'Laranja' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Automática' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByLabelText('Prévia do cartão').getAttribute('style')).toContain('#f58220');
    await salvar();
    expect(put).toHaveBeenCalledWith('/api/financeiro/cartoes/c1', expect.objectContaining({ cor: '#f58220' }));
  });
  it('cor livre pelo seletor do aparelho', async () => {
    await montar(CARTAO);
    fireEvent.change(screen.getByLabelText('Outra cor'), { target: { value: '#123abc' } });
    await salvar();
    expect(put).toHaveBeenCalledWith('/api/financeiro/cartoes/c1', expect.objectContaining({ cor: '#123abc' }));
  });
  it('cartão que já tem cor abre com ela marcada; "Automática" volta e envia cor nula', async () => {
    await montar({ ...CARTAO, cor: '#8a05be' } as typeof CARTAO);
    expect(screen.getByRole('button', { name: 'Roxo' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Automática' }));
    await salvar();
    expect(put).toHaveBeenCalledWith('/api/financeiro/cartoes/c1', expect.objectContaining({ cor: null }));
  });
});

describe('CartaoFormSheet', () => {
  it('cartão novo: começa com a primeira conta ativa e os dias padrão', async () => {
    await montar();
    expect(screen.getByRole('dialog', { name: 'Novo cartão' })).toBeTruthy();
    expect((screen.getByLabelText('Conta que paga a fatura') as HTMLSelectElement).value).toBe('a');
    expect(screen.queryByText('Velha')).toBeNull();
    expect((screen.getByLabelText('Dia em que a fatura fecha') as HTMLInputElement).value).toBe('10');
    expect((screen.getByLabelText('Dia em que a fatura vence') as HTMLInputElement).value).toBe('15');
  });
  it('cria o cartão', async () => {
    await montar();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: ' Roxo ' } });
    fireEvent.change(screen.getByLabelText('Bandeira'), { target: { value: 'mastercard' } });
    fireEvent.click(screen.getByLabelText('Limite'));
    fireEvent.click(screen.getByLabelText('5')); fireEvent.click(screen.getByLabelText('00')); fireEvent.click(screen.getByLabelText('Confirmar'));
    fireEvent.change(screen.getByLabelText('Juros do rotativo (% ao mês)'), { target: { value: '9.5' } });
    await salvar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes', { nome: 'Roxo', limite: 500, diaFechamento: 10, diaVencimento: 15, contaBancariaId: 'a', taxaJurosMensal: 9.5, bandeira: 'mastercard', cor: null });
    expect(sucesso).toHaveBeenCalledWith('Cartão criado!');
    expect(aoSalvar).toHaveBeenCalled();
  });
  it('edita um cartão existente', async () => {
    await montar(CARTAO);
    expect(screen.getByRole('dialog', { name: 'Editar cartão' })).toBeTruthy();
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Nubank');
    fireEvent.change(screen.getByLabelText('Dia em que a fatura fecha'), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText('Dia em que a fatura vence'), { target: { value: '14' } });
    await salvar();
    expect(put).toHaveBeenCalledWith('/api/financeiro/cartoes/c1', expect.objectContaining({ diaFechamento: 7, diaVencimento: 14, taxaJurosMensal: 12.5, bandeira: 'visa' }));
    expect(sucesso).toHaveBeenCalledWith('Cartão atualizado.');
  });
  it('avisa o que falta e não envia', async () => {
    await montar();
    await salvar();
    expect(screen.getByRole('alert').textContent).toBe('Dê um nome ao cartão.');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'X' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.change(screen.getByLabelText('Conta que paga a fatura'), { target: { value: '' } });
    await salvar();
    expect(screen.getByRole('alert').textContent).toMatch(/conta/);
    expect(post).not.toHaveBeenCalled();
  });
  it('mostra o erro do servidor e mantém a janela', async () => {
    put.mockRejectedValue(new Error('Cartão duplicado'));
    await montar(CARTAO);
    await salvar();
    expect(erro).toHaveBeenCalledWith('Cartão duplicado');
    expect(aoSalvar).not.toHaveBeenCalled();
  });
  it('se as contas falharem a janela abre; sair no meio não atualiza; fechar não envia', async () => {
    get.mockRejectedValue(new Error('x'));
    await montar();
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(aoFechar).toHaveBeenCalled();
    cleanup();
    const r = render(<CartaoFormSheet cartao={null} onFechar={aoFechar} onSalvo={aoSalvar} />);
    r.unmount();
    await fluxo();
    expect(post).not.toHaveBeenCalled();
  });
});
