// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CalendarioMovimentos } from './CalendarioMovimentos';
import type { Movimento } from '../../../utils/movimentosNovo';

const mov = (o: Partial<Movimento> = {}): Movimento => ({
  id: 'despesa-1', tipo: 'despesa', descricao: 'Luz', observacao: null, categoria: 'Casa', valor: 100, data: '2026-12-10', pago: false, parcela: null,
  origem: 'avulso', idOriginal: '1', modo: 'avulsa', contaBancariaId: null, categoriaId: null, formaPagamento: null, ...o,
});
const MOVS = [
  mov({ id: 'a', descricao: 'Internet', data: '2026-12-10', parcela: '2/6' }),
  mov({ id: 'b', descricao: 'Venda', tipo: 'receita', valor: 300, data: '2026-12-10', pago: true, categoria: null }),
  mov({ id: 'c', descricao: 'Aluguel', data: '2026-12-29' }),
  mov({ id: 'd', descricao: 'Seguro', data: '2026-12-30' }),
  mov({ id: 'e', descricao: 'Fatura', data: '2026-12-31', tipo: 'receita', valor: 10 }),
];
const abrir = vi.fn();
const montar = (hoje = '2026-12-29', ano = 2026, mes = 11) => render(<CalendarioMovimentos ano={ano} mes={mes} movimentos={MOVS} hoje={hoje} onAbrir={abrir} />);
afterEach(() => { cleanup(); abrir.mockReset(); });

describe('CalendarioMovimentos', () => {
  it('mostra o mês com os dias, marca hoje e abre nele', () => {
    montar();
    expect(screen.getAllByRole('gridcell', { name: /Dia/ })).toHaveLength(31);
    expect(screen.getByLabelText('Dia 29').className).toMatch(/hoje/);
    expect(screen.getByLabelText('Dia 29').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Aluguel')).toBeTruthy();
  });
  it('pontinhos: verde entra, vermelho sai, cheio já aconteceu', () => {
    montar();
    const pontos = screen.getByLabelText('Dia 10').querySelectorAll('.fn-ponto');
    expect(pontos).toHaveLength(2);
    expect(pontos[0].className).toMatch(/fn-ponto-saida/);
    expect(pontos[0].className).not.toMatch(/cheio/);
    expect(pontos[1].className).toMatch(/fn-ponto-entrada cheio/);
    expect(screen.getByLabelText('Dia 11').querySelectorAll('.fn-ponto')).toHaveLength(0);
  });
  it('tocar num dia mostra as contas dele, o saldo do dia e a situação', () => {
    montar();
    fireEvent.click(screen.getByLabelText('Dia 10'));
    expect(screen.getByLabelText('Dia 10').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Internet (2/6)')).toBeTruthy();
    expect(screen.getByText('Venda')).toBeTruthy();
    expect(screen.getByText('Sem categoria')).toBeTruthy();
    expect(screen.getByText('Atrasado 19d')).toBeTruthy();
    expect(screen.getByText('Recebido')).toBeTruthy();
    expect(screen.getByText(/\+R\$\s200,00/)).toBeTruthy();
    expect(screen.queryByText('Aluguel')).toBeNull();
  });
  it('situações dos outros dias', () => {
    montar();
    expect(screen.getByText('Vence hoje')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Dia 30'));
    expect(screen.getByText('A vencer')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Dia 31'));
    expect(screen.getByText('A vencer')).toBeTruthy();
  });
  it('dia sem nada', () => {
    montar();
    fireEvent.click(screen.getByLabelText('Dia 2'));
    expect(screen.getByText('Nada neste dia.')).toBeTruthy();
  });
  it('tocar numa conta avisa quem está fora', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: /Aluguel/ }));
    expect(abrir).toHaveBeenCalledWith(expect.objectContaining({ id: 'c' }));
  });
  it('em outro mês abre no dia 1; trocar de mês volta o dia selecionado', () => {
    const r = render(<CalendarioMovimentos ano={2027} mes={0} movimentos={MOVS} hoje="2026-12-29" onAbrir={abrir} />);
    expect(screen.getByLabelText('Dia 1').getAttribute('aria-pressed')).toBe('true');
    r.rerender(<CalendarioMovimentos ano={2026} mes={11} movimentos={MOVS} hoje="2026-12-29" onAbrir={abrir} />);
    expect(screen.getByLabelText('Dia 29').getAttribute('aria-pressed')).toBe('true');
  });
});
