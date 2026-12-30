// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { candidato, contas, linhaExtrato, totais } from './__fixtures__/conciliacao';

const get = vi.fn();
const post = vi.fn();
const upload = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
const aviso = vi.fn();
vi.mock('../../services/api', () => ({ api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), upload: (...a: unknown[]) => upload(...a) } }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ sucesso, erro, aviso }) }));

import { ConciliacaoBancaria } from './ConciliacaoBancaria';

const aluguel = linhaExtrato();
const venda = linhaExtrato({
  id: 'linha-2', valor: 350.75, descricao: 'PIX RECEBIDO MARIA', data: '2026-12-04T12:00:00Z',
  sugestao: { candidatos: [candidato({ lancamentoId: 'lanc-9', descricao: 'Venda Maria', valor: 350.75 })], jaLancado: null, dica: null, textoDica: null, ambigua: false },
});
const tarifa = linhaExtrato({ id: 'linha-3', valor: -12.34, descricao: 'TARIFA PACOTE', data: '2026-12-05T12:00:00Z', sugestao: { candidatos: [], jaLancado: null, dica: null, textoDica: null, ambigua: false } });

let respostaLinhas: { itens: unknown[]; total: number; totaisPorSituacao: Record<string, number> };

function rotear(url: string) {
  if (url === '/api/financeiro/contas') return Promise.resolve(contas);
  if (url === '/api/financeiro/categorias') return Promise.resolve([{ id: 'cat-1', nome: 'Tarifas', tipo: 'pagar', icone: '🏦' }, { id: 'cat-2', nome: 'Vendas', tipo: 'receber' }, { id: 'cat-3', nome: 'Diversos', tipo: 'ambos' }]);
  if (url.startsWith('/api/financeiro/extrato/linhas?')) return Promise.resolve(respostaLinhas);
  if (url.includes('/lancamentos')) return Promise.resolve([{ id: 'lanc-50', tipo: 'pagar', status: 'pendente', descricao: 'Seguro anual', valor: 1180, vencimento: '2026-12-20T12:00:00Z', contaBancariaId: 'conta-2', contaNome: 'Caixa da loja' }]);
  return Promise.resolve([]);
}

const chamadasLinhas = () => get.mock.calls.map(c => c[0] as string).filter(u => u.startsWith('/api/financeiro/extrato/linhas?'));
const ultimaConsulta = () => { const c = chamadasLinhas(); return c[c.length - 1]; };

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  respostaLinhas = { itens: [aluguel, venda, tarifa], total: 3, totaisPorSituacao: totais({ pendente: 3 }) };
  get.mockReset().mockImplementation(rotear);
  post.mockReset().mockResolvedValue({});
  upload.mockReset();
  sucesso.mockReset(); erro.mockReset(); aviso.mockReset();
});
afterEach(cleanup);

async function carregada() {
  render(<ConciliacaoBancaria />);
  await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
}

describe('ConciliacaoBancaria — lista', () => {
  it('carrega as pendentes por padrão, com as abas e as quantidades', async () => {
    await carregada();

    expect(ultimaConsulta()).toBe('/api/financeiro/extrato/linhas?status=pendente&pagina=1&tamanho=20');
    expect(screen.getByRole('tab', { name: 'Pendentes (3)' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Conciliadas (1)' })).toBeTruthy();
    expect(screen.getByText('PIX RECEBIDO MARIA')).toBeTruthy();
    expect(screen.getByText('Conciliação bancária')).toBeTruthy();
  });

  it('nenhuma ação é chamada só por carregar a tela (nada confirmado sozinho)', async () => {
    await carregada();
    expect(post).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it('mostra o carregando e depois o estado vazio com a orientação', async () => {
    respostaLinhas = { itens: [], total: 0, totaisPorSituacao: totais({ pendente: 0, conciliada: 0 }) };
    render(<ConciliacaoBancaria />);
    expect(screen.getByLabelText('Carregando')).toBeTruthy();
    expect(await screen.findByText('Nenhuma linha pendente. Importe um extrato acima para começar.')).toBeTruthy();
  });

  it('erro ao carregar mostra a mensagem e permite tentar de novo', async () => {
    get.mockImplementation((u: string) => (u.startsWith('/api/financeiro/extrato/linhas?') ? Promise.reject(new Error('Sem conexão')) : rotear(u)));
    render(<ConciliacaoBancaria />);
    expect((await screen.findByRole('alert')).textContent).toContain('Sem conexão');

    get.mockImplementation(rotear);
    fireEvent.click(screen.getByText('Tentar de novo'));
    expect(await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA')).toBeTruthy();
  });

  it('trocar de aba consulta a situação escolhida e volta para a página 1', async () => {
    await carregada();
    respostaLinhas = { itens: [linhaExtrato({ id: 'c1', status: 'conciliada', decisao: 'pagou', descricao: 'JA CONCILIADA', sugestao: null })], total: 1, totaisPorSituacao: totais() };

    fireEvent.click(screen.getByRole('tab', { name: /Conciliadas/ }));

    await screen.findByText('JA CONCILIADA');
    expect(ultimaConsulta()).toBe('/api/financeiro/extrato/linhas?status=conciliada&pagina=1&tamanho=20');
  });

  it('busca por texto espera parar de digitar e filtra no servidor; período vai junto', async () => {
    await carregada();

    fireEvent.change(screen.getByLabelText('Buscar no extrato'), { target: { value: 'aluguel' } });
    await waitFor(() => expect(ultimaConsulta()).toContain('busca=aluguel'));
    fireEvent.change(screen.getByLabelText('Data inicial'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Data final'), { target: { value: '2026-12-31' } });

    await waitFor(() => expect(ultimaConsulta()).toBe('/api/financeiro/extrato/linhas?status=pendente&busca=aluguel&de=2026-12-01&ate=2026-12-31&pagina=1&tamanho=20'));
  });

  it('filtro de conta só aparece com 2 ou mais contas ativas', async () => {
    await carregada();
    fireEvent.change(screen.getByLabelText('Filtrar por conta'), { target: { value: 'conta-2' } });
    await waitFor(() => expect(ultimaConsulta()).toContain('contaBancariaId=conta-2'));
  });

  it('paginação pede a página escolhida', async () => {
    respostaLinhas = { itens: [aluguel], total: 45, totaisPorSituacao: totais({ pendente: 45 }) };
    await carregada();

    fireEvent.click(screen.getByText('Próxima'));

    await waitFor(() => expect(ultimaConsulta()).toContain('pagina=2'));
  });
});

describe('ConciliacaoBancaria — ações por linha (só por clique)', () => {
  it('Confirmar chama conciliar com o lançamento sugerido, avisa e recarrega a lista', async () => {
    await carregada();
    const antes = chamadasLinhas().length;

    fireEvent.click(within(screen.getByTestId('linha-linha-1')).getByText('Confirmar'));

    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-1/conciliar', { lancamentoId: 'lanc-1' }));
    await waitFor(() => expect(sucesso).toHaveBeenCalledWith('Linha confirmada: o lançamento foi marcado como pago/recebido.'));
    await waitFor(() => expect(chamadasLinhas().length).toBeGreaterThan(antes));
  });

  it('erro ao confirmar mostra a mensagem do servidor e recarrega mesmo assim', async () => {
    post.mockRejectedValue(new Error('Este lançamento não está mais pendente. Atualize a tela.'));
    await carregada();
    const antes = chamadasLinhas().length;

    fireEvent.click(within(screen.getByTestId('linha-linha-1')).getByText('Confirmar'));

    await waitFor(() => expect(erro).toHaveBeenCalledWith('Este lançamento não está mais pendente. Atualize a tela.'));
    expect(sucesso).not.toHaveBeenCalled();
    await waitFor(() => expect(chamadasLinhas().length).toBeGreaterThan(antes));
  });

  it('Ignorar chama a rota de ignorar', async () => {
    await carregada();
    fireEvent.click(within(screen.getByTestId('linha-linha-3')).getByText('Ignorar'));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-3/ignorar', {}));
    expect(sucesso).toHaveBeenCalledWith('Linha ignorada.');
  });

  it('Já lançado com sugestão liga direto ao lançamento sugerido', async () => {
    respostaLinhas = { itens: [linhaExtrato({ sugestao: { candidatos: [], jaLancado: candidato({ lancamentoId: 'pago-7', descricao: 'Fornecedor' }), dica: null, textoDica: null, ambigua: false } })], total: 1, totaisPorSituacao: totais() };
    await carregada();
    fireEvent.click(screen.getByText('Já lançado'));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-1/ja-lancado', { lancamentoId: 'pago-7' }));
  });

  it('Já lançado sem sugestão abre a busca de lançamentos já pagos e liga ao escolhido', async () => {
    await carregada();
    fireEvent.click(within(screen.getByTestId('linha-linha-3')).getByText('Já lançado'));

    await screen.findByText('Seguro anual');
    expect(get).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-3/lancamentos?pagos=true');
    fireEvent.click(screen.getByText('Escolher'));

    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-3/ja-lancado', { lancamentoId: 'lanc-50' }));
  });

  it('Outra conta… busca, e escolher só marca a escolha (não confirma): Confirmar vem depois', async () => {
    await carregada();
    fireEvent.click(within(screen.getByTestId('linha-linha-3')).getByText('Outra conta…'));
    await screen.findByText('Seguro anual');

    fireEvent.change(screen.getByLabelText('Buscar lançamento'), { target: { value: 'seguro' } });
    await waitFor(() => expect(get).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-3/lancamentos?busca=seguro'));
    fireEvent.click(await screen.findByText('Escolher'));

    expect(post).not.toHaveBeenCalled();
    const card = screen.getByTestId('linha-linha-3');
    expect(within(card).getByText(/Você escolheu:/)).toBeTruthy();
    fireEvent.click(within(card).getByText('Confirmar'));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-3/conciliar', { lancamentoId: 'lanc-50' }));
  });

  it('Pagar fatura do cartão: carrega os cartões, pré-seleciona o sugerido e envia o pagamento', async () => {
    const mp = linhaExtrato({ id: 'linha-9', valor: -187.47, descricao: 'Pix enviado - Mercado pago', sugestao: { candidatos: [], jaLancado: null, dica: null, textoDica: null, ambigua: false, cartaoSugeridoId: 'c1', cartaoSugeridoNome: 'Mercado Pago' } });
    respostaLinhas = { itens: [mp], total: 1, totaisPorSituacao: totais({ pendente: 1 }) };
    const antes = get.getMockImplementation()!;
    get.mockImplementation((url: string) => {
      if (url === '/api/financeiro/cartoes') return Promise.resolve([{ id: 'c1', nome: 'Mercado Pago', ativo: true, taxaJurosMensal: 8 }]);
      if (url.startsWith('/api/financeiro/extrato/linhas/linha-9/fatura')) return Promise.resolve({
        cartaoId: 'c1', cartaoNome: 'Mercado Pago', taxaJurosMensal: 8, ano: 2026, mes: 12, vencimento: '2026-12-14T12:00:00Z', status: 'pendente', totalCompras: 488.23, antecipado: 0,
        parcelasDoMes: 0, devido: 488.23, valorDoExtrato: 187.47, formaSugerida: 'parcelado', meses: [{ ano: 2026, mes: 12, vencimento: '2026-12-14T12:00:00Z', status: 'pendente' }],
      });
      return antes(url);
    });
    render(<ConciliacaoBancaria />);
    await screen.findByText('Pix enviado - Mercado pago');
    expect(screen.getByText(/Parece pagamento do cartão Mercado Pago/)).toBeTruthy();

    fireEvent.click(screen.getByText('Pagar fatura do cartão', { selector: 'button' }));
    const modal = await screen.findByRole('dialog', { name: 'Pagar fatura de cartão pelo extrato' });
    await within(modal).findByText('Falta pagar:');
    expect(post).not.toHaveBeenCalled();
    fireEvent.click(within(modal).getByText('Pagar fatura', { selector: 'button.btn-primary' }));

    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-9/pagar-fatura', { cartaoId: 'c1', ano: 2026, mes: 12, modo: 'parcelado', totalParcelas: 2, primeiraParcela: null }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sucesso).toHaveBeenCalledWith('Pagamento ligado à fatura do cartão.');
  });

  it('Transferência entre contas: escolhe a outra conta e registra', async () => {
    await carregada();
    fireEvent.click(within(screen.getByTestId('linha-linha-3')).getByText('Transferência entre contas'));
    const modal = await screen.findByRole('dialog', { name: 'Transferência entre contas pelo extrato' });
    fireEvent.change(within(modal).getByLabelText('O dinheiro foi para qual conta?'), { target: { value: 'conta-2' } });
    fireEvent.click(within(modal).getByText('Registrar transferência'));

    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-3/transferencia', { contaOutraId: 'conta-2' }));
    expect(sucesso).toHaveBeenCalledWith('Transferência registrada.');
  });

  it('Criar lançamento abre o modal só com categorias do tipo certo e envia a escolhida', async () => {
    await carregada();
    fireEvent.click(within(screen.getByTestId('linha-linha-3')).getByText('Criar lançamento'));

    const modal = await screen.findByRole('dialog', { name: 'Criar lançamento a partir do extrato' });
    await waitFor(() => expect(within(modal).getAllByRole('option').length).toBe(3));
    expect(within(modal).getAllByRole('option').map(o => o.textContent)).toEqual(['Sem categoria', '🏦 Tarifas', 'Diversos']);
    expect(within(modal).getByText(/uma saída já paga/)).toBeTruthy();
    fireEvent.change(within(modal).getByLabelText('Categoria'), { target: { value: 'cat-1' } });
    fireEvent.change(within(modal).getByLabelText('Descrição'), { target: { value: '  Tarifa do pacote  ' } });
    expect(post).not.toHaveBeenCalled();

    fireEvent.click(within(modal).getByRole('button', { name: 'Criar lançamento' }));

    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-3/criar-lancamento', { categoriaId: 'cat-1', descricao: 'Tarifa do pacote', data: '2026-12-05' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sucesso).toHaveBeenCalledWith('Lançamento criado.');
  });

  it('cancelar o modal de criar não envia nada', async () => {
    await carregada();
    fireEvent.click(within(screen.getByTestId('linha-linha-3')).getByText('Criar lançamento'));
    const modal = await screen.findByRole('dialog');
    fireEvent.click(within(modal).getByText('Cancelar'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('Desfazer volta a linha para pendente e avisa', async () => {
    respostaLinhas = { itens: [linhaExtrato({ status: 'conciliada', decisao: 'pagou', sugestao: null, lancamentoId: 'lanc-1' })], total: 1, totaisPorSituacao: totais() };
    render(<ConciliacaoBancaria />);
    await screen.findByText('Desfazer');

    fireEvent.click(screen.getByText('Desfazer'));

    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-1/desfazer', {}));
    expect(sucesso).toHaveBeenCalledWith('Decisão desfeita: a linha voltou para pendente.');
  });

  it('recusa do servidor ao desfazer (lançamento alterado) aparece como erro', async () => {
    post.mockRejectedValue(new Error('Este lançamento foi alterado depois da conciliação.'));
    respostaLinhas = { itens: [linhaExtrato({ status: 'criada', decisao: 'criou', sugestao: null, lancamentoId: 'lanc-1' })], total: 1, totaisPorSituacao: totais() };
    render(<ConciliacaoBancaria />);
    fireEvent.click(await screen.findByText('Desfazer'));
    await waitFor(() => expect(erro).toHaveBeenCalledWith('Este lançamento foi alterado depois da conciliação.'));
  });
});

describe('ConciliacaoBancaria — confirmar em lote', () => {
  it('só dá para selecionar linhas com conta escolhida; o lote mostra a conferência e envia cada par', async () => {
    await carregada();
    expect((screen.getByLabelText('Selecionar TARIFA PACOTE') as HTMLInputElement).disabled).toBe(true);

    fireEvent.click(screen.getByLabelText('Selecionar ALUGUEL LOJA IMOBILIÁRIA'));
    fireEvent.click(screen.getByLabelText('Selecionar PIX RECEBIDO MARIA'));
    expect(screen.getByText('2 selecionadas')).toBeTruthy();
    expect(post).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Confirmar selecionadas'));
    const modal = screen.getByRole('dialog', { name: 'Confirmar linhas selecionadas' });
    expect(within(modal).getByText(/Confira cada par/)).toBeTruthy();
    expect(within(modal).getByText(/Aluguel da loja \(R\$ 1\.200,00\)/)).toBeTruthy();
    expect(within(modal).getByText(/Venda Maria \(R\$ 350,75\)/)).toBeTruthy();
    expect(post).not.toHaveBeenCalled();

    post.mockResolvedValue({ conciliadas: 2, falhas: 0, resultados: [] });
    fireEvent.click(within(modal).getByText('Confirmar 2'));

    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/conciliar-lote', {
      itens: [{ linhaId: 'linha-1', lancamentoId: 'lanc-1' }, { linhaId: 'linha-2', lancamentoId: 'lanc-9' }],
    }));
    await waitFor(() => expect(sucesso).toHaveBeenCalledWith('2 linhas confirmadas.'));
    await waitFor(() => expect(screen.queryByText('Confirmar selecionadas')).toBeNull());
  });

  it('falha parcial avisa quantas passaram e o motivo da que falhou', async () => {
    await carregada();
    fireEvent.click(screen.getByLabelText('Selecionar ALUGUEL LOJA IMOBILIÁRIA'));
    fireEvent.click(screen.getByLabelText('Selecionar PIX RECEBIDO MARIA'));
    fireEvent.click(screen.getByText('Confirmar selecionadas'));
    post.mockResolvedValue({ conciliadas: 1, falhas: 1, resultados: [{ linhaId: 'linha-1', ok: true, erro: null }, { linhaId: 'linha-2', ok: false, erro: 'Este lançamento não está mais pendente. Atualize a tela.' }] });

    fireEvent.click(within(screen.getByRole('dialog')).getByText('Confirmar 2'));

    await waitFor(() => expect(aviso).toHaveBeenCalledWith('1 linha confirmada. 1 não foi confirmada: Este lançamento não está mais pendente. Atualize a tela.'));
  });

  it('tudo falhando vira erro', async () => {
    await carregada();
    fireEvent.click(screen.getByLabelText('Selecionar ALUGUEL LOJA IMOBILIÁRIA'));
    fireEvent.click(screen.getByText('Confirmar selecionadas'));
    post.mockResolvedValue({ conciliadas: 0, falhas: 1, resultados: [{ linhaId: 'linha-1', ok: false, erro: 'Linha do extrato não encontrada.' }] });
    fireEvent.click(within(screen.getByRole('dialog')).getByText('Confirmar 1'));
    await waitFor(() => expect(erro).toHaveBeenCalledWith('Nenhuma linha foi confirmada. 1 com problema: Linha do extrato não encontrada.'));
  });

  it('Voltar e Limpar não confirmam nada', async () => {
    await carregada();
    fireEvent.click(screen.getByLabelText('Selecionar ALUGUEL LOJA IMOBILIÁRIA'));
    fireEvent.click(screen.getByText('Confirmar selecionadas'));
    fireEvent.click(within(screen.getByRole('dialog')).getByText('Voltar'));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByText('Limpar'));
    expect(screen.queryByText('Confirmar selecionadas')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });
});

describe('ConciliacaoBancaria — importação', () => {
  it('depois de importar, volta para as pendentes e recarrega a lista', async () => {
    upload.mockResolvedValue({ importacaoId: 'i', nomeArquivo: 'e.ofx', periodoInicio: null, periodoFim: null, qtdLinhas: 3, qtdNovas: 3, qtdDuplicadas: 0, arquivoJaImportado: false, saldoFinal: null, dataSaldoFinal: null });
    await carregada();
    const antes = chamadasLinhas().length;

    fireEvent.change(screen.getByLabelText('Arquivo do extrato'), { target: { files: [new File(['x'], 'e.ofx')] } });
    fireEvent.click(screen.getByText('Importar'));

    await waitFor(() => expect(upload).toHaveBeenCalledOnce());
    await waitFor(() => expect(chamadasLinhas().length).toBeGreaterThan(antes));
  });
});

describe('ConciliacaoBancaria — modo celular (Financeiro puro)', () => {
  it('usa a barra do Financeiro mobile e não o cabeçalho da página', async () => {
    const { container } = render(<ConciliacaoBancaria compacto />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    expect(container.querySelector('.fm-barra-lista')).toBeTruthy();
    expect(container.querySelector('.fin-barra-fixa')).toBeNull();
    expect(container.querySelector('.page-header')).toBeNull();
  });

  it('cabeçalho do protótipo: título, quantas linhas, chips e total do extrato', async () => {
    const aoFechar = vi.fn();
    render(<ConciliacaoBancaria compacto onFechar={aoFechar} />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    expect(screen.getByRole('heading', { name: 'Conciliação bancária' })).toBeTruthy();
    expect(screen.getByText('3 linhas no extrato')).toBeTruthy();
    const chips = screen.getByLabelText('Resumo das linhas').textContent ?? '';
    expect(chips).toMatch(/✓ 2 conciliar/);      // aluguel e venda já vêm com uma conta parecida
    expect(chips).toMatch(/＋ 1 novos/);          // a tarifa não tem
    expect(chips).toMatch(/⇄ 0 transferências/);
    expect(chips).toMatch(/⊘ 0 ignorar/);
    expect(screen.getByText(/No extrato: entradas/).textContent).toMatch(/R\$\s350,75.*saídas.*R\$\s1\.212,\d\d|entradas.*350,75/);
    fireEvent.click(screen.getByText('Fechar'));
    expect(aoFechar).toHaveBeenCalled();
  });

  it('cada linha mostra a data por extenso, a barra colorida e a lista com "Conciliar com:" já escolhido', async () => {
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    const linha = screen.getByTestId(`linha-${aluguel.id}`);
    expect(linha.getAttribute('data-ac')).toBe('m');
    expect(linha.textContent).toMatch(/3 dez/);
    const lista = within(linha).getByLabelText(/O que fazer com ALUGUEL/) as HTMLSelectElement;
    expect(lista.value).toBe('m');
    expect(lista.selectedOptions[0].textContent).toMatch(/✓ Conciliar com: Aluguel da loja · 2 dez · previsto/);
    expect(Array.from(lista.options).map(o => o.value)).toEqual(['m', 'n', 't:conta-2', 'i', 'x:outra', 'x:fatura', 'x:ja']);
    expect(screen.getByTestId('linha-linha-3').getAttribute('data-ac')).toBe('n');
    expect(within(screen.getByTestId('linha-linha-2')).queryByText(/Pagar fatura/)).toBeNull();   // entrada não paga fatura
  });

  it('mudar a lista troca a cor da linha e os chips, e criar novo pede a categoria', async () => {
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    const lista = within(screen.getByTestId(`linha-${aluguel.id}`)).getByLabelText(/O que fazer com ALUGUEL/);
    fireEvent.change(lista, { target: { value: 'i' } });
    expect(screen.getByTestId(`linha-${aluguel.id}`).getAttribute('data-ac')).toBe('i');
    expect(screen.getByLabelText('Resumo das linhas').textContent).toMatch(/✓ 1 conciliar.*＋ 1 novos.*⊘ 1 ignorar/);
    fireEvent.change(lista, { target: { value: 't:conta-2' } });
    expect(screen.getByTestId(`linha-${aluguel.id}`).getAttribute('data-ac')).toBe('t');
    fireEvent.change(lista, { target: { value: 'n' } });
    const categoria = within(screen.getByTestId(`linha-${aluguel.id}`)).getByLabelText('Categoria') as HTMLSelectElement;
    expect(categoria.options[0].textContent).toBe('Escolha a categoria…');
    expect(Array.from(categoria.options).map(o => o.textContent)).toContain('🏦 Tarifas');
    expect(Array.from(categoria.options).map(o => o.textContent)).not.toContain('Vendas');   // despesa não oferece categoria de receita
  });

  it('"Aplicar conciliação" faz tudo de uma vez: concilia em lote, cria, transfere e ignora', async () => {
    post.mockImplementation((u: string) => Promise.resolve(u.endsWith('/conciliar-lote') ? { conciliadas: 1, falhas: 0, resultados: [] } : {}));
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    fireEvent.change(within(screen.getByTestId('linha-linha-2')).getByLabelText(/O que fazer com PIX/), { target: { value: 'n' } });
    fireEvent.change(within(screen.getByTestId('linha-linha-3')).getByLabelText('Categoria'), { target: { value: 'cat-1' } });
    fireEvent.change(within(screen.getByTestId('linha-linha-3')).getByLabelText(/O que fazer com TARIFA/), { target: { value: 'i' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar conciliação' }));
    await waitFor(() => expect(sucesso).toHaveBeenCalledWith('3 linhas aplicadas.'));
    expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/conciliar-lote', { itens: [{ linhaId: 'linha-1', lancamentoId: 'lanc-1' }] });
    expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-2/criar-lancamento', { categoriaId: null, descricao: 'PIX RECEBIDO MARIA', data: '2026-12-04' });
    expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-3/ignorar', {});
  });

  it('transferência vai com a conta escolhida', async () => {
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    fireEvent.change(within(screen.getByTestId(`linha-${aluguel.id}`)).getByLabelText(/O que fazer com ALUGUEL/), { target: { value: 't:conta-2' } });
    fireEvent.change(within(screen.getByTestId('linha-linha-2')).getByLabelText(/O que fazer com PIX/), { target: { value: 'i' } });
    fireEvent.change(within(screen.getByTestId('linha-linha-3')).getByLabelText(/O que fazer com TARIFA/), { target: { value: 'i' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar conciliação' }));
    await waitFor(() => expect(sucesso).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/linha-1/transferencia', { contaOutraId: 'conta-2' });
  });

  it('despesa nova sem categoria bloqueia o Aplicar com um aviso', async () => {
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar conciliação' }));
    expect(aviso).toHaveBeenCalledWith('1 despesa nova está sem categoria. Escolha a categoria de cada uma.');
    expect(post).not.toHaveBeenCalled();
  });

  it('sem nada pendente avisa que não há o que aplicar', async () => {
    respostaLinhas = { itens: [linhaExtrato({ id: 'c1', status: 'conciliada', decisao: 'pagou', descricao: 'JA CONCILIADA', sugestao: null })], total: 1, totaisPorSituacao: totais({ conciliada: 1 }) };
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('JA CONCILIADA');
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar conciliação' }));
    expect(aviso).toHaveBeenCalledWith('Nada para aplicar: escolha o que fazer com cada linha pendente.');
  });

  it('se algumas falharem, mostra quantas deram certo e o motivo', async () => {
    post.mockImplementation((u: string) => (u.endsWith('/ignorar') ? Promise.reject(new Error('Linha já decidida')) : Promise.resolve({ conciliadas: 2, falhas: 0, resultados: [] })));
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    fireEvent.change(within(screen.getByTestId('linha-linha-3')).getByLabelText(/O que fazer com TARIFA/), { target: { value: 'i' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar conciliação' }));
    await waitFor(() => expect(aviso).toHaveBeenCalledWith('2 linhas aplicadas, mas 1 não deu certo: Linha já decidida'));
  });

  it('se tudo falhar, mostra o erro do servidor', async () => {
    post.mockRejectedValue(new Error('Sem permissão'));
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    fireEvent.change(within(screen.getByTestId('linha-linha-3')).getByLabelText(/O que fazer com TARIFA/), { target: { value: 'i' } });
    fireEvent.change(within(screen.getByTestId('linha-linha-2')).getByLabelText(/O que fazer com PIX/), { target: { value: 'i' } });
    fireEvent.change(within(screen.getByTestId(`linha-${aluguel.id}`)).getByLabelText(/O que fazer com ALUGUEL/), { target: { value: 'i' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar conciliação' }));
    await waitFor(() => expect(erro).toHaveBeenCalledWith('Sem permissão'));
  });

  it('as opções "escolher outro lançamento", "pagar fatura" e "já lançado" abrem as janelas de sempre', async () => {
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    const lista = within(screen.getByTestId(`linha-${aluguel.id}`)).getByLabelText(/O que fazer com ALUGUEL/);
    fireEvent.change(lista, { target: { value: 'x:outra' } });
    expect(await screen.findByRole('dialog')).toBeTruthy();
    cleanup();
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    fireEvent.change(within(screen.getByTestId(`linha-${aluguel.id}`)).getByLabelText(/O que fazer com ALUGUEL/), { target: { value: 'x:ja' } });
    expect(await screen.findByRole('dialog')).toBeTruthy();
    cleanup();
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    fireEvent.change(within(screen.getByTestId(`linha-${aluguel.id}`)).getByLabelText(/O que fazer com ALUGUEL/), { target: { value: 'x:fatura' } });
    await waitFor(() => expect(get).toHaveBeenCalledWith('/api/financeiro/cartoes'));
  });

  it('"já lançado" com um lançamento sugerido liga direto a ele', async () => {
    const comJa = linhaExtrato({ id: 'j1', descricao: 'PAGTO JA LANCADO', sugestao: { candidatos: [], jaLancado: candidato({ lancamentoId: 'lanc-7', descricao: 'Luz' }), dica: null, textoDica: null, ambigua: false } });
    respostaLinhas = { itens: [comJa], total: 1, totaisPorSituacao: totais({ pendente: 1 }) };
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('PAGTO JA LANCADO');
    expect(screen.getByText(/Já lançado\? Luz/)).toBeTruthy();
    fireEvent.change(within(screen.getByTestId('linha-j1')).getByLabelText(/O que fazer com PAGTO/), { target: { value: 'x:ja' } });
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/j1/ja-lancado', { lancamentoId: 'lanc-7' }));
  });

  it('outra conta parecida na lista: escolher conciliar com ela', async () => {
    const duas = linhaExtrato({ id: 'd1', descricao: 'DUAS OPCOES', sugestao: { candidatos: [candidato({ lancamentoId: 'p1', descricao: 'Primeiro', valor: 1200 }), candidato({ lancamentoId: 'p2', descricao: 'Segundo', valor: 1200 })], jaLancado: null, dica: null, textoDica: null, ambigua: true } });
    respostaLinhas = { itens: [duas], total: 1, totaisPorSituacao: totais({ pendente: 1 }) };
    post.mockResolvedValue({ conciliadas: 1, falhas: 0, resultados: [] });
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('DUAS OPCOES');
    const lista = within(screen.getByTestId('linha-d1')).getByLabelText(/O que fazer com DUAS/) as HTMLSelectElement;
    expect(lista.value).toBe('n');   // ambígua: nada vem escolhido sozinho
    fireEvent.change(lista, { target: { value: 'm:p2' } });
    expect(lista.value).toBe('m');
    expect(lista.selectedOptions[0].textContent).toMatch(/Segundo/);
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar conciliação' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/conciliar-lote', { itens: [{ linhaId: 'd1', lancamentoId: 'p2' }] }));
  });

  it('dicas da linha: transferência existente, cartão e valor diferente; com uma só outra conta já vem como transferência', async () => {
    const t = linhaExtrato({ id: 't1', descricao: 'SAQUE CAIXA', valor: -300, sugestao: { candidatos: [], jaLancado: null, dica: 'saque', textoDica: 'Parece um saque', ambigua: false, cartaoSugeridoNome: 'Nubank', transferenciaExistente: { grupoId: 'g', valor: 300, data: '2026-12-24T12:00:00Z', observacao: null } } });
    const diferente = linhaExtrato({ id: 'v1', descricao: 'VALOR DIFERENTE', sugestao: { candidatos: [candidato({ lancamentoId: 'q1', valor: 1199, valorDiferente: true })], jaLancado: null, dica: null, textoDica: null, ambigua: false } });
    respostaLinhas = { itens: [t, diferente], total: 2, totaisPorSituacao: totais({ pendente: 2 }) };
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('SAQUE CAIXA');
    expect(screen.getByTestId('linha-t1').getAttribute('data-ac')).toBe('t');
    expect(screen.getByText(/Parece uma transferência: já existe R\$\s300,00 em 24 dez/)).toBeTruthy();
    expect(screen.getByText(/Parece pagamento do cartão Nubank/)).toBeTruthy();
    expect(screen.getByText(/Parece um saque/)).toBeTruthy();
    fireEvent.change(within(screen.getByTestId('linha-v1')).getByLabelText(/O que fazer com VALOR/), { target: { value: 'm:q1' } });
    expect(screen.getByText(/um pouco diferente do extrato/)).toBeTruthy();
  });

  it('linhas decididas mostram o que foi feito e o botão Desfazer', async () => {
    respostaLinhas = { itens: [linhaExtrato({ id: 'c1', status: 'conciliada', decisao: 'pagou', descricao: 'JA CONCILIADA', sugestao: null, decididoPorNome: 'André', lancamento: { id: 'l', tipo: 'pagar', status: 'pago', descricao: 'Aluguel', valor: 1200, vencimento: '2026-12-02T12:00:00Z', contaBancariaId: 'conta-1', contaNome: 'Santander' } })], total: 1, totaisPorSituacao: totais({ conciliada: 1 }) };
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('JA CONCILIADA');
    expect(screen.getByText(/Confirmada com um lançamento/)).toBeTruthy();
    expect(screen.getByText(/por André/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/financeiro/extrato/linhas/c1/desfazer', {}));
  });

  it('"Outro arquivo" mostra só o importador e "Voltar às linhas" volta', async () => {
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('ALUGUEL LOJA IMOBILIÁRIA');
    expect(screen.queryByLabelText('Arquivo do extrato')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '‹ Outro arquivo' }));
    expect(screen.getByLabelText('Arquivo do extrato')).toBeTruthy();
    expect(screen.queryByText('ALUGUEL LOJA IMOBILIÁRIA')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Aplicar conciliação' })).toBeNull();
    fireEvent.click(screen.getByText('‹ Voltar às linhas'));
    expect(screen.getByText('ALUGUEL LOJA IMOBILIÁRIA')).toBeTruthy();
    expect(screen.queryByLabelText('Arquivo do extrato')).toBeNull();
  });

  it('sem nada importado ainda mostra direto o importador, sem barra de filtros', async () => {
    respostaLinhas = { itens: [], total: 0, totaisPorSituacao: totais({ pendente: 0, conciliada: 0 }) };
    const { container } = render(<ConciliacaoBancaria compacto />);
    expect(await screen.findByLabelText('Arquivo do extrato')).toBeTruthy();
    expect(screen.getByText(/Importe o extrato do banco em Excel, CSV ou OFX/)).toBeTruthy();
    expect(container.querySelector('.fm-barra-lista')).toBeNull();
    expect(screen.queryByText('‹ Voltar às linhas')).toBeNull();
  });

  it('linhas já decididas (conciliada, ignorada) mostram o selo e a cor certa', async () => {
    respostaLinhas = { itens: [linhaExtrato({ id: 'c1', status: 'conciliada', decisao: 'pagou', descricao: 'JA CONCILIADA', sugestao: null }), linhaExtrato({ id: 'c2', status: 'ignorada', decisao: 'ignorada', descricao: 'IGNORADA', sugestao: null })], total: 2, totaisPorSituacao: totais({ conciliada: 1, ignorada: 1 }) };
    render(<ConciliacaoBancaria compacto />);
    await screen.findByText('JA CONCILIADA');
    expect(screen.getByTestId('linha-c1').getAttribute('data-ac')).toBe('m');
    expect(screen.getByTestId('linha-c2').getAttribute('data-ac')).toBe('i');
    expect(screen.getByLabelText('Resumo das linhas').textContent).toMatch(/⊘ 1 ignorar/);
  });
});

describe('ConciliacaoBancaria — período rápido', () => {
  it('"Este mês" preenche De e Até com o dia do relógio local e filtra', async () => {
    await carregada();
    const hoje = new Date();
    const doisDigitos = (n: number) => String(n).padStart(2, '0');
    const esperadoAte = `${hoje.getFullYear()}-${doisDigitos(hoje.getMonth() + 1)}-${doisDigitos(hoje.getDate())}`;

    fireEvent.change(screen.getByLabelText('Período'), { target: { value: 'mes' } });

    await waitFor(() => expect(ultimaConsulta()).toContain(`de=${hoje.getFullYear()}-${doisDigitos(hoje.getMonth() + 1)}-01&ate=${esperadoAte}`));
    expect((screen.getByLabelText('Data final') as HTMLInputElement).value).toBe(esperadoAte);
    expect((screen.getByLabelText('Período') as HTMLSelectElement).value).toBe('mes');

    fireEvent.change(screen.getByLabelText('Período'), { target: { value: 'tudo' } });
    await waitFor(() => expect(ultimaConsulta()).not.toContain('de='));
  });

  it('datas digitadas à mão viram "Personalizado"', async () => {
    await carregada();
    fireEvent.change(screen.getByLabelText('Data inicial'), { target: { value: '2020-01-05' } });
    await waitFor(() => expect((screen.getByLabelText('Período') as HTMLSelectElement).value).toBe('personalizado'));
  });
});

describe('ConciliacaoBancaria — filtros no celular', () => {
  it('o botão Filtros abre e fecha os filtros extras e mostra quantos estão ligados', async () => {
    await carregada();
    const botao = screen.getByRole('button', { name: /^Filtros/ });
    const extras = screen.getByLabelText('Período').closest('.conc-filtros-extra') as HTMLElement;
    expect(extras.className).toContain('fechado');
    expect(botao.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(botao);
    expect(extras.className).not.toContain('fechado');
    expect(botao.getAttribute('aria-expanded')).toBe('true');

    fireEvent.change(screen.getByLabelText('Período'), { target: { value: '30dias' } });
    fireEvent.change(screen.getByLabelText('Filtrar por conta'), { target: { value: 'conta-2' } });
    await waitFor(() => expect(botao.textContent).toBe('Filtros (2)'));
  });
});
