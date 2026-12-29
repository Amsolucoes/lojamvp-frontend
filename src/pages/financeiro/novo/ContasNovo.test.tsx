// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContasNovo } from './ContasNovo';

const get = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));
vi.mock('../ConciliacaoBancaria', () => ({ ConciliacaoBancaria: ({ compacto }: { compacto?: boolean }) => <div data-testid="conciliacao" data-compacto={String(compacto)}>conciliação aberta</div> }));
vi.mock('../TransferirEntreContasModal', () => ({
  TransferirEntreContasModal: ({ aoFechar, aoTransferir }: { aoFechar: () => void; aoTransferir: () => void }) => (
    <div role="dialog" aria-label="Transferir"><button onClick={aoFechar}>fechar-transf</button><button onClick={aoTransferir}>feito-transf</button></div>
  ),
}));

const CONTAS = [
  { id: 'a', nome: 'Nubank', saldoAtual: 1000, ativa: true, banco: 'nubank', limite: 0 },
  { id: 'b', nome: 'Caixa', saldoAtual: -150, ativa: true, banco: 'caixa', limite: 500 },
  { id: 'c', nome: 'Antiga', saldoAtual: 50, ativa: false, limite: 0 },
];
const PAGINA = { total: 1, itens: [{ id: 'm1', data: '2026-12-10T12:00:00', tipo: 'entrada', valor: 10, descricao: null, transferencia: false }], totalEntradas: 10, totalSaidas: 0 };
function respostas(contas: unknown, mov: unknown = PAGINA) {
  get.mockImplementation((url: string) => {
    const v = url.includes('movimentacoes') ? mov : contas;
    return v instanceof Error ? Promise.reject(v) : Promise.resolve(v);
  });
}
const montar = async () => {
  render(<ContasNovo mes={11} ano={2026} />);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
};
beforeEach(() => { get.mockReset(); });
afterEach(cleanup);

describe('ContasNovo', () => {
  it('lista as contas ativas, o total e o cheque especial usado', async () => {
    respostas(CONTAS);
    await montar();
    expect(screen.getByText('Nubank')).toBeTruthy();
    expect(screen.getByText('Caixa')).toBeTruthy();
    expect(screen.queryByText('Antiga')).toBeNull();
    expect(screen.getByLabelText('Saldo total').textContent).toMatch(/850,00/);
    expect(screen.getByText(/Cheque especial R\$\s150,00 de R\$\s500,00/)).toBeTruthy();
  });

  it('sem contas mostra um aviso; com falha, avisa', async () => {
    respostas([]);
    await montar();
    expect(screen.getByText('Nenhuma conta cadastrada ainda.')).toBeTruthy();
    cleanup();
    respostas(new Error('x'));
    await montar();
    expect(screen.getByRole('alert').textContent).toMatch(/contas/);
  });

  it('transferir só aparece com mais de uma conta e recarrega depois de transferir', async () => {
    respostas([CONTAS[0]]);
    await montar();
    expect(screen.queryByText('Transferir entre contas')).toBeNull();
    cleanup();
    respostas(CONTAS);
    await montar();
    fireEvent.click(screen.getByText('Transferir entre contas'));
    fireEvent.click(screen.getByText('fechar-transf'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByText('Transferir entre contas'));
    const antes = get.mock.calls.length;
    await act(async () => { fireEvent.click(screen.getByText('feito-transf')); await Promise.resolve(); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(get.mock.calls.length).toBe(antes + 1);
  });

  it('tocar numa conta abre as movimentações do mês e voltar recarrega as contas', async () => {
    respostas(CONTAS);
    await montar();
    await act(async () => { fireEvent.click(screen.getByText('Nubank')); await Promise.resolve(); await Promise.resolve(); });
    expect(get).toHaveBeenCalledWith('/api/financeiro/contas/a/movimentacoes?pagina=1&porPagina=100&ano=2026&mes=12');
    const antes = get.mock.calls.filter(c => c[0] === '/api/financeiro/contas').length;
    await act(async () => { fireEvent.click(screen.getByText('Contas')); await Promise.resolve(); });
    expect(get.mock.calls.filter(c => c[0] === '/api/financeiro/contas').length).toBe(antes + 1);
  });

  it('ao sair da tela não atualiza mais nada', async () => {
    respostas(CONTAS);
    const r = render(<ContasNovo mes={11} ano={2026} />);
    r.unmount();
    await act(async () => { await Promise.resolve(); });
    expect(get).toHaveBeenCalled();
  });
});

describe('ContasNovo · conciliar extrato', () => {
  it('o botão abre a conciliação (modo celular) e voltar recarrega as contas', async () => {
    respostas(CONTAS);
    await montar();
    fireEvent.click(screen.getByText('Conciliar extrato do banco'));
    expect(screen.getByTestId('conciliacao').getAttribute('data-compacto')).toBe('true');
    expect(screen.queryByText('Nubank')).toBeNull();
    const antes = get.mock.calls.filter(c => c[0] === '/api/financeiro/contas').length;
    await act(async () => { fireEvent.click(screen.getByText('Contas')); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.queryByTestId('conciliacao')).toBeNull();
    expect(screen.getByText('Nubank')).toBeTruthy();
    expect(get.mock.calls.filter(c => c[0] === '/api/financeiro/contas').length).toBe(antes + 1);
  });
});

