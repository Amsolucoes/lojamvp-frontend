// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeletorFormaPagamento } from './SeletorFormaPagamento';

afterEach(cleanup);

describe('SeletorFormaPagamento', () => {
  it('mostra "Não informar" e as formas de pagamento', () => {
    render(<SeletorFormaPagamento valor="" onChange={() => {}} />);
    const opcoes = screen.getAllByRole('option').map(o => o.textContent);
    expect(opcoes).toEqual(['Não informar', 'Pix', 'Boleto', 'Débito', 'Crédito', 'Dinheiro', 'Transferência', 'Outro']);
  });

  it('é uma lista fechada (select): não dá para digitar uma forma que não existe', () => {
    render(<SeletorFormaPagamento valor="" onChange={() => {}} />);
    expect(screen.getByRole('combobox').tagName).toBe('SELECT');
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('avisa a forma escolhida', () => {
    const onChange = vi.fn();
    render(<SeletorFormaPagamento valor="" onChange={onChange} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'pix' } });
    expect(onChange).toHaveBeenCalledWith('pix');
  });

  it('reflete o valor atual', () => {
    render(<SeletorFormaPagamento valor="boleto" onChange={() => {}} />);
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('boleto');
  });
});
