// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResumoDoMesMobile } from './ResumoDoMesMobile';
import type { ResumoMensal, TotaisTipo } from '../../utils/resumoMes';

afterEach(cleanup);
const tipo = (o: Partial<TotaisTipo> = {}): TotaisTipo => ({ totalPago: 0, qtdPago: 0, totalPendente: 0, qtdPendente: 0, totalVencido: 0, qtdVencido: 0, ...o });
const num = (s: string | null | undefined) => (s ?? '').replace(/\s/g, ' ');

const resumo: ResumoMensal = {
  pagar: tipo({ totalPago: 300, totalPendente: 1200, qtdPendente: 4, totalVencido: 150, qtdVencido: 1 }),
  receber: tipo({ totalPago: 2500, totalPendente: 800, qtdPendente: 2 }),
  previsao: { saldoPrevisto: 1650 },
};

function montar(over: Partial<Parameters<typeof ResumoDoMesMobile>[0]> = {}) {
  const props = { mes: 11, ano: 2026, resumo, onMudarMes: vi.fn(), onAbrir: vi.fn(), ...over };
  render(<ResumoDoMesMobile {...props} />);
  return props;
}

describe('ResumoDoMesMobile', () => {
  it('mostra mês/ano, saldo do mês, a pagar e a receber', () => {
    montar();
    expect(screen.getByText('Dezembro 2026')).toBeTruthy();
    expect(num(document.querySelector('.fm-hero-saldo')?.textContent)).toContain('1.650,00');
    expect(num(document.querySelector('.fm-hero-tile-pagar strong')?.textContent)).toContain('1.350,00');
    expect(num(document.querySelector('.fm-hero-tile-receber strong')?.textContent)).toContain('800,00');
    expect(num(document.querySelector('.fm-hero-tile-pagar small')?.textContent)).toContain('300,00');
    expect(num(document.querySelector('.fm-hero-tile-receber small')?.textContent)).toContain('2.500,00');
  });

  it('muda o mês para trás e para frente, virando o ano', () => {
    const p = montar({ mes: 11, ano: 2026 });
    fireEvent.click(screen.getByLabelText('Próximo mês'));
    expect(p.onMudarMes).toHaveBeenCalledWith(0, 2027);
    fireEvent.click(screen.getByLabelText('Mês anterior'));
    expect(p.onMudarMes).toHaveBeenCalledWith(10, 2026);
  });

  it('os blocos abrem a tela de pagar e de receber', () => {
    const p = montar();
    fireEvent.click(document.querySelector('.fm-hero-tile-pagar')!);
    fireEvent.click(document.querySelector('.fm-hero-tile-receber')!);
    expect(p.onAbrir).toHaveBeenNthCalledWith(1, 'pagar');
    expect(p.onAbrir).toHaveBeenNthCalledWith(2, 'receber');
  });

  it('avisa dos vencidos e leva para a tela certa', () => {
    const p = montar({ resumo: { ...resumo, receber: tipo({ totalVencido: 90, qtdVencido: 2 }) } });
    const avisos = document.querySelectorAll('.fm-hero-vencidos button');
    expect(avisos).toHaveLength(2);
    expect(avisos[0].textContent).toContain('1 a pagar vencido');
    expect(avisos[1].textContent).toContain('2 a receber vencidos');
    fireEvent.click(avisos[0]); fireEvent.click(avisos[1]);
    expect(p.onAbrir).toHaveBeenNthCalledWith(1, 'pagar');
    expect(p.onAbrir).toHaveBeenNthCalledWith(2, 'receber');
  });

  it('sem vencidos não mostra o aviso', () => {
    montar({ resumo: { pagar: tipo(), receber: tipo(), previsao: { saldoPrevisto: -20 } } });
    expect(document.querySelector('.fm-hero-vencidos')).toBeNull();
    expect((document.querySelector('.fm-hero-saldo') as HTMLElement).style.color).toBe('var(--red)');
  });

  it('saldo zero fica na cor neutra e sem resumo mostra zeros', () => {
    montar({ resumo: null });
    expect((document.querySelector('.fm-hero-saldo') as HTMLElement).style.color).toBe('var(--text-1)');
    expect(num(document.querySelector('.fm-hero-saldo')?.textContent)).toContain('0,00');
  });

  it('enquanto carrega mostra o indicador no lugar dos valores', () => {
    montar({ carregando: true });
    expect(document.querySelector('.layout-spinner')).toBeTruthy();
    expect(document.querySelector('.fm-hero-saldo')).toBeNull();
  });
});
