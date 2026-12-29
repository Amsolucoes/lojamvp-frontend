// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ABAS_NOVAS, NavFinanceiroNovo } from './NavFinanceiroNovo';

afterEach(cleanup);

describe('NavFinanceiroNovo', () => {
  it('tem as 5 abas na ordem combinada', () => {
    expect(ABAS_NOVAS.map(a => a.label)).toEqual(['Início', 'Movimentos', 'Planejar', 'Cartões', 'Contas']);
    render(<NavFinanceiroNovo aba="inicio" onMudar={() => undefined} />);
    expect(screen.getAllByRole('button').map(b => b.textContent)).toEqual(['Início', 'Movimentos', 'Planejar', 'Cartões', 'Contas']);
  });

  it('marca só a aba atual', () => {
    render(<NavFinanceiroNovo aba="planejar" onMudar={() => undefined} />);
    expect(screen.getByText('Planejar').closest('button')?.className).toContain('active');
    expect(screen.getByText('Planejar').closest('button')?.getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Início').closest('button')?.className).not.toContain('active');
    expect(screen.getByText('Início').closest('button')?.getAttribute('aria-current')).toBeNull();
  });

  it('avisa qual aba foi tocada', () => {
    const onMudar = vi.fn();
    render(<NavFinanceiroNovo aba="inicio" onMudar={onMudar} />);
    fireEvent.click(screen.getByText('Cartões'));
    expect(onMudar).toHaveBeenCalledWith('cartoes');
  });
});
