// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAVE_FINANCEIRO_NOVO } from '../../../utils/financeiroNovo';
import { FinanceiroNovoMobile } from './FinanceiroNovoMobile';

const irPara = vi.fn();
vi.mock('react-router-dom', async orig => ({ ...(await orig<typeof import('react-router-dom')>()), useNavigate: () => irPara }));

let rolagem: ReturnType<typeof vi.fn>;
beforeEach(() => {
  localStorage.clear(); document.documentElement.className = ''; irPara.mockReset();
  rolagem = vi.fn();
  Element.prototype.scrollTo = rolagem as unknown as typeof Element.prototype.scrollTo;
  vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 29, 10, 0, 0));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const montar = () => render(<MemoryRouter><FinanceiroNovoMobile /></MemoryRouter>);

describe('FinanceiroNovoMobile', () => {
  it('abre no mês de hoje, na aba Início, com o topo e o menu novos', () => {
    montar();
    expect(screen.getByText('Dezembro 2026')).toBeTruthy();
    expect(screen.getByText('Início: chega na próxima etapa')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Início|Movimentos|Planejar|Cartões|Contas/ })).toHaveLength(5);
  });

  it('trocar de aba mostra o nome da aba e leva a rolagem ao topo', () => {
    montar();
    fireEvent.click(screen.getByText('Movimentos'));
    expect(screen.getByText('Movimentos: chega na próxima etapa')).toBeTruthy();
    expect(rolagem).toHaveBeenCalledWith({ top: 0 });
  });

  it('trocar de mês sobe a tela até o topo (suave)', () => {
    montar();
    fireEvent.click(screen.getByLabelText('Próximo mês'));
    expect(screen.getByText('Janeiro 2027')).toBeTruthy();
    expect(rolagem).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
  });

  it('com "reduzir movimento" a subida é direta', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    montar();
    fireEvent.click(screen.getByLabelText('Mês anterior'));
    expect(rolagem).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
  });

  it('o botão do tema alterna claro e escuro', () => {
    montar();
    fireEvent.click(screen.getByLabelText('Mudar para o tema claro'));
    expect(document.documentElement.classList.contains('theme-light-blue')).toBe(true);
    expect(screen.getByLabelText('Mudar para o tema escuro')).toBeTruthy();
  });

  it('a engrenagem abre as configurações', () => {
    montar();
    fireEvent.click(screen.getByLabelText('Configurações e avisos'));
    expect(irPara).toHaveBeenCalledWith('/configuracoes');
  });

  it('"Voltar ao financeiro atual" desliga o sinalizador', () => {
    localStorage.setItem(CHAVE_FINANCEIRO_NOVO, '1');
    montar();
    act(() => { fireEvent.click(screen.getByText('Voltar ao financeiro atual')); });
    expect(localStorage.getItem(CHAVE_FINANCEIRO_NOVO)).toBeNull();
  });
});
