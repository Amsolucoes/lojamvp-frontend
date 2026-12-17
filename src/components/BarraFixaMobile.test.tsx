// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BarraFixaMobile, montarClasseBarraMobile } from './BarraFixaMobile';

afterEach(cleanup);

describe('BarraFixaMobile', () => {
  it('monta a classe base e aceita classes extras', () => {
    expect(montarClasseBarraMobile()).toBe('barra-fixa-mobile');
    expect(montarClasseBarraMobile('forn-barra-mobile')).toBe('barra-fixa-mobile forn-barra-mobile');
  });

  it('mostra o conteúdo dentro da barra', () => {
    const { container } = render(<BarraFixaMobile classe="x"><button>Novo</button></BarraFixaMobile>);
    expect(container.querySelector('.barra-fixa-mobile.x')).not.toBeNull();
    expect(screen.getByText('Novo')).toBeTruthy();
  });
});
