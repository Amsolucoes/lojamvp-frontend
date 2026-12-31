// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CompraCartaoSheet } from './CompraCartaoSheet';

const get = vi.fn();
const post = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) } }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => ({ sucesso: (m: string) => sucesso(m), erro: (m: string) => erro(m) }) }));

const CATS = [{ id: 'k1', nome: 'Casa', tipo: 'pagar', icone: '🏠' }, { id: 'k2', nome: 'Vendas', tipo: 'receber', icone: null }, { id: 'k3', nome: 'Empréstimo', tipo: 'ambos', icone: null }];
const CARTOES = [{ id: 'c1', nome: 'Nubank', bandeira: 'mastercard', ativo: true }, { id: 'c2', nome: 'Itaú Azul', bandeira: 'visa', ativo: true }, { id: 'c3', nome: 'Velho', ativo: false }];
const aoFechar = vi.fn();
const aoCriar = vi.fn();
const fluxo = async () => { await act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); }); };
const montar = async () => { render(<CompraCartaoSheet cartaoId="c1" cartaoNome="Nubank" visual={{ fundo: '#8A05BE', texto: '#fff' }} onFechar={aoFechar} onCriada={aoCriar} />); await fluxo(); };
const tecla = (t: string) => fireEvent.click(screen.getByLabelText(t));
const valor = (...ts: string[]) => { fireEvent.click(screen.getByLabelText(/^Valor/)); ts.forEach(tecla); tecla('Confirmar'); };
const lancar = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Salvar' })); await Promise.resolve(); await Promise.resolve(); }); };
const base = () => { fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Mercado' } }); fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'k1' } }); };

beforeEach(() => {
  [get, post, sucesso, erro, aoFechar, aoCriar].forEach(f => f.mockReset());
  get.mockImplementation((url: string) => Promise.resolve(url.endsWith('/cartoes') ? CARTOES : CATS)); post.mockResolvedValue({});
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 29, 10));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

// Compra no cartão não tem "pago": o que vale é a data da compra (passada, de hoje ou futura), que decide em qual fatura ela cai.
describe('CompraCartaoSheet — data da compra passada, de hoje e futura', () => {
  const mudarData = (iso: string) => fireEvent.change(screen.getByLabelText('Data da compra'), { target: { value: iso } });

  it.each([['ontem', '2026-12-28'], ['hoje', '2026-12-29'], ['amanhã', '2026-12-30'], ['mês que vem', '2027-01-15'], ['mês passado', '2026-11-10']])('compra única com data de %s vai com a data informada', async (_n, dia) => {
    await montar(); valor('4', '5'); base(); mudarData(dia);
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/lancamentos', expect.objectContaining({ valor: 45, dataCompra: dia }));
    expect(erro).not.toHaveBeenCalled();
  });

  it.each([['ontem', '2026-12-28'], ['hoje', '2026-12-29'], ['amanhã', '2026-12-30']])('parcelada manda a data da 1ª compra (%s)', async (_n, dia) => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Parcelada' }));
    valor('9', '0'); base(); fireEvent.change(screen.getByLabelText('1ª compra'), { target: { value: dia } });
    fireEvent.change(screen.getByLabelText('Número de parcelas'), { target: { value: '4' } });
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/lancamentos/parcelado', expect.objectContaining({ valorParcela: 90, totalParcelas: 4, dataCompra: dia }));
  });

  it('assinatura (fixa) manda o dia do mês da data escolhida', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Assinatura' }));
    valor('3', '0'); base(); mudarData('2026-12-05');
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/fixos', expect.objectContaining({ valor: 30, diaCompra: 5 }));
  });

  it('à noite (23h30) a data padrão é o dia local', async () => {
    vi.setSystemTime(new Date(2026, 11, 29, 23, 30));
    await montar(); valor('4', '5'); base();
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/lancamentos', expect.objectContaining({ dataCompra: '2026-12-29' }));
  });
});

describe('CompraCartaoSheet', () => {
  it('só mostra categorias de despesa e as "ambas"', async () => {
    await montar();
    expect(screen.getByText('🏠 Casa')).toBeTruthy();
    expect(screen.getByText('Empréstimo')).toBeTruthy();
    expect(screen.queryByText('Vendas')).toBeNull();
  });
  it('lança uma compra única', async () => {
    await montar();
    valor('4', '5'); base();
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/lancamentos', { descricao: 'Mercado', categoriaId: 'k1', observacao: null, tags: [], valor: 45, dataCompra: '2026-12-29' });
    expect(sucesso).toHaveBeenCalledWith('Compra lançada!');
    expect(aoCriar).toHaveBeenCalled();
  });
  it('parcelada pede o valor de cada parcela e quantas são', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Parcelada' }));
    expect(screen.getByLabelText('Valor da parcela')).toBeTruthy();
    valor('9', '0'); base();
    fireEvent.change(screen.getByLabelText('Número de parcelas'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText(/^Observação/), { target: { value: 'TV' } });
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/lancamentos/parcelado', expect.objectContaining({ valorParcela: 90, totalParcelas: 6, observacao: 'TV' }));
  });
  it('fixa usa o dia da data escolhida', async () => {
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Assinatura' }));
    fireEvent.change(screen.getByLabelText('Data da compra'), { target: { value: '2026-12-05' } });
    valor('3', '0'); base();
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c1/fixos', expect.objectContaining({ valor: 30, diaCompra: 5 }));
  });
  it('avisa o que falta e não envia', async () => {
    await montar();
    await lancar();
    expect(screen.getByRole('alert').textContent).toBe('Informe o valor.');
    valor('1');
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'x' } });
    expect(screen.queryByRole('alert')).toBeNull();
    await lancar();
    expect(screen.getByRole('alert').textContent).toBe('Escolha a categoria.');
    expect(post).not.toHaveBeenCalled();
  });
  it('mostra o erro do servidor e mantém a janela', async () => {
    post.mockRejectedValue(new Error('Limite estourado'));
    await montar();
    valor('1'); base();
    await lancar();
    expect(erro).toHaveBeenCalledWith('Limite estourado');
    expect(aoCriar).not.toHaveBeenCalled();
  });
  it('tags: adiciona e manda junto', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.endsWith('/tags') ? ['casa'] : url.endsWith('/cartoes') ? CARTOES : CATS));
    await montar();
    fireEvent.click(screen.getByText('#casa'));
    valor('4'); base();
    await lancar();
    expect(post.mock.calls[0][1]).toMatchObject({ tags: ['casa'] });
  });
  it('mostra o cartão escolhido com a bandeira e deixa trocar de cartão (só os ativos)', async () => {
    await montar();
    expect(screen.getByText('💳 Nubank')).toBeTruthy();
    expect(screen.getByText('MASTERCARD')).toBeTruthy();
    expect(screen.queryByText('Velho')).toBeNull();
    fireEvent.change(screen.getByLabelText('Cartão'), { target: { value: 'c2' } });
    expect(screen.getByText('💳 Itaú Azul')).toBeTruthy();
    expect(screen.getByText('VISA')).toBeTruthy();
    valor('7'); base();
    await lancar();
    expect(post).toHaveBeenCalledWith('/api/financeiro/cartoes/c2/lancamentos', expect.objectContaining({ valor: 7 }));
  });
  it('a ordem da repetição é à vista, assinatura, parcelada', async () => {
    await montar();
    const grupo = screen.getByRole('group', { name: 'Repetição' });
    expect(Array.from(grupo.querySelectorAll('button')).map(b => b.textContent)).toEqual(['À vista', 'Assinatura', 'Parcelada']);
  });
  it('funciona mesmo se a lista de categorias falhar; fechar não envia', async () => {
    get.mockRejectedValue(new Error('x'));
    await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(aoFechar).toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });
  it('ao sair da tela não atualiza mais nada', async () => {
    const r = render(<CompraCartaoSheet cartaoId="c1" cartaoNome="N" visual={{ fundo: '#000', texto: '#fff' }} onFechar={aoFechar} onCriada={aoCriar} />);
    r.unmount();
    await fluxo();
    expect(get).toHaveBeenCalled();
  });
});
