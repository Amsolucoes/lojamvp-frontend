// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CHAVE_FINANCEIRO_NOVO } from '../utils/financeiroNovo';
import { useFinanceiroNovo } from './useFinanceiroNovo';

let ligar: (v: boolean) => void = () => undefined;
function Teste() {
  const [ligado, definir] = useFinanceiroNovo();
  ligar = definir;
  return <span data-testid="s">{ligado ? 'ligado' : 'desligado'}</span>;
}
const estado = (c: HTMLElement) => c.querySelector('[data-testid=s]')!.textContent;

beforeEach(() => { localStorage.clear(); window.history.replaceState(null, '', '/'); });
afterEach(cleanup);

describe('useFinanceiroNovo', () => {
  it('começa desligado', () => {
    const { container } = render(<Teste />);
    expect(estado(container)).toBe('desligado');
  });

  it('liga e desliga, guardando no aparelho', () => {
    const { container } = render(<Teste />);
    act(() => ligar(true));
    expect(estado(container)).toBe('ligado');
    expect(localStorage.getItem(CHAVE_FINANCEIRO_NOVO)).toBe('1');
    act(() => ligar(false));
    expect(estado(container)).toBe('desligado');
    expect(localStorage.getItem(CHAVE_FINANCEIRO_NOVO)).toBeNull();
  });

  it('começa ligado se já estava salvo', () => {
    localStorage.setItem(CHAVE_FINANCEIRO_NOVO, '1');
    const { container } = render(<Teste />);
    expect(estado(container)).toBe('ligado');
  });

  it('o endereço ?financeiro-novo=1 liga e fica salvo', () => {
    window.history.replaceState(null, '', '/?financeiro-novo=1');
    const { container } = render(<Teste />);
    expect(estado(container)).toBe('ligado');
    expect(localStorage.getItem(CHAVE_FINANCEIRO_NOVO)).toBe('1');
  });

  it('o endereço ?financeiro-novo=0 desliga o que estava ligado', () => {
    localStorage.setItem(CHAVE_FINANCEIRO_NOVO, '1');
    window.history.replaceState(null, '', '/?financeiro-novo=0');
    const { container } = render(<Teste />);
    expect(estado(container)).toBe('desligado');
    expect(localStorage.getItem(CHAVE_FINANCEIRO_NOVO)).toBeNull();
  });

  it('várias telas que usam o hook acompanham a mesma mudança', () => {
    const { container } = render(<><Teste /><Teste /></>);
    act(() => ligar(true));
    const todos = Array.from(container.querySelectorAll('[data-testid=s]')).map(e => e.textContent);
    expect(todos).toEqual(['ligado', 'ligado']);
  });
});
