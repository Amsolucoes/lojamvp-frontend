// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../services/api', () => ({ api: { post: (...a: unknown[]) => post(...a) } }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ sucesso, erro }) }));

import { ParcelarSaldoAcao } from './ParcelarSaldoModal';

const item = { id: 'rot-1', descricao: 'Saldo rotativo (fatura Jan) + juros', valor: 1359.06 };

function abrir(onConcluido = vi.fn()) {
  render(<ParcelarSaldoAcao item={item} cartaoNome="Itaú" faturaAno={2032} faturaMes={12} onConcluido={onConcluido} />);
  fireEvent.click(screen.getByText('Parcelar'));
  return onConcluido;
}

function botaoConfirmar() {
  const botoes = screen.getAllByText('Parcelar');
  return botoes[botoes.length - 1] as HTMLButtonElement;
}

function digitarValor(texto: string) {
  fireEvent.change(screen.getByPlaceholderText('0,00'), { target: { value: texto } });
}

beforeEach(() => { post.mockReset().mockResolvedValue({}); sucesso.mockReset(); erro.mockReset(); });
afterEach(cleanup);

describe('ParcelarSaldoAcao', () => {
  it('só mostra o modal depois de clicar em Parcelar, com o mês seguinte sugerido', () => {
    render(<ParcelarSaldoAcao item={item} cartaoNome="Itaú" faturaAno={2032} faturaMes={12} onConcluido={vi.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByText('Parcelar'));

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect((screen.getByLabelText('1ª parcela (mês da fatura)') as HTMLInputElement).value).toBe('2033-01');
    expect((screen.getByLabelText(/Nº de parcelas/) as HTMLInputElement).value).toBe('12');
  });

  it('só habilita Parcelar com valor de parcela e mostra total e juros', () => {
    abrir();
    const confirmar = botaoConfirmar();
    expect(confirmar.disabled).toBe(true);

    digitarValor('15833');

    expect(confirmar.disabled).toBe(false);
    expect(screen.getByText(/12x .*158,33.* = .*1\.899,96/)).toBeTruthy();
    expect(screen.getByText(/Juros em relação ao saldo: .*540,90/)).toBeTruthy();
  });

  it('manda a parcela do banco, fecha e avisa quem chamou', async () => {
    const onConcluido = abrir();
    digitarValor('15833');

    fireEvent.click(botaoConfirmar());

    await waitFor(() => expect(onConcluido).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/lancamentos/rot-1/parcelar-saldo', { totalParcelas: 12, valorParcela: 158.33, primeiraParcela: '2033-01-01' });
    expect(sucesso).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('mostra o erro da API e mantém o modal aberto', async () => {
    post.mockRejectedValue(new Error('A fatura de Mai/2032 já foi paga.'));
    const onConcluido = abrir();
    digitarValor('15833');

    fireEvent.click(botaoConfirmar());

    await waitFor(() => expect(erro).toHaveBeenCalledWith('A fatura de Mai/2032 já foi paga.'));
    expect(onConcluido).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('Cancelar fecha sem chamar a API', () => {
    abrir();

    fireEvent.click(screen.getByText('Cancelar'));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });
});
