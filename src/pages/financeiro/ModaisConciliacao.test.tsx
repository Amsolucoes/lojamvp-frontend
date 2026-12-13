// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { linhaExtrato } from './__fixtures__/conciliacao';

const get = vi.fn();
vi.mock('../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));

import { ConfirmarLoteExtratoModal } from './ConfirmarLoteExtratoModal';
import { CriarLancamentoExtratoModal } from './CriarLancamentoExtratoModal';
import { EscolherLancamentoModal } from './EscolherLancamentoModal';

// Promessa rejeitada já "tratada": o vitest acompanha o resultado do mock por uma cópia da promessa e a tomaria por rejeição sem tratamento
const rejeitada = (msg: string) => { const p = Promise.reject(new Error(msg)); p.catch(() => {}); return p; };

beforeEach(() => { get.mockClear(); get.mockImplementation(() => Promise.resolve([])); });
afterEach(cleanup);

describe('CriarLancamentoExtratoModal', () => {
  const categorias = [{ id: 'a', nome: 'Aluguel', tipo: 'pagar' }, { id: 'b', nome: 'Vendas', tipo: 'receber' }];

  it('entrada oferece só categorias de receita e explica que será uma entrada já recebida na data certa', () => {
    render(<CriarLancamentoExtratoModal linha={linhaExtrato({ valor: 500, data: '2026-12-07T00:00:00Z' })} categorias={categorias} contaNome="Santander" salvando={false} onConfirmar={vi.fn()} onFechar={vi.fn()} />);
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Sem categoria', 'Vendas']);
    expect(screen.getByText(/uma entrada já recebida/)).toBeTruthy();
    expect(screen.getByText(/07\/12\/2026/)).toBeTruthy();
    expect(screen.getByText('Santander')).toBeTruthy();
  });

  it('sem escolher categoria envia categoriaId nulo e a descrição da linha', () => {
    const onConfirmar = vi.fn();
    render(<CriarLancamentoExtratoModal linha={linhaExtrato({ descricao: 'TARIFA' })} categorias={categorias} contaNome="Santander" salvando={false} onConfirmar={onConfirmar} onFechar={vi.fn()} />);
    fireEvent.click(screen.getByText('Criar lançamento', { selector: 'button.btn-primary' }));
    expect(onConfirmar).toHaveBeenCalledWith({ categoriaId: null, descricao: 'TARIFA' });
  });

  it('enquanto salva, os botões ficam desligados', () => {
    render(<CriarLancamentoExtratoModal linha={linhaExtrato()} categorias={[]} contaNome="X" salvando onConfirmar={vi.fn()} onFechar={vi.fn()} />);
    expect((screen.getByText('Criando…') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByText('Cancelar') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('EscolherLancamentoModal', () => {
  const lista = [{ id: 'l1', tipo: 'pagar', status: 'pendente', descricao: 'Seguro', valor: 300, vencimento: '2026-12-06T00:00:00Z', contaBancariaId: 'c', contaNome: 'Itaú' }];

  it('lista os lançamentos com data sem deslocar e escolhe um', async () => {
    get.mockResolvedValue(lista);
    const onEscolher = vi.fn();
    render(<EscolherLancamentoModal linha={linhaExtrato()} pagos={false} onEscolher={onEscolher} onFechar={vi.fn()} />);

    await screen.findByText('Seguro');
    expect(screen.getByText(/R\$ 300,00 · vence 06\/12 · Itaú/)).toBeTruthy();
    fireEvent.click(screen.getByText('Escolher'));
    expect(onEscolher).toHaveBeenCalledWith(lista[0]);
  });

  it('sem resultados mostra mensagem diferente para pendentes e para pagos', async () => {
    get.mockResolvedValue([]);
    const { unmount } = render(<EscolherLancamentoModal linha={linhaExtrato()} pagos={false} onEscolher={vi.fn()} onFechar={vi.fn()} />);
    expect(await screen.findByText('Nenhuma conta pendente encontrada.')).toBeTruthy();
    unmount();
    render(<EscolherLancamentoModal linha={linhaExtrato()} pagos onEscolher={vi.fn()} onFechar={vi.fn()} />);
    expect(await screen.findByText('Nenhum lançamento pago encontrado nesta conta.')).toBeTruthy();
  });

  it('falha ao buscar mostra o motivo', async () => {
    get.mockImplementation(() => rejeitada('Sem conexão'));
    render(<EscolherLancamentoModal linha={linhaExtrato()} pagos={false} onEscolher={vi.fn()} onFechar={vi.fn()} />);
    expect((await screen.findByRole('alert')).textContent).toBe('Sem conexão');
  });

  it('só a última busca vale (resposta atrasada de uma busca antiga é descartada)', async () => {
    let liberarPrimeira: (v: unknown) => void = () => {};
    get.mockReturnValueOnce(new Promise(r => { liberarPrimeira = r; })).mockResolvedValue([{ ...lista[0], id: 'novo', descricao: 'Resultado novo' }]);
    render(<EscolherLancamentoModal linha={linhaExtrato()} pagos={false} onEscolher={vi.fn()} onFechar={vi.fn()} />);
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1));   // a primeira busca (que vai demorar) já saiu

    fireEvent.change(screen.getByLabelText('Buscar lançamento'), { target: { value: 'novo' } });
    await screen.findByText('Resultado novo');
    liberarPrimeira([{ ...lista[0], descricao: 'Resultado velho' }]);

    await waitFor(() => expect(screen.queryByText('Resultado velho')).toBeNull());
    expect(screen.getByText('Resultado novo')).toBeTruthy();
  });
});

describe('ConfirmarLoteExtratoModal', () => {
  it('avisa quantas linhas ficaram de fora por não terem conta escolhida', () => {
    render(<ConfirmarLoteExtratoModal itens={[{ linha: linhaExtrato(), descricaoLancamento: 'Aluguel', valorLancamento: 1200 }]} semEscolha={2} enviando={false} onConfirmar={vi.fn()} onFechar={vi.fn()} />);
    expect(screen.getByText(/2 linhas selecionadas não têm conta escolhida e ficarão de fora/)).toBeTruthy();
    expect(screen.getByText('Confirmar 1')).toBeTruthy();
  });

  it('sem itens não dá para confirmar', () => {
    render(<ConfirmarLoteExtratoModal itens={[]} semEscolha={1} enviando={false} onConfirmar={vi.fn()} onFechar={vi.fn()} />);
    expect((screen.getByText('Confirmar 0') as HTMLButtonElement).disabled).toBe(true);
  });
});
