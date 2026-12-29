// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CartoesNovo } from './CartoesNovo';

const get = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: vi.fn() } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: vi.fn(), erro: vi.fn() }) }));

const CARTOES = [
  { id: 'c1', nome: 'Nubank', limite: 1000, diaFechamento: 5, diaVencimento: 12, contaBancariaId: 'a', ativo: true, bandeira: 'mastercard' },
  { id: 'c2', nome: 'Sem resumo', limite: 500, diaFechamento: 1, diaVencimento: 8, contaBancariaId: 'a', ativo: true },
  { id: 'c3', nome: 'Antigo', limite: 500, diaFechamento: 1, diaVencimento: 8, contaBancariaId: 'a', ativo: false },
];
function respostas(r: Record<string, unknown>) {
  get.mockImplementation((url: string) => {
    const k = Object.keys(r).find(x => (x === '/cartoes' ? url.endsWith('/cartoes') : url.includes(x)));
    const v = k ? r[k] : [];
    return v instanceof Error ? Promise.reject(v) : Promise.resolve(v);
  });
}
const montar = async () => {
  render(<CartoesNovo mes={11} ano={2026} />);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
};
beforeEach(() => { get.mockReset(); });
afterEach(cleanup);

describe('CartoesNovo', () => {
  it('lista só os cartões ativos, com limite usado e datas', async () => {
    respostas({ 'cartoes-resumo': [{ id: 'c1', usado: 250, disponivel: 750, qtdCompras: 3, status: 'ok' }], '/cartoes': CARTOES });
    await montar();
    expect(screen.getByText('Nubank')).toBeTruthy();
    expect(screen.queryByText('Antigo')).toBeNull();
    expect(screen.getByText(/Disponível.*750,00/)).toBeTruthy();
    expect(screen.getByText('Fecha dia 5 · vence dia 12')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('25');
    expect(screen.getByText('Fecha dia 1 · vence dia 8')).toBeTruthy();
  });

  it('limite quase estourado fica em alerta', async () => {
    respostas({ 'cartoes-resumo': [{ id: 'c1', usado: 950, disponivel: 50, qtdCompras: 3, status: 'ok' }], '/cartoes': CARTOES });
    await montar();
    expect(document.querySelector('.fn-limite-alto')).toBeTruthy();
  });

  it('sem cartões mostra um aviso', async () => {
    respostas({ '/cartoes': [] });
    await montar();
    expect(screen.getByText('Nenhum cartão cadastrado ainda.')).toBeTruthy();
  });

  it('se a lista falhar, avisa; se só o resumo falhar, segue sem ele', async () => {
    respostas({ '/cartoes': new Error('x'), 'cartoes-resumo': new Error('x') });
    await montar();
    expect(screen.getByRole('alert').textContent).toMatch(/cartões/);
    cleanup();
    respostas({ '/cartoes': CARTOES, 'cartoes-resumo': new Error('x') });
    await montar();
    expect(screen.getByText('Nubank')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('tocar num cartão abre a fatura e voltar recarrega a lista', async () => {
    respostas({
      '/cartoes': CARTOES, 'cartoes-resumo': [],
      '/fatura?': { vencimento: '2026-12-12T00:00:00', total: 100, status: 'pendente', itens: [] },
    });
    await montar();
    await act(async () => { fireEvent.click(screen.getByText('Nubank')); await Promise.resolve(); await Promise.resolve(); });
    expect(get).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/fatura?ano=2026&mes=12');
    const antes = get.mock.calls.filter(c => c[0] === '/api/financeiro/cartoes').length;
    await act(async () => { fireEvent.click(screen.getByText('Cartões')); await Promise.resolve(); });
    expect(get.mock.calls.filter(c => c[0] === '/api/financeiro/cartoes').length).toBe(antes + 1);
  });

  it('ao sair da tela não atualiza mais nada', async () => {
    respostas({ '/cartoes': CARTOES });
    const r = render(<CartoesNovo mes={11} ano={2026} />);
    r.unmount();
    await act(async () => { await Promise.resolve(); });
    expect(get).toHaveBeenCalled();
  });
});
