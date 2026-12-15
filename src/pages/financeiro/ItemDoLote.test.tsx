// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ItemDoLote } from './ItemDoLote';

afterEach(cleanup);

const item = { id: 'c1', descricao: 'Aluguel', categoriaNome: 'Moradia', vencimento: '2026-12-05T12:00:00Z' };
const montar = (extra: Partial<React.ComponentProps<typeof ItemDoLote>> = {}) =>
  render(<ItemDoLote item={item} valor={1200} primeiro editavel onSalvarValor={vi.fn().mockResolvedValue(null)} {...extra} />);

describe('ItemDoLote', () => {
  it('mostra descrição, categoria, vencimento e valor', () => {
    montar();
    expect(screen.getByText('Aluguel')).toBeTruthy();
    expect(screen.getByText(/Moradia/)).toBeTruthy();
    expect(screen.getByText(/R\$\s?1\.200,00/)).toBeTruthy();
  });

  it('sem categoria mostra "Sem categoria"', () => {
    montar({ item: { ...item, categoriaNome: null } });
    expect(screen.getByText(/Sem categoria/)).toBeTruthy();
  });

  it('não mostra o lápis quando a conta não pode ser editada', () => {
    montar({ editavel: false });
    expect(screen.queryByTitle('Editar o valor da conta')).toBeNull();
  });

  it('lápis abre o campo com o valor atual, salvar manda o valor novo e fecha', async () => {
    const aoSalvar = vi.fn().mockResolvedValue(null);
    montar({ onSalvarValor: aoSalvar });
    fireEvent.click(screen.getByTitle('Editar o valor da conta'));
    const campo = screen.getByPlaceholderText('0,00') as HTMLInputElement;
    expect(campo.value).toBe('1.200,00');
    fireEvent.change(campo, { target: { value: '134567' } });   // digitos viram 1.345,67
    fireEvent.click(screen.getByTitle('Salvar o novo valor'));
    await waitFor(() => expect(aoSalvar).toHaveBeenCalledWith('c1', 1345.67));
    await waitFor(() => expect(screen.queryByPlaceholderText('0,00')).toBeNull());
  });

  it('erro ao salvar fica na tela, com o campo aberto para corrigir', async () => {
    montar({ onSalvarValor: vi.fn().mockResolvedValue('Informe um valor maior que zero.') });
    fireEvent.click(screen.getByTitle('Editar o valor da conta'));
    fireEvent.click(screen.getByTitle('Salvar o novo valor'));
    expect(await screen.findByText('Informe um valor maior que zero.')).toBeTruthy();
    expect(screen.getByPlaceholderText('0,00')).toBeTruthy();
  });

  it('cancelar fecha sem salvar', () => {
    const aoSalvar = vi.fn();
    montar({ onSalvarValor: aoSalvar });
    fireEvent.click(screen.getByTitle('Editar o valor da conta'));
    fireEvent.click(screen.getByTitle('Cancelar a edição'));
    expect(aoSalvar).not.toHaveBeenCalled();
    expect(screen.queryByPlaceholderText('0,00')).toBeNull();
  });
});
