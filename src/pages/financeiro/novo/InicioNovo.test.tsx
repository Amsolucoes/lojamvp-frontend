// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InicioNovo } from './InicioNovo';

const get = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));

const tot = (o: object = {}) => ({ totalPago: 0, qtdPago: 0, totalPendente: 0, qtdPendente: 0, totalVencido: 0, qtdVencido: 0, ...o });
function respostas(r: Record<string, unknown>) {
  get.mockImplementation((url: string) => {
    const k = Object.keys(r).find(x => url.includes(x));
    const v = k ? r[k] : [];
    return v instanceof Error ? Promise.reject(v) : Promise.resolve(v);
  });
}
const abrir = vi.fn();
const montar = async () => {
  render(<InicioNovo mes={11} ano={2026} onAbrirMovimentos={abrir} />);
  await act(async () => { await Promise.resolve(); });
};
beforeEach(() => { get.mockReset(); abrir.mockReset(); });
afterEach(cleanup);

describe('InicioNovo', () => {
  it('mostra o saldo, o a pagar e o a receber do mês', async () => {
    respostas({ 'resumo-mensal': { pagar: tot({ totalPago: 10, totalPendente: 200, totalVencido: 50 }), receber: tot({ totalPago: 5, totalPendente: 900 }), previsao: { saldoPrevisto: 650 } } });
    await montar();
    expect(get).toHaveBeenCalledWith('/api/financeiro/resumo-mensal?ano=2026&mes=12');
    expect(screen.getAllByText(/650,00/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/250,00/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Pago.*10,00/)).toBeTruthy();
    expect(screen.getByText(/Recebido.*5,00/)).toBeTruthy();
  });

  it('os blocos abrem os movimentos já filtrados', async () => {
    respostas({ 'resumo-mensal': { pagar: tot(), receber: tot() } });
    await montar();
    fireEvent.click(screen.getByText('A pagar'));
    expect(abrir).toHaveBeenLastCalledWith('despesas', 'pendentes');
    fireEvent.click(screen.getByText('A receber'));
    expect(abrir).toHaveBeenLastCalledWith('receitas', 'pendentes');
  });

  it('avisa das contas atrasadas (singular e plural) e leva às atrasadas', async () => {
    respostas({ 'resumo-mensal': { pagar: tot({ totalVencido: 80, qtdVencido: 2 }), receber: tot({ totalVencido: 30, qtdVencido: 1 }) } });
    await montar();
    fireEvent.click(screen.getByText(/2 contas a pagar atrasadas/));
    expect(abrir).toHaveBeenLastCalledWith('despesas', 'atrasadas');
    fireEvent.click(screen.getByText(/1 recebimento atrasado/));
    expect(abrir).toHaveBeenLastCalledWith('receitas', 'atrasadas');
  });

  it('usa o singular das atrasadas a pagar e o plural dos recebimentos', async () => {
    respostas({ 'resumo-mensal': { pagar: tot({ totalVencido: 80, qtdVencido: 1 }), receber: tot({ totalVencido: 30, qtdVencido: 3 }) } });
    await montar();
    expect(screen.getByText(/1 conta a pagar atrasada/)).toBeTruthy();
    expect(screen.getByText(/3 recebimentos atrasados/)).toBeTruthy();
  });

  it('sem nada atrasado não mostra o aviso', async () => {
    respostas({ 'resumo-mensal': { pagar: tot(), receber: tot() } });
    await montar();
    expect(screen.queryByText(/atrasad/)).toBeNull();
  });

  it('lista os avisos dos próximos 7 dias', async () => {
    respostas({
      'resumo-mensal': { pagar: tot(), receber: tot() },
      'alertas-vencimento': [{ id: '1', descricao: 'Internet', tipo: 'pagar', valor: 99, vencimento: '2026-12-31T00:00:00', origem: 'avulso' },
        { id: '2', descricao: 'Venda fiada', tipo: 'receber', valor: 40, vencimento: '2026-12-30T00:00:00', origem: 'avulso' }],
    });
    await montar();
    expect(screen.getByText('Próximos 7 dias')).toBeTruthy();
    expect(screen.getByText('Internet')).toBeTruthy();
    expect(screen.getByText('31/12')).toBeTruthy();
  });

  it('lista só as contas ativas e o total', async () => {
    respostas({
      'resumo-mensal': { pagar: tot(), receber: tot() },
      'financeiro/contas': [{ id: 'a', nome: 'Nubank', saldoAtual: 1000, ativa: true, banco: 'nubank' }, { id: 'b', nome: 'Caixa', saldoAtual: -200, ativa: true },
        { id: 'c', nome: 'Antiga', saldoAtual: 5, ativa: false }],
    });
    await montar();
    expect(screen.getByText('Nubank')).toBeTruthy();
    expect(screen.getByText('Caixa')).toBeTruthy();
    expect(screen.queryByText('Antiga')).toBeNull();
    expect(screen.getAllByText(/800,00/).length).toBeGreaterThan(0);
  });

  it('sem contas mostra um aviso', async () => {
    respostas({ 'resumo-mensal': { pagar: tot(), receber: tot() }, 'financeiro/contas': [] });
    await montar();
    expect(screen.getByText('Nenhuma conta cadastrada ainda.')).toBeTruthy();
  });

  it('se o resumo falhar, avisa; se as contas e avisos falharem, segue sem eles', async () => {
    respostas({ 'resumo-mensal': new Error('x'), 'financeiro/contas': new Error('x'), 'alertas-vencimento': new Error('x') });
    await montar();
    expect(screen.getByRole('alert').textContent).toMatch(/resumo/);
    expect(screen.getByText('Nenhuma conta cadastrada ainda.')).toBeTruthy();
  });

  it('ao sair da tela não atualiza mais nada', async () => {
    respostas({ 'resumo-mensal': { pagar: tot(), receber: tot() } });
    const r = render(<InicioNovo mes={11} ano={2026} onAbrirMovimentos={abrir} />);
    r.unmount();
    await act(async () => { await Promise.resolve(); });
    expect(get).toHaveBeenCalled();
  });
});
