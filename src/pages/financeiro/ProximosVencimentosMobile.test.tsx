// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ProximosVencimentosMobile, type Vencimento } from './ProximosVencimentosMobile';

afterEach(cleanup);
const venc = (i: number, tipo = 'pagar'): Vencimento => ({ id: `v${i}`, descricao: `Conta ${i}`, tipo, valor: 100 * i, vencimento: '2026-12-25T12:00:00', origem: 'x' });

describe('ProximosVencimentosMobile', () => {
  it('mostra no máximo 4 por padrão, cada um com valor colorido pelo tipo', () => {
    render(<ProximosVencimentosMobile alertas={[venc(1), venc(2, 'receber'), venc(3), venc(4), venc(5)]} />);
    expect(screen.getByText('Próximos vencimentos')).toBeTruthy();
    expect(screen.getAllByText(/^Conta \d$/)).toHaveLength(4);
    expect(screen.queryByText('Conta 5')).toBeNull();
    const valores = document.querySelectorAll('.fm-card-linha > div:last-child');
    expect((valores[0] as HTMLElement).style.color).toBe('var(--red)');
    expect((valores[1] as HTMLElement).style.color).toBe('var(--green)');
  });

  it('respeita o limite informado', () => {
    render(<ProximosVencimentosMobile alertas={[venc(1), venc(2), venc(3)]} limite={2} />);
    expect(screen.getAllByText(/^Conta \d$/)).toHaveLength(2);
  });

  it('sem vencimentos mostra a mensagem', () => {
    render(<ProximosVencimentosMobile alertas={[]} />);
    expect(screen.getByText('Nada vencendo nos próximos dias.')).toBeTruthy();
  });

  it('enquanto carrega mostra o indicador', () => {
    render(<ProximosVencimentosMobile alertas={[venc(1)]} carregando />);
    expect(document.querySelector('.layout-spinner')).toBeTruthy();
    expect(screen.queryByText('Conta 1')).toBeNull();
  });
});
