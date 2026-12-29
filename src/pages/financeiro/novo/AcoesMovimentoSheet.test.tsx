// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AcoesMovimentoSheet } from './AcoesMovimentoSheet';
import type { Movimento } from '../../../utils/movimentosNovo';

const get = vi.fn();
const post = vi.fn();
const put = vi.fn();
const del = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), put: (...a: unknown[]) => put(...a), delete: (...a: unknown[]) => del(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erro(m) }) }));

const mov = (o: Partial<Movimento> = {}): Movimento => ({
  id: 'despesa-1', tipo: 'despesa', descricao: 'Luz', observacao: 'obs', categoria: 'Casa', valor: 100, data: '2026-12-10', pago: false, parcela: null,
  origem: 'avulso', idOriginal: '1', modo: 'avulsa', contaBancariaId: 'c1', categoriaId: 'k1', formaPagamento: 'pix', ...o,
});
const CONTAS = [{ id: 'c1', nome: 'Nubank', ativa: true }, { id: 'c2', nome: 'Velha', ativa: false }];
const CATS = [{ id: 'k1', nome: 'Casa', tipo: 'pagar', icone: '🏠' }, { id: 'k2', nome: 'Vendas', tipo: 'receber', icone: null }];
const aoFechar = vi.fn();
const aoMudar = vi.fn();
const fluxo = async () => { await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); }); };
const montar = async (m: Movimento = mov()) => { render(<AcoesMovimentoSheet movimento={m} onFechar={aoFechar} onMudou={aoMudar} />); await fluxo(); };
const clicar = async (nome: string | RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: nome })); await Promise.resolve(); await Promise.resolve(); }); };

beforeEach(() => {
  [get, post, put, del, sucesso, erro, aoFechar, aoMudar].forEach(f => f.mockReset());
  get.mockImplementation((url: string) => Promise.resolve(url.includes('contas') ? CONTAS : CATS));
  post.mockResolvedValue({}); put.mockResolvedValue({}); del.mockResolvedValue({});
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 29, 10));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('detalhe e baixa', () => {
  it('mostra o movimento e a situação', async () => {
    await montar();
    expect(screen.getByText('Luz')).toBeTruthy();
    expect(screen.getByText('10/12/2026', { exact: false })).toBeTruthy();
    expect(screen.getByText('obs')).toBeTruthy();
    expect(screen.getByText('Atrasado 19d')).toBeTruthy();
  });
  it('marca como pago', async () => {
    await montar();
    await clicar('Marcar como pago');
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/1/pagamento', { pago: true });
    expect(sucesso).toHaveBeenCalledWith('Pagamento registrado!');
    expect(aoMudar).toHaveBeenCalled();
  });
  it('receita: marcar como recebido; já recebida: desfazer baixa', async () => {
    await montar(mov({ tipo: 'receita' }));
    await clicar('Marcar como recebido');
    expect(sucesso).toHaveBeenCalledWith('Recebimento registrado!');
    cleanup();
    await montar(mov({ pago: true }));
    expect(screen.getByText('Pago')).toBeTruthy();
    await clicar('Desfazer baixa');
    expect(post).toHaveBeenLastCalledWith('/api/financeiro/lancamentos/1/pagamento', { pago: false });
    expect(sucesso).toHaveBeenLastCalledWith('Baixa desfeita.');
  });
  it('mostra o erro do servidor e não fecha', async () => {
    post.mockRejectedValue(new Error('Saldo insuficiente'));
    await montar();
    await clicar('Marcar como pago');
    expect(erro).toHaveBeenCalledWith('Saldo insuficiente');
    expect(aoMudar).not.toHaveBeenCalled();
  });
  it('situações: vence hoje, a vencer e receita recebida', async () => {
    await montar(mov({ data: '2026-12-29' }));
    expect(screen.getByText('Vence hoje')).toBeTruthy();
    cleanup();
    await montar(mov({ data: '2027-01-05' }));
    expect(screen.getByText('A vencer')).toBeTruthy();
    cleanup();
    await montar(mov({ tipo: 'receita', pago: true }));
    expect(screen.getByText('Recebido')).toBeTruthy();
  });
  it('compra de cartão e venda a prazo não têm ações, só o motivo', async () => {
    await montar(mov({ origem: 'cartao_fatura', parcela: '1/2', observacao: null, categoria: null }));
    expect(screen.getByText(/aba Cartões/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(screen.getByText('Sem categoria · 10/12/2026')).toBeTruthy();
  });
  it('fechar', async () => {
    await montar();
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(aoFechar).toHaveBeenCalled();
  });
});

describe('pagar com ajustes', () => {
  it('o botão só aparece em despesa pendente e quando a tela de fora sabe tratar', async () => {
    const ajustar = vi.fn();
    render(<AcoesMovimentoSheet movimento={mov()} onFechar={aoFechar} onMudou={aoMudar} onPagarComAjustes={ajustar} />);
    await fluxo();
    fireEvent.click(screen.getByRole('button', { name: 'Pagar com juros, multa ou desconto' }));
    expect(ajustar).toHaveBeenCalledWith(expect.objectContaining({ idOriginal: '1' }));
    cleanup();
    render(<AcoesMovimentoSheet movimento={mov({ pago: true })} onFechar={aoFechar} onMudou={aoMudar} onPagarComAjustes={ajustar} />);
    expect(screen.queryByRole('button', { name: /juros/ })).toBeNull();
    cleanup();
    render(<AcoesMovimentoSheet movimento={mov({ tipo: 'receita' })} onFechar={aoFechar} onMudou={aoMudar} onPagarComAjustes={ajustar} />);
    expect(screen.queryByRole('button', { name: /juros/ })).toBeNull();
    cleanup();
    await montar();
    expect(screen.queryByRole('button', { name: /juros/ })).toBeNull();
  });
});

describe('editar', () => {
  const abrirEdicao = async (m: Movimento = mov()) => { await montar(m); await clicar('Editar'); await fluxo(); };
  it('salva as mudanças de uma conta única', async () => {
    await abrirEdicao();
    expect(screen.queryByText('Velha')).toBeNull();
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Luz nova' } });
    fireEvent.click(screen.getByLabelText('Valor'));
    fireEvent.click(screen.getByLabelText('Limpar')); fireEvent.click(screen.getByLabelText('1')); fireEvent.click(screen.getByLabelText('5')); fireEvent.click(screen.getByLabelText('Confirmar'));
    await clicar('Salvar');
    expect(put).toHaveBeenCalledWith('/api/financeiro/lancamentos/1?modo=unica', expect.objectContaining({ descricao: 'Luz nova', valor: 15, contaBancariaId: 'c1', formaPagamento: 'pix' }));
    expect(sucesso).toHaveBeenCalledWith('Alterações salvas.');
    expect(aoMudar).toHaveBeenCalled();
  });
  it('mostra o que falta e não envia', async () => {
    await abrirEdicao();
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: ' ' } });
    await clicar('Salvar');
    expect(screen.getByRole('alert').textContent).toBe('Escreva uma descrição.');
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'x' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });
  it('receita usa as categorias de receita e a categoria é opcional', async () => {
    await abrirEdicao(mov({ tipo: 'receita', categoriaId: null }));
    expect(screen.getByText('Vendas')).toBeTruthy();
    expect(screen.queryByText('🏠 Casa')).toBeNull();
    await clicar('Salvar');
    expect(put.mock.calls[0][1]).toMatchObject({ categoriaId: null });
    expect(put.mock.calls[0][1]).not.toHaveProperty('formaPagamento');
  });
  it('conta que se repete pergunta para quais vale a mudança', async () => {
    await abrirEdicao(mov({ modo: 'parcelada', parcela: '2/6' }));
    expect(screen.getByLabelText('Valor da parcela')).toBeTruthy();
    await clicar('Esta e as próximas');
    expect(put).toHaveBeenCalledWith('/api/financeiro/lancamentos/1?modo=futuras', expect.any(Object));
    await clicar('Todas');
    expect(put).toHaveBeenLastCalledWith('/api/financeiro/lancamentos/1?modo=todas', expect.any(Object));
    await clicar('Só esta');
    expect(put).toHaveBeenLastCalledWith('/api/financeiro/lancamentos/1?modo=unica', expect.any(Object));
  });
  it('voltar sai da edição sem salvar', async () => {
    await abrirEdicao();
    await clicar('Voltar');
    expect(screen.getByRole('button', { name: 'Editar' })).toBeTruthy();
    expect(put).not.toHaveBeenCalled();
  });
  it('erro do servidor aparece e a janela continua', async () => {
    put.mockRejectedValue(new Error('Conta inválida'));
    await abrirEdicao();
    await clicar('Salvar');
    expect(erro).toHaveBeenCalledWith('Conta inválida');
    expect(aoMudar).not.toHaveBeenCalled();
  });
  it('se as listas falharem a edição abre mesmo assim', async () => {
    get.mockRejectedValue(new Error('x'));
    await abrirEdicao();
    expect(screen.getByLabelText('Conta')).toBeTruthy();
  });
  it('sair no meio da leitura das listas não atualiza nada', async () => {
    const r = render(<AcoesMovimentoSheet movimento={mov()} onFechar={aoFechar} onMudou={aoMudar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    r.unmount();
    await fluxo();
    expect(get).toHaveBeenCalled();
  });
});

describe('excluir', () => {
  it('conta única: pede confirmação e exclui', async () => {
    await montar();
    await clicar('Excluir');
    await clicar('Cancelar');
    expect(del).not.toHaveBeenCalled();
    await clicar('Excluir');
    await clicar('Excluir');
    expect(del).toHaveBeenCalledWith('/api/financeiro/lancamentos/1?modo=unica');
    expect(sucesso).toHaveBeenCalledWith('Lançamento excluído.');
    expect(aoMudar).toHaveBeenCalled();
  });
  it('conta que se repete: só esta ou todas as parcelas', async () => {
    await montar(mov({ modo: 'fixa' }));
    await clicar('Excluir');
    await clicar('Todas as parcelas');
    expect(del).toHaveBeenCalledWith('/api/financeiro/lancamentos/1?modo=todas');
    await clicar('Só esta');
    expect(del).toHaveBeenLastCalledWith('/api/financeiro/lancamentos/1?modo=unica');
  });
});
