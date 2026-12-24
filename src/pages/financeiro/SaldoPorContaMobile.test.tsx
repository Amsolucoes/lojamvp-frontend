// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SaldoPorContaMobile, type ContaSaldo } from './SaldoPorContaMobile';

afterEach(cleanup);
const conta = (o: Partial<ContaSaldo>): ContaSaldo => ({ id: 'x', nome: 'Conta', saldoAtual: 0, ativa: true, banco: null, limite: 0, ...o });
const txt = (el: Element | null) => (el?.textContent ?? '').replace(/\s/g, ' ');

describe('SaldoPorContaMobile', () => {
  it('lista só as contas ativas e soma o total', () => {
    render(<SaldoPorContaMobile contas={[
      conta({ id: '1', nome: 'Santander', saldoAtual: 2500 }),
      conta({ id: '2', nome: 'Nubank', saldoAtual: -120.5 }),
      conta({ id: '3', nome: 'Antiga', saldoAtual: 999, ativa: false }),
    ]} />);
    expect(screen.getByText(/Santander/)).toBeTruthy();
    expect(screen.getByText(/Nubank/)).toBeTruthy();
    expect(screen.queryByText(/Antiga/)).toBeNull();
    const total = screen.getByText('Total').parentElement!;
    expect(txt(total)).toContain('2.379,50');
    expect((total.querySelector('strong') as HTMLElement).style.color).toBe('var(--green)');
  });

  it('mostra o cheque especial quando a conta tem limite', () => {
    render(<SaldoPorContaMobile contas={[conta({ nome: 'Nubank', saldoAtual: -120.5, limite: 500 })]} />);
    expect(screen.getByText('Cheque especial')).toBeTruthy();
    expect(txt(screen.getByText('Cheque especial').parentElement)).toContain('379,50');
  });

  it('total negativo fica vermelho e zero fica neutro', () => {
    const { unmount } = render(<SaldoPorContaMobile contas={[conta({ saldoAtual: -10 })]} />);
    expect((screen.getByText('Total').parentElement!.querySelector('strong') as HTMLElement).style.color).toBe('var(--red)');
    unmount();
    render(<SaldoPorContaMobile contas={[]} />);
    expect((screen.getByText('Total').parentElement!.querySelector('strong') as HTMLElement).style.color).toBe('var(--text-1)');
  });

  it('enquanto carrega mostra o indicador', () => {
    render(<SaldoPorContaMobile contas={[]} carregando />);
    expect(document.querySelector('.layout-spinner')).toBeTruthy();
    expect(screen.queryByText('Total')).toBeNull();
  });
});
