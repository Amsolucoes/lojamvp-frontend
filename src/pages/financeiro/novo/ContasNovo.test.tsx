// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContasNovo } from './ContasNovo';

const get = vi.fn();
const post = vi.fn();
const patch = vi.fn();
const put = vi.fn();
const sucesso = vi.fn();
const erroToast = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), patch: (...a: unknown[]) => patch(...a), put: (...a: unknown[]) => put(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erroToast(m) }) }));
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
beforeEach(() => { put.mockReset(); put.mockResolvedValue({}); get.mockReset(); post.mockReset(); patch.mockReset(); sucesso.mockReset(); erroToast.mockReset(); post.mockResolvedValue({}); patch.mockResolvedValue({}); });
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
    fireEvent.click(screen.getByText('Conciliação bancária'));
    expect(screen.getByTestId('conciliacao').getAttribute('data-compacto')).toBe('true');
    expect(screen.queryByText('Nubank')).toBeNull();
    const antes = get.mock.calls.filter(c => c[0] === '/api/financeiro/contas').length;
    await act(async () => { fireEvent.click(screen.getByText('Contas')); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.queryByTestId('conciliacao')).toBeNull();
    expect(screen.getByText('Nubank')).toBeTruthy();
    expect(get.mock.calls.filter(c => c[0] === '/api/financeiro/contas').length).toBe(antes + 1);
  });
});

describe('ContasNovo · nova conta e contas desativadas', () => {
  it('cria uma conta nova e a lista recarrega', async () => {
    respostas(CONTAS);
    await montar();
    fireEvent.click(screen.getByText('Nova conta'));
    fireEvent.change(screen.getByLabelText('Nome da conta'), { target: { value: 'Carteira' } });
    const antes = get.mock.calls.filter(c => c[0] === '/api/financeiro/contas').length;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Criar conta' })); await Promise.resolve(); await Promise.resolve(); });
    expect(post).toHaveBeenCalledWith('/api/financeiro/contas', { nome: 'Carteira', saldoInicial: 0, banco: null, limite: 0 });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(get.mock.calls.filter(c => c[0] === '/api/financeiro/contas').length).toBe(antes + 1);
  });

  it('com a lista vazia ainda dá para criar a primeira conta; com erro, não', async () => {
    respostas([]);
    await montar();
    expect(screen.getByText('Nova conta')).toBeTruthy();
    cleanup();
    respostas(new Error('x'));
    await montar();
    expect(screen.queryByText('Nova conta')).toBeNull();
  });

  it('mostra as desativadas e reativa uma', async () => {
    respostas(CONTAS);
    await montar();
    expect(screen.queryByLabelText('Reativar Antiga')).toBeNull();
    fireEvent.click(screen.getByText(/Mostrar contas desativadas \(1\)/));
    const antes = get.mock.calls.filter(c => c[0] === '/api/financeiro/contas').length;
    await act(async () => { fireEvent.click(screen.getByLabelText('Reativar Antiga')); await Promise.resolve(); await Promise.resolve(); });
    expect(patch).toHaveBeenCalledWith('/api/financeiro/contas/c/ativo', {});
    expect(sucesso).toHaveBeenCalledWith('Conta reativada.');
    expect(get.mock.calls.filter(c => c[0] === '/api/financeiro/contas').length).toBe(antes + 1);
    fireEvent.click(screen.getByText(/Esconder contas desativadas/));
    expect(screen.queryByLabelText('Reativar Antiga')).toBeNull();
  });

  it('se reativar falhar, mostra o erro', async () => {
    respostas(CONTAS);
    patch.mockRejectedValue(new Error('Sem permissão'));
    await montar();
    fireEvent.click(screen.getByText(/Mostrar contas desativadas/));
    await act(async () => { fireEvent.click(screen.getByLabelText('Reativar Antiga')); await Promise.resolve(); await Promise.resolve(); });
    expect(erroToast).toHaveBeenCalledWith('Sem permissão');
  });

  it('depois de editar a conta aberta, o detalhe mostra os dados novos', async () => {
    respostas(CONTAS);
    await montar();
    await act(async () => { fireEvent.click(screen.getByText('Nubank')); await Promise.resolve(); await Promise.resolve(); });
    respostas([{ ...CONTAS[0], nome: 'Nubank Ultra' }, CONTAS[1], CONTAS[2]]);
    fireEvent.click(screen.getByLabelText('Editar conta'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByText('Nubank Ultra')).toBeTruthy();
  });
});



describe('ContasNovo · como no protótipo', () => {
  const CATS = [{ id: 'k1', nome: 'Moradia', tipo: 'pagar', icone: '🏠' }, { id: 'k2', nome: 'Salário', tipo: 'receber', icone: '💼' }, { id: 'k3', nome: 'Outros', tipo: 'ambos', icone: null }];
  function responder() {
    get.mockImplementation((url: string) => {
      if (url.includes('pagar-unificado')) return Promise.resolve([{ contaBancariaId: 'a', valor: 200, status: 'pendente' }, { contaBancariaId: 'a', valor: 999, status: 'pago' }]);
      if (url.includes('receber-unificado')) return Promise.resolve([{ contaBancariaId: 'a', valor: 50, status: 'pendente' }]);
      if (url.endsWith('/categorias')) return Promise.resolve(CATS);
      return Promise.resolve(CONTAS);
    });
  }

  it('cada conta mostra o previsto no mês e o TOTAL fica logo abaixo', async () => {
    responder();
    await montar();
    expect(screen.getByText(/previsto no mês R\$\s850,00/)).toBeTruthy();   // 1000 - 200 + 50
    expect(screen.getByText(/previsto no mês -R\$\s150,00/)).toBeTruthy();
    expect(screen.getByLabelText('Saldo total').textContent).toMatch(/TotalR\$\s850,00|Total.*850,00/i);
  });

  it('o cartão "Conciliação bancária" explica e abre a conciliação', async () => {
    responder();
    await montar();
    expect(screen.getByText(/Importe o extrato do banco \(Excel ou CSV\)/)).toBeTruthy();
    fireEvent.click(screen.getByText('Conciliação bancária'));
    expect(screen.getByTestId('conciliacao')).toBeTruthy();
  });

  it('lista as categorias de despesa e de receita (as "ambas" nas duas)', async () => {
    responder();
    await montar();
    const lista = screen.getByLabelText('Categorias');
    expect(lista.textContent).toMatch(/Despesas/);
    expect(lista.textContent).toMatch(/Receitas/);
    expect(screen.getByLabelText('Editar categoria Moradia')).toBeTruthy();
    expect(screen.getByLabelText('Editar categoria Salário')).toBeTruthy();
    expect(screen.getAllByLabelText('Editar categoria Outros')).toHaveLength(2);
  });

  it('"Nova" cria uma categoria do tipo do grupo e a lista busca de novo', async () => {
    responder();
    await montar();
    fireEvent.click(screen.getByLabelText('Nova categoria de receitas'));
    expect(screen.getByRole('dialog', { name: 'Nova categoria' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Receita' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Freela' } });
    const antes = get.mock.calls.filter(c => String(c[0]).endsWith('/categorias')).length;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Criar categoria' })); for (let i = 0; i < 6; i++) await Promise.resolve(); });
    expect(post).toHaveBeenCalledWith('/api/financeiro/categorias', { nome: 'Freela', tipo: 'receber', icone: '🏠' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(get.mock.calls.filter(c => String(c[0]).endsWith('/categorias')).length).toBe(antes + 1);
  });

  it('tocar numa categoria abre para editar', async () => {
    responder();
    await montar();
    fireEvent.click(screen.getByLabelText('Editar categoria Moradia'));
    expect(screen.getByRole('dialog', { name: 'Editar categoria' })).toBeTruthy();
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Moradia');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Casa' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); for (let i = 0; i < 6; i++) await Promise.resolve(); });
    expect(put).toHaveBeenCalledWith('/api/financeiro/categorias/k1', { nome: 'Casa', tipo: 'pagar', icone: '🏠' });
  });

  it('se o previsto ou as categorias falharem, a lista de contas continua', async () => {
    get.mockImplementation((url: string) => (url.includes('unificado') || url.endsWith('/categorias') ? Promise.reject(new Error('x')) : Promise.resolve(CONTAS)));
    await montar();
    expect(screen.getByText(/previsto no mês R\$\s1\.000,00/)).toBeTruthy();
    expect(screen.getByLabelText('Categorias')).toBeTruthy();
  });
});
