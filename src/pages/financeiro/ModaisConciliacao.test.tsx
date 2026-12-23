// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { linhaExtrato } from './__fixtures__/conciliacao';

const get = vi.fn();
vi.mock('../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a) } }));

import { ConfirmarLoteExtratoModal } from './ConfirmarLoteExtratoModal';
import { CriarLancamentoExtratoModal } from './CriarLancamentoExtratoModal';
import { EscolherLancamentoModal } from './EscolherLancamentoModal';
import { PagarFaturaExtratoModal } from './PagarFaturaExtratoModal';
import { TransferenciaExtratoModal } from './TransferenciaExtratoModal';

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
    expect((screen.getByLabelText(/Data do recebimento/) as HTMLInputElement).value).toBe('2026-12-07');
    expect(screen.getByText('Santander')).toBeTruthy();
  });

  it('sem escolher categoria envia categoriaId nulo e a descrição da linha', () => {
    const onConfirmar = vi.fn();
    render(<CriarLancamentoExtratoModal linha={linhaExtrato({ descricao: 'TARIFA' })} categorias={categorias} contaNome="Santander" salvando={false} onConfirmar={onConfirmar} onFechar={vi.fn()} />);
    fireEvent.click(screen.getByText('Criar lançamento', { selector: 'button.btn-primary' }));
    expect(onConfirmar).toHaveBeenCalledWith({ categoriaId: null, descricao: 'TARIFA', data: '2026-12-03' });
  });

  it('enquanto salva, os botões ficam desligados', () => {
    render(<CriarLancamentoExtratoModal linha={linhaExtrato()} categorias={[]} contaNome="X" salvando onConfirmar={vi.fn()} onFechar={vi.fn()} />);
    expect((screen.getByText('Criando…') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByText('Cancelar') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('CriarLancamentoExtratoModal — data', () => {
  it('permite corrigir o dia (débito de sábado que o banco lançou na segunda) e envia a data escolhida', () => {
    const onConfirmar = vi.fn();
    render(<CriarLancamentoExtratoModal linha={linhaExtrato({ data: '2026-12-14T12:00:00Z', valor: -30 })} categorias={[]} contaNome="Santander" salvando={false} onConfirmar={onConfirmar} onFechar={vi.fn()} />);
    const campo = screen.getByLabelText(/Data do pagamento/) as HTMLInputElement;
    expect(campo.value).toBe('2026-12-14');
    expect(screen.getByText(/O extrato mostra 14\/12\/2026/)).toBeTruthy();

    fireEvent.change(campo, { target: { value: '2026-12-12' } });
    fireEvent.click(screen.getByText('Criar lançamento', { selector: 'button.btn-primary' }));

    expect(onConfirmar).toHaveBeenCalledWith({ categoriaId: null, descricao: 'ALUGUEL LOJA IMOBILIÁRIA', data: '2026-12-12' });
  });

  it('data vazia ou futura bloqueia o botão e mostra o motivo', () => {
    const onConfirmar = vi.fn();
    render(<CriarLancamentoExtratoModal linha={linhaExtrato()} categorias={[]} contaNome="Santander" salvando={false} onConfirmar={onConfirmar} onFechar={vi.fn()} />);
    const campo = screen.getByLabelText(/Data do pagamento/);
    fireEvent.change(campo, { target: { value: '' } });
    expect(screen.getByText('Informe a data.')).toBeTruthy();
    expect((screen.getByText('Criar lançamento', { selector: 'button.btn-primary' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(campo, { target: { value: '2999-01-01' } });
    expect(screen.getByText('A data não pode ser no futuro.')).toBeTruthy();
    expect((screen.getByText('Criar lançamento', { selector: 'button.btn-primary' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

const previsaoApi = (o = {}) => ({
  cartaoId: 'c1', cartaoNome: 'Mercado Pago', taxaJurosMensal: 8, ano: 2026, mes: 12, vencimento: '2026-12-14T12:00:00Z', status: 'pendente',
  totalCompras: 488.23, antecipado: 0, parcelasDoMes: 0, devido: 488.23, valorDoExtrato: 187.47, formaSugerida: 'parcelado',
  meses: [{ ano: 2026, mes: 11, vencimento: '2026-11-14T12:00:00Z', status: 'pago' }, { ano: 2026, mes: 12, vencimento: '2026-12-14T12:00:00Z', status: 'pendente' }, { ano: 2027, mes: 1, vencimento: '2027-01-14T12:00:00Z', status: 'pendente' }], ...o,
});
const cartoes = [{ id: 'c1', nome: 'Mercado Pago', ativo: true, taxaJurosMensal: 8 }, { id: 'c2', nome: 'Nubank', ativo: true }, { id: 'c3', nome: 'Velho', ativo: false }];
const saidaCartao = linhaExtrato({ valor: -187.47, descricao: 'Pix enviado - Mercado pago', data: '2026-12-14T12:00:00Z' });

describe('PagarFaturaExtratoModal', () => {
  it('com o cartão sugerido já carrega a fatura, vem no modo sugerido e mostra a entrada e as parcelas do resto', async () => {
    get.mockImplementation(() => Promise.resolve(previsaoApi()));
    const onConfirmar = vi.fn();
    render(<PagarFaturaExtratoModal linha={saidaCartao} cartoes={cartoes} cartaoInicialId="c1" contaNome="Santander" salvando={false} onConfirmar={onConfirmar} onFechar={vi.fn()} />);

    await screen.findByText('Falta pagar:');
    expect(get).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-1/fatura?cartaoId=c1');
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(expect.arrayContaining(['Mercado Pago', 'Nubank']));
    expect(screen.queryByText('Velho')).toBeNull();
    expect((screen.getByLabelText('Parcelei o resto da fatura') as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/R\$ 300,76/, { selector: 'strong' })).toBeTruthy();
    expect(screen.getByText(/cerca de/).textContent).toContain('R$ 174,44');   // 300,76 × (1 + 8% × 2) / 2

    fireEvent.click(screen.getByText('Pagar fatura'));
    expect(onConfirmar).toHaveBeenCalledWith({ cartaoId: 'c1', ano: 2026, mes: 12, modo: 'parcelado', totalParcelas: 2, primeiraParcela: null });
  });

  it('trocar o mês busca a fatura daquele mês e fatura paga bloqueia', async () => {
    get.mockImplementation((url: string) => Promise.resolve(url.includes('mes=11') ? previsaoApi({ ano: 2026, mes: 11, status: 'pago', devido: 0, formaSugerida: 'antecipado' }) : previsaoApi()));
    render(<PagarFaturaExtratoModal linha={saidaCartao} cartoes={cartoes} cartaoInicialId="c1" contaNome="Santander" salvando={false} onConfirmar={vi.fn()} onFechar={vi.fn()} />);
    await screen.findByText('Falta pagar:');

    fireEvent.change(screen.getByLabelText('Fatura de'), { target: { value: '2026-11' } });

    await screen.findByText('Esta fatura já está paga. Escolha outro mês.');
    expect(get).toHaveBeenLastCalledWith('/api/financeiro/extrato/linhas/linha-1/fatura?cartaoId=c1&ano=2026&mes=11');
    expect((screen.getByText('Pagar fatura') as HTMLButtonElement).disabled).toBe(true);
  });

  it('modo total com valor diferente mostra o motivo; parcelado com 1 parcela também; primeira parcela vai no pedido', async () => {
    get.mockImplementation(() => Promise.resolve(previsaoApi()));
    const onConfirmar = vi.fn();
    render(<PagarFaturaExtratoModal linha={saidaCartao} cartoes={cartoes} cartaoInicialId="c1" contaNome="Santander" salvando={false} onConfirmar={onConfirmar} onFechar={vi.fn()} />);
    await screen.findByText('Falta pagar:');

    fireEvent.click(screen.getByLabelText('Paguei a fatura toda'));
    expect(screen.getByText(/é diferente do total da fatura/)).toBeTruthy();
    expect((screen.getByText('Pagar fatura') as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByLabelText('Parcelei o resto da fatura'));
    fireEvent.change(screen.getByLabelText('Parcelas do resto'), { target: { value: '1' } });
    expect(screen.getByText('Escolha entre 2 e 24 parcelas.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Parcelas do resto'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('1ª parcela (opcional)'), { target: { value: '2027-01-14' } });
    fireEvent.click(screen.getByText('Pagar fatura'));

    expect(onConfirmar).toHaveBeenCalledWith({ cartaoId: 'c1', ano: 2026, mes: 12, modo: 'parcelado', totalParcelas: 3, primeiraParcela: '2027-01-14' });
  });

  it('sem cartão sugerido pede para escolher; trocar de cartão busca de novo; erro do servidor aparece', async () => {
    get.mockImplementation((url: string) => (url.includes('cartaoId=c2') ? rejeitada('Cartão não encontrado.') : Promise.resolve(previsaoApi())));
    render(<PagarFaturaExtratoModal linha={saidaCartao} cartoes={cartoes} cartaoInicialId={null} contaNome="Santander" salvando={false} onConfirmar={vi.fn()} onFechar={vi.fn()} />);
    expect(get).not.toHaveBeenCalled();
    expect((screen.getByText('Pagar fatura') as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Cartão'), { target: { value: 'c2' } });
    expect(await screen.findByText('Cartão não encontrado.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Cartão'), { target: { value: 'c1' } });
    await screen.findByText('Falta pagar:');
  });

  it('um cartão só já vem escolhido; sem cartões avisa; salvando desliga os botões', async () => {
    get.mockImplementation(() => Promise.resolve(previsaoApi()));
    render(<PagarFaturaExtratoModal linha={saidaCartao} cartoes={[cartoes[0]]} cartaoInicialId={null} contaNome="Santander" salvando onConfirmar={vi.fn()} onFechar={vi.fn()} />);
    await screen.findByText('Falta pagar:');
    expect((screen.getByText('Salvando…') as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    render(<PagarFaturaExtratoModal linha={saidaCartao} cartoes={[]} cartaoInicialId={null} contaNome="Santander" salvando={false} onConfirmar={vi.fn()} onFechar={vi.fn()} />);
    expect(screen.getByText(/Nenhum cartão cadastrado/)).toBeTruthy();
  });

  it('cartão sem taxa avisa que não há juros', async () => {
    get.mockImplementation(() => Promise.resolve(previsaoApi({ taxaJurosMensal: 0 })));
    render(<PagarFaturaExtratoModal linha={saidaCartao} cartoes={cartoes} cartaoInicialId="c1" contaNome="Santander" salvando={false} onConfirmar={vi.fn()} onFechar={vi.fn()} />);
    await screen.findByText('Falta pagar:');
    expect(screen.getByText(/sem juros: o cartão não tem taxa cadastrada/)).toBeTruthy();
  });
});

describe('TransferenciaExtratoModal', () => {
  const contasT = [{ id: 'conta-1', nome: 'Santander', ativa: true }, { id: 'conta-2', nome: 'Caixa da loja', ativa: true }, { id: 'conta-3', nome: 'Antiga', ativa: false }];

  it('lista só a outra conta ativa e registra a transferência', () => {
    const onConfirmar = vi.fn();
    render(<TransferenciaExtratoModal linha={linhaExtrato({ valor: -500 })} contas={contasT} contaNome="Santander" salvando={false} onConfirmar={onConfirmar} onFechar={vi.fn()} />);

    expect(screen.getByText('O dinheiro foi para qual conta?')).toBeTruthy();
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Escolha a conta…', 'Caixa da loja']);
    expect((screen.getByText('Registrar transferência') as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('O dinheiro foi para qual conta?'), { target: { value: 'conta-2' } });
    fireEvent.click(screen.getByText('Registrar transferência'));
    expect(onConfirmar).toHaveBeenCalledWith({ contaOutraId: 'conta-2' });
  });

  it('entrada pergunta de onde veio; com transferência existente liga a ela, e dá para desmarcar', () => {
    const onConfirmar = vi.fn();
    const existente = { grupoId: 'g1', valor: 500, data: '2026-12-10T12:00:00Z', observacao: 'Transferência para Caixa' };
    render(<TransferenciaExtratoModal linha={linhaExtrato({ valor: 500, contaBancariaId: 'conta-2', sugestao: { candidatos: [], jaLancado: null, dica: null, textoDica: null, ambigua: false, transferenciaExistente: existente } })}
      contas={contasT} contaNome="Caixa da loja" salvando={false} onConfirmar={onConfirmar} onFechar={vi.fn()} />);

    expect(screen.getByText('O dinheiro veio de qual conta?')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('O dinheiro veio de qual conta?'), { target: { value: 'conta-1' } });
    expect(screen.getByText(/Ligar a ela, sem lançar de novo/)).toBeTruthy();
    fireEvent.click(screen.getByText('Ligar à transferência'));
    expect(onConfirmar).toHaveBeenLastCalledWith({ contaOutraId: 'conta-1', transferenciaGrupoId: 'g1' });

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByText('Registrar transferência'));
    expect(onConfirmar).toHaveBeenLastCalledWith({ contaOutraId: 'conta-1' });
  });

  it('sem outra conta avisa; salvando desliga', () => {
    render(<TransferenciaExtratoModal linha={linhaExtrato()} contas={[contasT[0]]} contaNome="Santander" salvando onConfirmar={vi.fn()} onFechar={vi.fn()} />);
    expect(screen.getByText(/precisa de outra conta/)).toBeTruthy();
    expect((screen.getByText('Salvando…') as HTMLButtonElement).disabled).toBe(true);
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
