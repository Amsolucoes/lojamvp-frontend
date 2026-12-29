// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CampoValorCalculadora } from './CampoValorCalculadora';

afterEach(cleanup);

function Pai({ inicial = 0, aoMudar }: { inicial?: number; aoMudar?: (v: number) => void }) {
  const [v, setV] = useState(inicial);
  return (
    <>
      <CampoValorCalculadora value={v} onChange={n => { setV(n); aoMudar?.(n); }} />
      <input aria-label="outro campo" />
    </>
  );
}
const campo = () => screen.getByLabelText(/Valor/) as HTMLInputElement;
const tecla = (t: string) => fireEvent.click(screen.getByLabelText(t));
const teclar = (...ts: string[]) => ts.forEach(tecla);
const calc = () => screen.queryByRole('group', { name: 'Calculadora' });

describe('CampoValorCalculadora', () => {
  it('começa fechado, vazio e sem teclado do celular', () => {
    render(<Pai />);
    expect(calc()).toBeNull();
    expect(campo().value).toBe('');
    expect(campo().readOnly).toBe(true);
    expect(campo().getAttribute('inputmode')).toBe('none');
  });

  it('ao tocar abre a calculadora e o campo mostra o resultado da conta', () => {
    const aoMudar = vi.fn();
    render(<Pai aoMudar={aoMudar} />);
    fireEvent.click(campo());
    expect(calc()).toBeTruthy();
    teclar('5', '5', '+', '1', '2', ',', '5');
    expect(campo().value).toBe('67,50');
    expect(aoMudar).toHaveBeenLastCalledWith(67.5);
    expect(screen.getByText('= 67,50')).toBeTruthy();
  });

  it('✓ fecha a calculadora e mantém o valor', () => {
    render(<Pai />);
    fireEvent.click(campo());
    teclar('4', '2', ',', '9', '0', 'Confirmar');
    expect(calc()).toBeNull();
    expect(campo().value).toBe('42,90');
  });

  it('reabre com o valor que já estava no campo', () => {
    render(<Pai inicial={55.5} />);
    fireEvent.click(campo());
    expect(screen.getByText('55,5')).toBeTruthy();
    teclar('+', '4');
    expect(campo().value).toBe('59,50');
  });

  it('limpar e apagar funcionam; valor negativo vira zero', () => {
    render(<Pai />);
    fireEvent.click(campo());
    teclar('5', '−', '9');
    expect(campo().value).toBe('');
    teclar('Limpar');
    expect(document.querySelector('.tec-conta')?.textContent).toBe('0');
    teclar('7', '8', 'Apagar');
    expect(campo().value).toBe('7,00');
  });

  it('tocar em outro campo fecha a calculadora', () => {
    render(<Pai />);
    fireEvent.click(campo());
    expect(calc()).toBeTruthy();
    fireEvent.focusIn(screen.getByLabelText('outro campo'));
    expect(calc()).toBeNull();
  });

  it('Esc fecha a calculadora', () => {
    render(<Pai />);
    fireEvent.click(campo());
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(calc()).toBeNull();
  });

  it('focar o próprio campo não fecha', () => {
    render(<Pai />);
    fireEvent.click(campo());
    fireEvent.focusIn(campo());
    expect(calc()).toBeTruthy();
  });
});
