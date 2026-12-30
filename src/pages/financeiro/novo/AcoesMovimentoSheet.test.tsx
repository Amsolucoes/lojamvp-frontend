// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AcoesMovimentoSheet } from './AcoesMovimentoSheet';
import type { Movimento } from '../../../utils/movimentosNovo';

const get = vi.fn();
const post = vi.fn();
const put = vi.fn();
const del = vi.fn();
const patch = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), put: (...a: unknown[]) => put(...a), delete: (...a: unknown[]) => del(...a), patch: (...a: unknown[]) => patch(...a) } }));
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
  [get, post, put, del, patch, sucesso, erro, aoFechar, aoMudar].forEach(f => f.mockReset());
  get.mockImplementation((url: string) => (url.endsWith('/tags') ? Promise.resolve(['casa', 'viagem']) : Promise.resolve(url.includes('contas') ? CONTAS : CATS)));
  post.mockResolvedValue({}); put.mockResolvedValue({}); del.mockResolvedValue({}); patch.mockResolvedValue({});
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 29, 10));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('o que não se edita', () => {
  it('compra de cartão e venda a prazo só mostram o motivo', async () => {
    await montar(mov({ origem: 'cartao_fatura', parcela: '1/2', observacao: null, categoria: null }));
    expect(screen.getByText(/aba Cartões/)).toBeTruthy();
    expect(screen.queryByText('Editar lançamento')).toBeNull();
    expect(screen.getByText('Sem categoria · 10/12/2026')).toBeTruthy();
    expect(screen.getByText('Atrasado 19d')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Fechar'));
    expect(aoFechar).toHaveBeenCalled();
  });
  it('situações: vence hoje, a vencer e receita recebida', async () => {
    await montar(mov({ origem: 'plano', data: '2026-12-29' }));
    expect(screen.getByText('Vence hoje')).toBeTruthy();
    cleanup();
    await montar(mov({ origem: 'plano', data: '2027-01-05' }));
    expect(screen.getByText('A vencer')).toBeTruthy();
    cleanup();
    await montar(mov({ origem: 'plano', tipo: 'receita', pago: true }));
    expect(screen.getByText('Recebido')).toBeTruthy();
    cleanup();
    await montar(mov({ origem: 'plano', pago: true }));
    expect(screen.getByText('Pago')).toBeTruthy();
  });
});

describe('pagar com ajustes', () => {
  it('o link só aparece em despesa ainda prevista e quando a tela de fora sabe tratar', async () => {
    const ajustar = vi.fn();
    render(<AcoesMovimentoSheet movimento={mov()} onFechar={aoFechar} onMudou={aoMudar} onPagarComAjustes={ajustar} />);
    await fluxo();
    fireEvent.click(screen.getByRole('button', { name: 'Pagar com juros, multa ou desconto' }));
    expect(ajustar).toHaveBeenCalledWith(expect.objectContaining({ idOriginal: '1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Já aconteceu' }));
    expect(screen.queryByRole('button', { name: /juros/ })).toBeNull();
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
  it('abre direto na edição, com a frase da situação, e salva as mudanças de uma conta única', async () => {
    await montar();
    expect(screen.getByText('Editar lançamento')).toBeTruthy();
    expect(screen.getByText('Atrasado há 19 dias.')).toBeTruthy();
    expect(screen.queryByText('Velha')).toBeNull();
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Luz nova' } });
    fireEvent.click(screen.getByLabelText('Valor (R$)'));
    fireEvent.click(screen.getByLabelText('Limpar')); fireEvent.click(screen.getByLabelText('1')); fireEvent.click(screen.getByLabelText('5')); fireEvent.click(screen.getByLabelText('Confirmar'));
    await clicar('Salvar alterações');
    expect(put).toHaveBeenCalledWith('/api/financeiro/lancamentos/1?modo=unica', expect.objectContaining({ descricao: 'Luz nova', valor: 15, contaBancariaId: 'c1', formaPagamento: 'pix', tags: [] }));
    expect(post).not.toHaveBeenCalled();
    expect(sucesso).toHaveBeenCalledWith('Alterações salvas.');
    expect(aoMudar).toHaveBeenCalled();
  });
  it('frases: já aconteceu, ainda previsto, fixa e parcela', async () => {
    await montar(mov({ pago: true }));
    expect(screen.getByText(/Já aconteceu: ao mudar valor, data ou conta, o saldo é refeito\./)).toBeTruthy();
    cleanup();
    await montar(mov({ data: '2027-01-05', modo: 'fixa' }));
    expect(screen.getByText('Ainda previsto. Conta fixa mensal.')).toBeTruthy();
    cleanup();
    await montar(mov({ data: '2027-01-05', modo: 'parcelada', parcela: '2/6' }));
    expect(screen.getByText('Ainda previsto. Parcela 2/6.')).toBeTruthy();
  });
  it('mostra o que falta e não envia', async () => {
    await montar();
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: ' ' } });
    await clicar('Salvar alterações');
    expect(screen.getByRole('alert').textContent).toBe('Escreva uma descrição.');
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'x' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });
  it('receita usa as categorias de receita e a categoria é opcional', async () => {
    await montar(mov({ tipo: 'receita', categoriaId: null }));
    expect(screen.getByText('Vendas')).toBeTruthy();
    expect(screen.queryByText('🏠 Casa')).toBeNull();
    await clicar('Salvar alterações');
    expect(put.mock.calls[0][1]).toMatchObject({ categoriaId: null });
    expect(put.mock.calls[0][1]).not.toHaveProperty('formaPagamento');
  });
  it('conta que se repete: escolhe para quais vale a mudança', async () => {
    await montar(mov({ modo: 'parcelada', parcela: '2/6' }));
    expect(screen.getByLabelText('Valor da parcela')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Esta e as próximas' }));
    await clicar('Salvar alterações');
    expect(put).toHaveBeenCalledWith('/api/financeiro/lancamentos/1?modo=futuras', expect.any(Object));
    fireEvent.click(screen.getByRole('button', { name: 'Todas' }));
    await clicar('Salvar alterações');
    expect(put).toHaveBeenLastCalledWith('/api/financeiro/lancamentos/1?modo=todas', expect.any(Object));
    fireEvent.click(screen.getByRole('button', { name: 'Só esta' }));
    await clicar('Salvar alterações');
    expect(put).toHaveBeenLastCalledWith('/api/financeiro/lancamentos/1?modo=unica', expect.any(Object));
  });
  it('tags: mostra as já usadas, adiciona e manda no envio', async () => {
    await montar(mov({ tags: ['obra'] }));
    expect(screen.getByText('#obra')).toBeTruthy();
    fireEvent.click(screen.getByText('#casa'));
    await clicar('Salvar alterações');
    expect(put.mock.calls[0][1]).toMatchObject({ tags: ['obra', 'casa'] });
  });
  it('Já aconteceu dá baixa depois de salvar; Previsto numa conta paga desfaz a baixa', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Já aconteceu' }));
    expect(screen.queryByLabelText('Avisar por e-mail')).toBeNull();
    await clicar('Salvar alterações');
    expect(post).toHaveBeenCalledWith('/api/financeiro/lancamentos/1/pagamento', { pago: true });
    expect(sucesso).toHaveBeenCalledWith('Pagamento registrado!');
    cleanup();
    await montar(mov({ tipo: 'receita' }));
    fireEvent.click(screen.getByRole('button', { name: 'Já aconteceu' }));
    await clicar('Salvar alterações');
    expect(sucesso).toHaveBeenLastCalledWith('Recebimento registrado!');
    cleanup();
    await montar(mov({ pago: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Previsto' }));
    await clicar('Salvar alterações');
    expect(post).toHaveBeenLastCalledWith('/api/financeiro/lancamentos/1/pagamento', { pago: false });
    expect(sucesso).toHaveBeenLastCalledWith('Baixa desfeita.');
  });
  it('avisar por e-mail: só muda quando o usuário mexe e a conta continua prevista', async () => {
    await montar(mov({ avisar: false }));
    await clicar('Salvar alterações');
    expect(patch).not.toHaveBeenCalled();
    cleanup();
    await montar(mov({ avisar: false }));
    fireEvent.click(screen.getByLabelText('Avisar por e-mail'));
    await clicar('Salvar alterações');
    expect(patch).toHaveBeenCalledWith('/api/financeiro/lancamentos/1/avisar', { avisar: true });
  });
  it('erro do servidor aparece e a janela continua', async () => {
    put.mockRejectedValue(new Error('Conta inválida'));
    await montar();
    await clicar('Salvar alterações');
    expect(erro).toHaveBeenCalledWith('Conta inválida');
    expect(aoMudar).not.toHaveBeenCalled();
  });
  it('se a baixa falhar depois de salvar, mostra o erro do servidor', async () => {
    post.mockRejectedValue(new Error('Saldo insuficiente'));
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Já aconteceu' }));
    await clicar('Salvar alterações');
    expect(erro).toHaveBeenCalledWith('Saldo insuficiente');
    expect(aoMudar).not.toHaveBeenCalled();
  });
  it('cancelar fecha sem salvar', async () => {
    await montar();
    await clicar('Cancelar');
    expect(aoFechar).toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();
  });
  it('se as listas falharem a edição abre mesmo assim', async () => {
    get.mockRejectedValue(new Error('x'));
    await montar();
    expect(screen.getByLabelText('Conta')).toBeTruthy();
  });
  it('sair no meio da leitura das listas não atualiza nada', async () => {
    const r = render(<AcoesMovimentoSheet movimento={mov()} onFechar={aoFechar} onMudou={aoMudar} />);
    r.unmount();
    await fluxo();
    expect(get).toHaveBeenCalled();
  });
});

describe('excluir', () => {
  it('conta única: pede confirmação e exclui', async () => {
    await montar();
    await clicar('Excluir lançamento');
    await clicar('Cancelar');
    expect(screen.getByText('Editar lançamento')).toBeTruthy();
    expect(del).not.toHaveBeenCalled();
    await clicar('Excluir lançamento');
    await clicar('Excluir');
    expect(del).toHaveBeenCalledWith('/api/financeiro/lancamentos/1?modo=unica');
    expect(sucesso).toHaveBeenCalledWith('Lançamento excluído.');
    expect(aoMudar).toHaveBeenCalled();
  });
  it('conta que se repete: só esta ou todas as parcelas', async () => {
    await montar(mov({ modo: 'fixa' }));
    await clicar('Excluir lançamento');
    await clicar('Todas as parcelas');
    expect(del).toHaveBeenCalledWith('/api/financeiro/lancamentos/1?modo=todas');
    await clicar('Só esta');
    expect(del).toHaveBeenLastCalledWith('/api/financeiro/lancamentos/1?modo=unica');
  });
});
