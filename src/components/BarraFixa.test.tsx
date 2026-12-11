// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BarraFixa, montarClasseBarraFixa } from './BarraFixa';

afterEach(cleanup);

describe('montarClasseBarraFixa', () => {
  it('sempre tem a classe da barra e aceita classes extras', () => {
    expect(montarClasseBarraFixa()).toBe('fin-barra-fixa');
    expect(montarClasseBarraFixa('contas-acoes')).toBe('fin-barra-fixa contas-acoes');
  });
});

describe('BarraFixa', () => {
  it('mostra o conteúdo dentro da barra presa', () => {
    const { container } = render(<BarraFixa classe="contas-acoes"><button>Nova conta</button><span>Busca</span></BarraFixa>);
    const barra = container.firstElementChild as HTMLElement;
    expect(barra.classList.contains('fin-barra-fixa')).toBe(true);
    expect(barra.classList.contains('contas-acoes')).toBe(true);
    expect(screen.getByText('Nova conta')).toBeTruthy();
    expect(barra.textContent).toContain('Busca');
  });
});
