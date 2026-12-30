// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TopoFinanceiroNovo } from './TopoFinanceiroNovo';

afterEach(cleanup);

function montar(over: Partial<Parameters<typeof TopoFinanceiroNovo>[0]> = {}) {
  const props = { mes: 11, ano: 2026, escuro: true, onMudarMes: vi.fn(), onAlternarTema: vi.fn(), onConfig: vi.fn(), ...over };
  render(<TopoFinanceiroNovo {...props} />);
  return props;
}

describe('TopoFinanceiroNovo', () => {
  it('mostra o mês e o ano', () => {
    montar();
    expect(screen.getByText('Dezembro 2026')).toBeTruthy();
  });

  it('muda o mês e vira o ano nas pontas', () => {
    const p = montar({ mes: 11, ano: 2026 });
    fireEvent.click(screen.getByLabelText('Próximo mês'));
    expect(p.onMudarMes).toHaveBeenCalledWith(0, 2027);
    fireEvent.click(screen.getByLabelText('Mês anterior'));
    expect(p.onMudarMes).toHaveBeenCalledWith(10, 2026);
  });

  it('no escuro o botão leva ao claro; no claro leva ao escuro', () => {
    const p = montar({ escuro: true });
    fireEvent.click(screen.getByLabelText('Mudar para o tema claro'));
    expect(p.onAlternarTema).toHaveBeenCalledTimes(1);
    cleanup();
    montar({ escuro: false });
    expect(screen.getByLabelText('Mudar para o tema escuro')).toBeTruthy();
  });

  it('a engrenagem abre as configurações', () => {
    const p = montar();
    fireEvent.click(screen.getByLabelText('Configurações e avisos'));
    expect(p.onConfig).toHaveBeenCalledTimes(1);
  });

  it('no modo só-mês (Planejar) esconde o tema e a engrenagem e mantém o seletor de mês', () => {
    montar({ soMes: true });
    expect(screen.queryByLabelText('Mudar para o tema claro')).toBeNull();
    expect(screen.queryByLabelText('Configurações e avisos')).toBeNull();
    expect(screen.getByLabelText('Próximo mês')).toBeTruthy();
  });
});
