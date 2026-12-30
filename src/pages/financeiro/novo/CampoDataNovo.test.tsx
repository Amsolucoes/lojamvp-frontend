// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CampoDataNovo } from './CampoDataNovo';

afterEach(cleanup);

describe('CampoDataNovo', () => {
  it('mostra a data como dia/mês/ano e muda quando o campo de verdade muda', () => {
    const aoMudar = vi.fn();
    render(<><label htmlFor="d">Data</label><CampoDataNovo id="d" value="2026-12-30" onChange={aoMudar} max="2026-12-31" /></>);
    expect(screen.getByText('30/12/2026')).toBeTruthy();
    const campo = screen.getByLabelText('Data') as HTMLInputElement;
    expect(campo.type).toBe('date');
    expect(campo.max).toBe('2026-12-31');
    fireEvent.change(campo, { target: { value: '2027-01-05' } });
    expect(aoMudar).toHaveBeenCalledWith('2027-01-05');
  });

  it('vazio mostra o formato; mês mostra mês/ano', () => {
    render(<CampoDataNovo id="a" value="" onChange={() => undefined} />);
    expect(screen.getByText('dd/mm/aaaa').className).toMatch(/vazio/);
    cleanup();
    render(<><label htmlFor="m">Mês</label><CampoDataNovo id="m" tipo="month" value="2027-06" onChange={() => undefined} /></>);
    expect(screen.getByText('06/2027')).toBeTruthy();
    expect((screen.getByLabelText('Mês') as HTMLInputElement).type).toBe('month');
  });
});
