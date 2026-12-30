// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CartoesNovo } from './CartoesNovo';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), put: vi.fn() } }));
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
beforeEach(() => { get.mockReset(); post.mockReset(); post.mockResolvedValue({}); });
afterEach(cleanup);

describe('CartoesNovo', () => {
  it('lista só os cartões ativos, com limite usado e datas', async () => {
    respostas({ 'cartoes-resumo': [{ id: 'c1', usado: 250, disponivel: 750, qtdCompras: 3, status: 'ok' }], '/cartoes': CARTOES });
    await montar();
    expect(screen.getByText('Nubank')).toBeTruthy();
    expect(screen.queryByText('Antigo')).toBeNull();
    expect(screen.getByText(/Usado.*250,00/)).toBeTruthy();
    expect(screen.getByText(/Disponível.*750,00/)).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('25');
    expect(screen.getByText('MASTERCARD')).toBeTruthy();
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

describe('CartoesNovo · novo cartão', () => {
  it('o botão cria um cartão e a lista recarrega', async () => {
    respostas({ '/cartoes': CARTOES, 'cartoes-resumo': [], '/contas': [{ id: 'a', nome: 'Conta', ativa: true }] });
    await montar();
    fireEvent.click(screen.getByText('Novo cartão'));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Novo' } });
    const antes = get.mock.calls.filter(c => c[0] === '/api/financeiro/cartoes').length;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); });
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes', expect.objectContaining({ nome: 'Novo' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(get.mock.calls.filter(c => c[0] === '/api/financeiro/cartoes').length).toBe(antes + 1);
  });

  it('com a lista vazia o botão de novo cartão continua lá; com erro, não', async () => {
    respostas({ '/cartoes': [] });
    await montar();
    expect(screen.getByText('Novo cartão')).toBeTruthy();
    cleanup();
    respostas({ '/cartoes': new Error('x') });
    await montar();
    expect(screen.queryByText('Novo cartão')).toBeNull();
  });

  it('depois de editar o cartão aberto, a fatura mostra os dados novos', async () => {
    respostas({ '/cartoes': CARTOES, 'cartoes-resumo': [], '/fatura?': { vencimento: '2026-12-12T00:00:00', total: 0, status: 'pendente', itens: [] }, '/contas': [{ id: 'a', nome: 'Conta', ativa: true }] });
    await montar();
    await act(async () => { fireEvent.click(screen.getByText('Nubank')); await Promise.resolve(); await Promise.resolve(); });
    respostas({ '/cartoes': [{ ...CARTOES[0], nome: 'Nubank Ultra' }], 'cartoes-resumo': [], '/fatura?': { vencimento: '2026-12-12T00:00:00', total: 0, status: 'pendente', itens: [] }, '/contas': [{ id: 'a', nome: 'Conta', ativa: true }] });
    fireEvent.click(screen.getByLabelText('Editar cartão'));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByText('Nubank Ultra')).toBeTruthy();
  });

  it('o cartão é preenchido com a cor do banco da conta (e o texto escuro quando a cor é clara)', async () => {
    respostas({
      '/cartoes': [
        { ...CARTOES[0], contaBancariaId: 'k1' },
        { ...CARTOES[1], contaBancariaId: 'k2' },
      ],
      'cartoes-resumo': [],
      '/contas': [{ id: 'k1', banco: 'nubank' }, { id: 'k2', banco: 'bb' }],
    });
    await montar();
    const roxo = screen.getByRole('button', { name: /Nubank/ });
    expect(roxo.style.color).toBe('rgb(255, 255, 255)');
    expect(roxo.style.background).toContain('#8A05BE');
    expect(screen.getByRole('button', { name: /Sem resumo/ }).style.color).toBe('rgb(17, 17, 17)');
  });

  it('mostra o total das faturas do mês e o que ainda falta pagar (a paga não entra)', async () => {
    respostas({
      '/cartoes': CARTOES, 'cartoes-resumo': [],
      '/fatura?': { vencimento: '2026-12-12T00:00:00', total: 100, status: 'pendente', itens: [] },
    });
    await montar();
    const resumo = screen.getByLabelText('Faturas do mês');
    expect(resumo.textContent).toMatch(/Faturas de dezembro/);
    expect(resumo.textContent).toMatch(/R\$\s200,00/);
    expect(resumo.textContent).toMatch(/Ainda a pagar.*R\$\s200,00/);
    expect(get).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/fatura?ano=2026&mes=12');
    cleanup();
    respostas({ '/cartoes': CARTOES, 'cartoes-resumo': [], '/fatura?': { vencimento: '2026-12-12T00:00:00', total: 100, status: 'pago', pagoEm: '2026-12-10T00:00:00', itens: [] } });
    await montar();
    expect(screen.getByLabelText('Faturas do mês').textContent).toMatch(/Ainda a pagar.*R\$\s0,00/);
    expect(screen.getAllByText('✓ Paga em 10 dez').length).toBeGreaterThan(0);
  });

  it('cada cartão tem a cor do banco pelo nome (a Caixa leva o amarelo) e, sem pista, a do banco da conta', async () => {
    respostas({
      '/cartoes': [{ ...CARTOES[0], nome: 'Caixa Empresarial', contaBancariaId: 'k1' }, { ...CARTOES[1], nome: 'Cartão da loja', contaBancariaId: 'k2' }],
      'cartoes-resumo': [], '/contas': [{ id: 'k1', banco: 'santander' }, { id: 'k2', banco: 'nubank' }], '/fatura?': { vencimento: '2026-12-12T00:00:00', total: 1, status: 'pendente', itens: [] },
    });
    await montar();
    expect((screen.getByRole('button', { name: /Caixa Empresarial/ })).style.background).toContain('#f39200');
    expect((screen.getByRole('button', { name: /Cartão da loja/ })).style.background).toContain('#8A05BE');
  });

  it('fatura que falha some do total sem quebrar; a nota do vencimento aparece embaixo', async () => {
    respostas({ '/cartoes': CARTOES, 'cartoes-resumo': [], '/fatura?': new Error('x') });
    await montar();
    expect(screen.getByLabelText('Faturas do mês').textContent).toMatch(/R\$\s0,00/);
    expect(screen.getByText(/aparece como previsto na conta que paga/)).toBeTruthy();
  });
});
